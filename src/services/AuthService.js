const bcrypt = require('bcrypt');
const { signToken, passwordStamp } = require('../utils/jwt');
const httpError = require('../utils/httpError');

class AuthService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async register({ email, password, name }) {
    if (await this.userRepository.findByEmail(email)) {
      throw httpError(409, 'EMAIL_TAKEN', 'Bu email adresi zaten kullanımda.');
    }

    const user = await this.userRepository.create({ email, name, password: await bcrypt.hash(password, 10) });
    return this.buildSession(user);
  }

  async login({ email, password }) {
    const user = await this.userRepository.findByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw httpError(401, 'INVALID_CREDENTIALS', 'Geçersiz email veya şifre.');
    }

    return this.buildSession(user);
  }

  // Eski token'lar geçersiz kalır, yeni oturum döner
  async changePassword(id, { oldPassword, newPassword }) {
    const user = await this.userRepository.findById(id);
    if (!(await bcrypt.compare(oldPassword, user.password))) {
      throw httpError(400, 'WRONG_PASSWORD', 'Eski şifre yanlış.');
    }

    await user.update({ password: await bcrypt.hash(newPassword, 10) });
    return this.buildSession(user);
  }

  buildSession(user) {
    return {
      token: signToken({ id: user.id, pwd: passwordStamp(user.password) }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }
}

module.exports = AuthService;
