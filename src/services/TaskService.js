const { Op } = require('sequelize');
const { sequelize, Project, ProjectMember, TaskComment, TaskHistory, User } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');
const assertVersion = require('../utils/assertVersion');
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

  // Kullanıcıya atanan, kullanıcının sahibi veya üyesi olduğu projelerdeki görevler
  async listTasks(query, userId) {
    const { status, priority, projectId, assigneeId, search, deleted } = query;
    const memberships = await ProjectMember.findAll({ attributes: ['projectId'], where: { userId } });
    const memberOf = memberships.map((row) => row.projectId);
    // Silinenleri sadece proje sahibi görür
    const conditions = deleted
      ? [{ '$Project.ownerId$': userId, deletedAt: { [Op.not]: null } }]
      : [{ [Op.or]: [{ assigneeId: userId }, { projectId: memberOf }, { '$Project.ownerId$': userId }] }];

    if (status) conditions.push({ status });
    if (priority) conditions.push({ priority });
    if (projectId) conditions.push({ projectId });
    if (assigneeId) conditions.push({ assigneeId });
    if (search) {
      const like = { [Op.like]: `%${search}%` };
      conditions.push({ [Op.or]: [{ title: like }, { description: like }] });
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

  async record(task, userId, action, changes, transaction) {
    await TaskHistory.create({ taskId: task.id, userId, action, changes }, { transaction });
  }

  async createTask(data, userId) {
    await this.assertProjectOwner(data.projectId, userId);
    return await sequelize.transaction(async (transaction) => {
      const task = await this.taskRepository.create(data, { transaction });
      await this.record(task, userId, 'created', null, transaction);
      return task;
    });
  }

  // Proje sahibi tüm alanları, göreve atanmış kişi sadece durumu değiştirebilir
  async updateTask(id, { version, ...data }, userId) {
    const task = await this.getTask(id, userId);

    if (task.Project.ownerId !== userId) {
      if (task.assigneeId !== userId) throw httpError(403, 'FORBIDDEN', 'Bu görevi güncelleme yetkiniz yok.');
      if (Object.keys(data).some((field) => field !== 'status')) {
        throw httpError(403, 'FORBIDDEN', 'Size atanan görevin sadece durumunu güncelleyebilirsiniz.');
      }
    }
    if (data.projectId && data.projectId !== task.projectId) {
      await this.assertProjectOwner(data.projectId, userId);
    }

    assertVersion(task, version);

    const changes = Object.fromEntries(
      Object.entries(data)
        .filter(([field, value]) => value !== undefined && value !== task[field])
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
