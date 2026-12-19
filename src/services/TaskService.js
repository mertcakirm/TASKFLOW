const { isDeepStrictEqual } = require('util');
const { Op } = require('sequelize');
const { sequelize, Project, ProjectMember, Task, TaskComment, TaskHistory, User } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');
const { ROLES } = require('../constants/enums');
const assertRole = require('../utils/assertRole');
const assertVersion = require('../utils/assertVersion');
const contains = require('../utils/contains');
const { overdue } = require('../utils/overdue');
const httpError = require('../utils/httpError');

const DETAILS = [
  { model: Project, as: 'Project', attributes: ['id', 'name', 'ownerId'], required: true },
  { model: User, as: 'Assignee', attributes: ['id', 'name', 'email'] },
];

const AUTHOR = { model: User, as: 'User', attributes: ['id', 'name'] };

class TaskService {
  constructor(taskRepository) {
    this.taskRepository = taskRepository;
  }

  // Kullanıcıya atanan, kullanıcının sahibi veya üyesi olduğu projelerdeki görevler (Project ile birlikte sorgulanmalı)
  async visibleTo(userId) {
    const memberships = await ProjectMember.findAll({ attributes: ['projectId'], where: { userId } });
    const memberOf = memberships.map((row) => row.projectId);
    return { [Op.or]: [{ assigneeId: userId }, { projectId: memberOf }, { '$Project.ownerId$': userId }] };
  }

  // Görülebilen görevlerin, verilen sütunlara göre gruplanmış sayısı: [{ ...sütunlar, count }]
  async countBy(columns, where, userId) {
    return await Task.count({
      attributes: columns,
      where: { [Op.and]: [await this.visibleTo(userId), where] },
      include: [{ model: Project, as: 'Project', attributes: [], required: true }],
      group: columns.map((column) => `Task.${column}`),
    });
  }

  async listTasks(query, userId) {
    const { status, priority, projectId, assigneeId, tag, search, deleted } = query;
    // Silinenleri sadece proje sahibi görür
    const conditions = deleted
      ? [{ '$Project.ownerId$': userId, deletedAt: { [Op.not]: null } }]
      : [await this.visibleTo(userId)];

    if (status) conditions.push({ status });
    if (priority) conditions.push({ priority });
    if (projectId) conditions.push({ projectId });
    if (assigneeId) conditions.push({ assigneeId });
    if (query.overdue) conditions.push(overdue());
    if (tag) {
      const matches = sequelize.fn('JSON_CONTAINS', sequelize.col('Task.tags'), JSON.stringify(tag));
      conditions.push(sequelize.where(matches, 1));
    }
    if (search) {
      conditions.push({ [Op.or]: [{ title: contains(search) }, { description: contains(search) }] });
    }

    return toPage(
      await this.taskRepository.findAndCountAll({
        where: { [Op.and]: conditions },
        include: DETAILS,
        paranoid: !deleted,
        ...toFindOptions(query),
      }),
      query,
    );
  }

  async getTask(id, userId, options = {}) {
    const task = await this.taskRepository.findById(id, { include: DETAILS, ...options });
    if (!task) throw httpError(404, 'TASK_NOT_FOUND', 'Görev bulunamadı.');

    const canView =
      task.Project.ownerId === userId ||
      task.assigneeId === userId ||
      (await ProjectMember.count({ where: { projectId: task.projectId, userId } })) > 0;
    if (!canView) {
      throw httpError(403, 'FORBIDDEN', 'Bu göreve erişim yetkiniz yok.');
    }

    return task;
  }

  async assertProjectOwner(projectId, userId) {
    const project = await Project.findByPk(projectId);
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Görevin ekleneceği proje bulunamadı.');
    if (project.ownerId !== userId) throw httpError(403, 'FORBIDDEN', 'Bu projeye görev ekleme yetkiniz yok.');
  }

