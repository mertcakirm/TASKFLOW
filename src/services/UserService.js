const { Project } = require('../context/context');
const httpError = require('../utils/httpError');

class UserService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async findOther(managerId, userId, selfMessage) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw httpError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
    if (user.id === managerId) throw httpError(403, 'FORBIDDEN', selfMessage);
    return user;
  }

  async changeRole(managerId, userId, role) {
    const user = await this.findOther(managerId, userId, 'Kendi rolünüzü değiştiremezsiniz.');
    await user.update({ role });
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  async deleteUser(managerId, userId) {
    const user = await this.findOther(managerId, userId, 'Kendi hesabınızı silemezsiniz.');

    if ((await Project.count({ where: { ownerId: user.id } })) > 0) {
      throw httpError(409, 'USER_OWNS_PROJECTS', 'Projesi olan kullanıcı silinemez. Önce projelerini silin.');
    }

    await user.destroy();
  }
}

module.exports = UserService;
