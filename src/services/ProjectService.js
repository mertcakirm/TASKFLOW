const { Op } = require('sequelize');
const { Task, User } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');
const httpError = require('../utils/httpError');

class ProjectService {
  constructor(projectRepository) {
    this.projectRepository = projectRepository;
  }

  // Kullanıcının sahibi olduğu veya görev aldığı projeler
  async visibleTo(userId) {
    const tasks = await Task.findAll({
      attributes: ['projectId'],
      where: { assigneeId: userId },
      group: ['projectId'],
    });
    return { [Op.or]: [{ ownerId: userId }, { id: tasks.map((task) => task.projectId) }] };
  }

  async listProjects(query, userId) {
    const { status, ownerId, search } = query;
    const conditions = [await this.visibleTo(userId)];

    if (status) conditions.push({ status });
    if (ownerId) conditions.push({ ownerId });
    if (search) {
      const like = { [Op.like]: `%${search}%` };
      conditions.push({ [Op.or]: [{ name: like }, { description: like }] });
    }

    return toPage(
      await this.projectRepository.findAndCountAll({ where: { [Op.and]: conditions }, ...toFindOptions(query) }),
      query,
    );
  }

  async getProject(id, userId) {
    const project = await this.projectRepository.findById(id, {
      include: [{ model: User, as: 'Owner', attributes: ['id', 'name', 'email'] }],
    });
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Proje bulunamadı.');

    const canView =
      project.ownerId === userId || (await Task.count({ where: { projectId: id, assigneeId: userId } })) > 0;
    if (!canView) throw httpError(403, 'FORBIDDEN', 'Bu projeyi görüntüleme yetkiniz yok.');

    return project;
  }

  async getOwnedProject(id, userId) {
    const project = await this.projectRepository.findById(id);
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Proje bulunamadı.');
    if (project.ownerId !== userId) throw httpError(403, 'FORBIDDEN', 'Bu işlemi sadece proje sahibi yapabilir.');
    return project;
  }

  async createProject(data, userId) {
    return await this.projectRepository.create({ ...data, ownerId: userId });
  }

  async updateProject(id, data, userId) {
    const project = await this.getOwnedProject(id, userId);
    return await project.update(data);
  }

  async deleteProject(id, userId) {
    const project = await this.getOwnedProject(id, userId);
    await project.destroy();
  }
}

module.exports = ProjectService;