  // MySQL büyük/küçük harf ayırmaz, JavaScript ayırır: kimlik veritabanındaki haliyle saklanır
  async resolveAssignee(data) {
    if (!data.assigneeId) return;
    const assignee = await User.findByPk(data.assigneeId, { attributes: ['id'] });
    if (!assignee) throw httpError(400, 'RELATED_NOT_FOUND', 'Atanacak kullanıcı bulunamadı.');
    data.assigneeId = assignee.id;
  }

  async record(task, userId, action, changes, transaction) {
    await TaskHistory.create({ taskId: task.id, userId, action, changes }, { transaction });
  }

  async createTask(data, userId) {
    await this.assertProjectOwner(data.projectId, userId);
    await this.resolveAssignee(data);
    return await sequelize.transaction(async (transaction) => {
      const task = await this.taskRepository.create(data, { transaction });
      await this.record(task, userId, 'created', null, transaction);
      return await this.taskRepository.findById(task.id, { include: DETAILS, transaction });
    });
  }

  // Proje sahibi (yönetici ise) tüm alanları, göreve atanmış kişi sadece durumu değiştirebilir
  async updateTask(id, { version, ...data }, user) {
    const userId = user.id;
    const task = await this.getTask(id, userId);
    const statusOnly = Object.keys(data).every((field) => field === 'status');

    if (task.assigneeId !== userId || !statusOnly) {
      if (task.Project.ownerId !== userId) {
        throw httpError(403, 'FORBIDDEN', 'Yalnızca size atanan görevin durumunu güncelleyebilirsiniz.');
      }
      assertRole(user, [ROLES.MANAGER]);
    }
    if (data.projectId && data.projectId !== task.projectId) {
      await this.assertProjectOwner(data.projectId, userId);
    }

    assertVersion(task, version);
    await this.resolveAssignee(data);

    const changes = Object.fromEntries(
      Object.entries(data)
        .filter(([field, value]) => value !== undefined && !isDeepStrictEqual(value, task[field]))
        .map(([field, to]) => [field, { from: task[field], to }]),
    );
    if (Object.keys(changes).length > 0) {
      await sequelize.transaction(async (transaction) => {
        await task.update(data, { transaction });
        await this.record(task, userId, 'updated', changes, transaction);
      });
    }

    return await this.taskRepository.findById(id, { include: DETAILS });
  }

  async getOwnedTask(id, userId, options) {
    const task = await this.getTask(id, userId, options);
    if (task.Project.ownerId !== userId) {
      throw httpError(403, 'FORBIDDEN', 'Bu işlemi sadece proje sahibi yapabilir.');
    }
    return task;
  }

  async deleteTask(id, userId) {
    const task = await this.getOwnedTask(id, userId);
    await sequelize.transaction(async (transaction) => {
      await task.destroy({ transaction });
      await this.record(task, userId, 'deleted', null, transaction);
    });
  }

  async restoreTask(id, userId) {
    const task = await this.getOwnedTask(id, userId, { paranoid: false });
    if (task.deletedAt) {
      await sequelize.transaction(async (transaction) => {
        await task.restore({ transaction });
        await this.record(task, userId, 'restored', null, transaction);
      });
    }
    return task;
  }

  async listByTask(model, id, query, userId) {
    await this.getTask(id, userId);
    const options = { where: { taskId: id }, include: [AUTHOR], ...toFindOptions(query) };
    return toPage(await model.findAndCountAll(options), query);
  }

  async listHistory(id, query, userId) {
    return await this.listByTask(TaskHistory, id, query, userId);
  }

  async listComments(id, query, userId) {
    return await this.listByTask(TaskComment, id, query, userId);
  }

  async addComment(id, body, userId) {
    await this.getTask(id, userId);
    return await TaskComment.create({ taskId: id, userId, body });
  }

  async removeComment(id, commentId, userId) {
    await this.getTask(id, userId);
    const comment = await TaskComment.findOne({ where: { id: commentId, taskId: id } });
    if (!comment) throw httpError(404, 'COMMENT_NOT_FOUND', 'Yorum bulunamadı.');
    if (comment.userId !== userId) throw httpError(403, 'FORBIDDEN', 'Sadece kendi yorumunuzu silebilirsiniz.');
    await comment.destroy();
  }
}

module.exports = TaskService;
