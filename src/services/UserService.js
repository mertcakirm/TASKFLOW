const { Op } = require('sequelize');
const { Invitation, Project } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');
const httpError = require('../utils/httpError');
const { audited } = require('./AuditService');

const PUBLIC_FIELDS = ['id', 'name', 'email', 'role', 'totpEnabledAt', 'createdAt'];

class UserService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async listUsers(query) {
    const { role, search } = query;
    const where = {};
    if (role) where.role = role;
    if (search) {
      const like = { [Op.like]: `%${search}%` };
      where[Op.or] = [{ name: like }, { email: like }];
    }

    return toPage(
      await this.userRepository.findAndCountAll({ where, attributes: PUBLIC_FIELDS, ...toFindOptions(query) }),
      query,
    );
  }

  async getUser(id) {
    return await this.userRepository.findById(id, { attributes: PUBLIC_FIELDS });
  }

  async findOther(managerId, userId, selfMessage) {
    const user = await this.getUser(userId);
    if (!user) throw httpError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
    if (user.id === managerId) throw httpError(403, 'FORBIDDEN', selfMessage);
    return user;
  }

  async changeRole(managerId, userId, role) {
    const user = await this.findOther(managerId, userId, 'Kendi rolünüzü değiştiremezsiniz.');
    if (user.role === role) return user;

    const details = { from: user.role, to: role };
    return await audited(
      { actorId: managerId, action: 'user.role_changed', targetId: userId, details },
      async (transaction) => {
        await this.revokeInvitations(userId, transaction);
        return await user.update({ role }, { transaction });
      },
    );
  }

  // Yetkisi alınan yönetici, önceden gönderdiği davetlerle geri dönemesin
  async revokeInvitations(userId, transaction) {
    await Invitation.destroy({ where: { invitedBy: userId, acceptedAt: null }, transaction });
  }

  async deleteUser(managerId, userId) {
    const user = await this.findOther(managerId, userId, 'Kendi hesabınızı silemezsiniz.');

    // Silinmiş ama geri alınabilir projeler de kullanıcıya bağlıdır
    const projects = await Project.findAll({
      attributes: ['id', 'name', 'deletedAt'],
      where: { ownerId: user.id },
      paranoid: false,
    });
    if (projects.length > 0) {
      throw httpError(
        409,
        'USER_OWNS_PROJECTS',
        'Projesi olan kullanıcı silinemez. Önce projeleri devredin.',
        projects,
      );
    }

    const details = { email: user.email, role: user.role };
    await audited({ actorId: managerId, action: 'user.deleted', targetId: userId, details }, async (transaction) => {
      await this.revokeInvitations(userId, transaction);
      await user.destroy({ transaction });
    });
  }
}

module.exports = UserService;
