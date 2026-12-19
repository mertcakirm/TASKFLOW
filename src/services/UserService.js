const { Op } = require('sequelize');
const { sequelize, Invitation, Project, User } = require('../context/context');
const { ROLES } = require('../constants/enums');
const { toFindOptions, toPage } = require('../utils/pagination');
const contains = require('../utils/contains');
const httpError = require('../utils/httpError');
const { record } = require('./AuditService');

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
      where[Op.or] = [{ name: contains(search) }, { email: contains(search) }];
    }

    return toPage(
      await this.userRepository.findAndCountAll({ where, attributes: PUBLIC_FIELDS, ...toFindOptions(query) }),
      query,
    );
  }

  async getUser(id, options = {}) {
    return await this.userRepository.findById(id, { attributes: PUBLIC_FIELDS, ...options });
  }

  // Yönetici satırları kilitlenir: aynı anda birbirini düşüren yöneticilerden ikincisi reddedilir
  async findOther(managerId, userId, selfMessage, transaction) {
    const managers = await User.findAll({
      attributes: ['id'],
      where: { role: ROLES.MANAGER },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!managers.some(({ id }) => id === managerId)) {
      throw httpError(403, 'FORBIDDEN', 'Erişim yetkiniz bulunmamaktadır.');
    }

    const user = await this.getUser(userId, { transaction });
    if (!user) throw httpError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
    if (user.id === managerId) throw httpError(403, 'FORBIDDEN', selfMessage);
    return user;
  }

  async changeRole(managerId, userId, role) {
    return await sequelize.transaction(async (transaction) => {
      const user = await this.findOther(managerId, userId, 'Kendi rolünüzü değiştiremezsiniz.', transaction);
      if (user.role === role) return user;

      const details = { from: user.role, to: role };
      await this.revokeInvitations(user.id, transaction);
      await user.update({ role }, { transaction });
      await record({ actorId: managerId, action: 'user.role_changed', targetId: user.id, details }, transaction);
      return await this.getUser(user.id, { transaction });
    });
  }

  // Yetkisi alınan yönetici, önceden gönderdiği davetlerle geri dönemesin
  async revokeInvitations(userId, transaction) {
    await Invitation.destroy({ where: { invitedBy: userId, acceptedAt: null }, transaction });
  }

  async deleteUser(managerId, userId) {
    await sequelize.transaction(async (transaction) => {
      const user = await this.findOther(managerId, userId, 'Kendi hesabınızı silemezsiniz.', transaction);

      // Silinmiş ama geri alınabilir projeler de kullanıcıya bağlıdır
      const projects = await Project.findAll({
        attributes: ['id', 'name', 'deletedAt'],
        where: { ownerId: user.id },
        paranoid: false,
        transaction,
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
      await this.revokeInvitations(user.id, transaction);
      await user.destroy({ transaction });
      await record({ actorId: managerId, action: 'user.deleted', targetId: user.id, details }, transaction);
    });
  }
}

module.exports = UserService;
