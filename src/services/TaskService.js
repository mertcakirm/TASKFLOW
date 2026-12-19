const { Op } = require('sequelize');
const { Project, User } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');
const httpError = require('../utils/httpError');

const DETAILS = [
  { model: Project, as: 'Project', attributes: ['id', 'name', 'ownerId'], required: true },
  { model: User, as: 'Assignee', attributes: ['id', 'name', 'email'] },
];

class TaskService {
  constructor(taskRepository) {
    this.taskRepository = taskRepository;
  }

  // Kullanıcıya atanan veya kullanıcının projelerindeki görevler
  async listTasks(query, userId) {
    const { status, priority, projectId, assigneeId, search } = query;
    const conditions = [{ [Op.or]: [{ assigneeId: userId }, { '$Project.ownerId$': userId }] }];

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
        ...toFindOptions(query),
      }),
      query,
    );
  }

  async getTask(id, userId) {
    const task = await this.taskRepository.findById(id, { include: DETAILS });
    if (!task) throw httpError(404, 'TASK_NOT_FOUND', 'Görev bulunamadı.');

    if (task.Project.ownerId !== userId && task.assigneeId !== userId) {
      throw httpError(403, 'FORBIDDEN', 'Bu göreve erişim yetkiniz yok.');
    }

    return task;
  }

  async assertProjectOwner(projectId, userId) {
    const project = await Project.findByPk(projectId);
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Görevin ekleneceği proje bulunamadı.');
    if (project.ownerId !== userId) throw httpError(403, 'FORBIDDEN', 'Bu projeye görev ekleme yetkiniz yok.');
  }

  async createTask(data, userId) {
    await this.assertProjectOwner(data.projectId, userId);
    return await this.taskRepository.create(data);
  }

  // Proje sahibi tüm alanları, göreve atanmış kişi sadece durumu değiştirebilir
  async updateTask(id, data, userId) {
    const task = await this.getTask(id, userId);

    if (task.Project.ownerId !== userId && Object.keys(data).some((field) => field !== 'status')) {
      throw httpError(403, 'FORBIDDEN', 'Size atanan görevin sadece durumunu güncelleyebilirsiniz.');
    }
    if (data.projectId && data.projectId !== task.projectId) {
      await this.assertProjectOwner(data.projectId, userId);
    }

    await task.update(data);
    return await this.taskRepository.findById(id, { include: DETAILS });
  }

  async deleteTask(id, userId) {
    const task = await this.getTask(id, userId);
    if (task.Project.ownerId !== userId) {
      throw httpError(403, 'FORBIDDEN', 'Bu görevi sadece proje sahibi silebilir.');
    }
    await task.destroy();
  }
}

module.exports = TaskService;
