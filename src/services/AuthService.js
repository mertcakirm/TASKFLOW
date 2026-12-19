const bcrypt = require('bcrypt');
const { signToken, passwordStamp } = require('../utils/jwt');
const { ROLES } = require('../constants/enums');

const MIN_PASSWORD_LENGTH = 8;

const assertPasswordLength = (password) => {
  if (password.length < MIN_PASSWORD_LENGTH) {
    const error = new Error(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`);
    error.statusCode = 400;
    throw error;
  }
};

class AuthService {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

async register({ email, password, name }) {
    assertPasswordLength(password);

    const existingUser = await this.userRepository.findByEmail(email);
    if (existingUser) {
      const error = new Error('Bu email adresi zaten kullanımda.');
      error.statusCode = 409;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await this.userRepository.create({
      email,
      password: hashedPassword,
      name,
      role: ROLES.USER,
    });

    return this.buildAuthResponse(newUser);
  }

  async login({ email, password }) {
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      const error = new Error('Geçersiz email veya şifre.');
      error.statusCode = 401;
      throw error;
    }

    // 2. Şifre doğrulama
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      const error = new Error('Geçersiz email veya şifre.');
      error.statusCode = 401;
      throw error;
    }

    return this.buildAuthResponse(user);
  }

  async changePassword(id, data) {
    const { oldPassword, newPassword } = data;

    if (!oldPassword || !newPassword) {
      const error = new Error('Eski şifre ve yeni şifre zorunludur.');
      error.statusCode = 400;
      throw error;
    }

    assertPasswordLength(newPassword);

    const user = await this.userRepository.findById(id);
    if (!user) {
      const error = new Error('Kullanıcı bulunamadı.');
      error.statusCode = 404;
      throw error;
    }
    
    const isPasswordValid = await bcrypt.compare(oldPassword, user.password);
    if (!isPasswordValid) {
      const error = new Error('Eski şifre yanlış.');
      error.statusCode = 400;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.userRepository.changePassword(id, hashedPassword);

    // Eski token geçersiz kaldığı için yenisi dönülür
    return {
      message: 'Şifre başarıyla güncellendi.',
      ...this.buildAuthResponse({ id, role: user.role, password: hashedPassword }),
    };
  }

  buildAuthResponse(user) {
    const token = signToken({ id: user.id, role: user.role, pwd: passwordStamp(user.password) });
    return {
      token,
      role: user.role,
    };
  }
}

module.exports = AuthService;