const { Op } = require('sequelize');
const { sequelize, ProjectMember, Task, User } = require('../context/context');
const { ROLES } = require('../constants/enums');
const { toFindOptions, toPage } = require('../utils/pagination');
const assertVersion = require('../utils/assertVersion');
const contains = require('../utils/contains');
const httpError = require('../utils/httpError');
const { audited, record } = require('./AuditService');

class ProjectService {
  constructor(projectRepository) {
    this.projectRepository = projectRepository;
  }

  // Kullanıcının sahibi veya üyesi olduğu ya da görev aldığı projeler
  async visibleTo(userId) {
    const tasks = await Task.findAll({
      attributes: ['projectId'],
      where: { assigneeId: userId },
      group: ['projectId'],
    });
    const memberships = await ProjectMember.findAll({ attributes: ['projectId'], where: { userId } });
    const ids = [...tasks, ...memberships].map((row) => row.projectId);
    return { [Op.or]: [{ ownerId: userId }, { id: ids }] };
  }

  async listProjects(query, userId) {
    const { status, ownerId, search, deleted } = query;
    // Silinenleri sadece proje sahibi görür
    const conditions = deleted ? [{ ownerId: userId, deletedAt: { [Op.not]: null } }] : [await this.visibleTo(userId)];

    if (status) conditions.push({ status });
    if (ownerId) conditions.push({ ownerId });
    if (search) {
      conditions.push({ [Op.or]: [{ name: contains(search) }, { description: contains(search) }] });
    }

    return toPage(
      await this.projectRepository.findAndCountAll({
        where: { [Op.and]: conditions },
        paranoid: !deleted,
        ...toFindOptions(query),
      }),
      query,
    );
  }

  async getProject(id, userId) {
    const project = await this.projectRepository.findById(id, {
      include: [{ model: User, as: 'Owner', attributes: ['id', 'name', 'email'] }],
    });
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Proje bulunamadı.');

    const canView =
      project.ownerId === userId ||
      (await ProjectMember.count({ where: { projectId: id, userId } })) > 0 ||
      (await Task.count({ where: { projectId: id, assigneeId: userId } })) > 0;
    if (!canView) throw httpError(403, 'FORBIDDEN', 'Bu projeyi görüntüleme yetkiniz yok.');

    return project;
  }

  async getOwnedProject(id, userId, options) {
    const project = await this.projectRepository.findById(id, options);
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Proje bulunamadı.');
    if (project.ownerId !== userId) throw httpError(403, 'FORBIDDEN', 'Bu işlemi sadece proje sahibi yapabilir.');
    return project;
  }

  async createProject(data, userId) {
    return await sequelize.transaction(async (transaction) => {
      const project = await this.projectRepository.create({ ...data, ownerId: userId }, { transaction });
      await record({ actorId: userId, action: 'project.created', targetId: project.id }, transaction);
      return await project.reload({ transaction });
    });
  }

  async updateProject(id, { version, ...data }, userId) {
    const project = await this.getOwnedProject(id, userId);
    assertVersion(project, version);

    const fields = project.set(data).changed();
    if (!fields) return project;
    return await audited(
      { actorId: userId, action: 'project.updated', targetId: id, details: { fields } },
      (transaction) => project.save({ transaction }),
    );
  }

  async deleteProject(id, userId) {
    const project = await this.getOwnedProject(id, userId);
    await audited({ actorId: userId, action: 'project.deleted', targetId: id }, (transaction) =>
      project.destroy({ transaction }),
    );
  }

  async restoreProject(id, userId) {
    const project = await this.getOwnedProject(id, userId, { paranoid: false });
    if (project.deletedAt) {
      await audited({ actorId: userId, action: 'project.restored', targetId: id }, (transaction) =>
        project.restore({ transaction }),
      );
    }
    return project;
  }

  // Sahibi veya, sahibi artık yönetici değilse, herhangi bir yönetici devredebilir
  async transferProject(id, newOwnerId, userId) {
    const project = await this.projectRepository.findById(id, { paranoid: false });
    if (!project) throw httpError(404, 'PROJECT_NOT_FOUND', 'Proje bulunamadı.');

    const owner = await User.findByPk(project.ownerId);
    if (owner.id !== userId && owner.role === ROLES.MANAGER) {
      throw httpError(403, 'FORBIDDEN', 'Bu projeyi sadece sahibi devredebilir.');
    }

    const newOwner = await User.findByPk(newOwnerId);
    if (newOwner?.role !== ROLES.MANAGER) {
      throw httpError(400, 'OWNER_MUST_BE_MANAGER', 'Proje sadece bir yöneticiye devredilebilir.');
    }

    const details = { from: owner.id, to: newOwner.id };
    return await audited({ actorId: userId, action: 'project.transferred', targetId: id, details }, (transaction) =>
      project.update({ ownerId: newOwner.id }, { transaction }),
    );
  }

  async listMembers(id, userId) {
    await this.getProject(id, userId);
    return await ProjectMember.findAll({
      where: { projectId: id },
      include: [{ model: User, as: 'User', attributes: ['id', 'name', 'email'] }],
      order: [['createdAt', 'ASC']],
    });
  }

  async addMember(id, memberId, userId) {
    await this.getOwnedProject(id, userId);
    const details = { userId: memberId };
    return await audited({ actorId: userId, action: 'project.member_added', targetId: id, details }, (transaction) =>
      ProjectMember.create({ projectId: id, userId: memberId }, { transaction }),
    );
  }

  async removeMember(id, memberId, userId) {
    await this.getOwnedProject(id, userId);
    const details = { userId: memberId };
    await audited({ actorId: userId, action: 'project.member_removed', targetId: id, details }, async (transaction) => {
      const removed = await ProjectMember.destroy({ where: { projectId: id, userId: memberId }, transaction });
      if (!removed) throw httpError(404, 'MEMBER_NOT_FOUND', 'Üye bulunamadı.');
    });
  }
}

module.exports = ProjectService;
