const bcrypt = require('bcrypt');
const { mail } = require('../config/env');
const { signToken, verifyToken, passwordStamp } = require('../utils/jwt');
const httpError = require('../utils/httpError');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');

// Yanıt, adresin kayıtlı olup olmadığını belli etmesin diye gönderim beklenmez
const sendInBackground = (message) => {
  mailer.send(message).catch((error) => logger.error(error, 'E-posta gönderilemedi'));
};

class AuthService {
  constructor(userRepository, sessionService) {
    this.userRepository = userRepository;
    this.sessionService = sessionService;
  }

  async register({ email, password, name }) {
    if (await this.userRepository.findByEmail(email)) {
      throw httpError(409, 'EMAIL_TAKEN', 'Bu email adresi zaten kullanımda.');
    }

    const user = await this.userRepository.create({
      email,
      name,
      password: await bcrypt.hash(password, 10),
      emailVerifiedAt: mailer.enabled ? null : new Date(),
    });
    if (!mailer.enabled) return { data: await this.sessionService.create(user) };

    this.sendVerification(user);
    return {
      message: 'Kayıt alındı. Giriş yapmak için e-postanızdaki bağlantıyla adresinizi doğrulayın.',
      data: { user: { id: user.id, name: user.name, email: user.email, role: user.role } },
    };
  }

  async login({ email, password }) {
    const user = await this.userRepository.findByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw httpError(401, 'INVALID_CREDENTIALS', 'Geçersiz email veya şifre.');
    }
    if (mailer.enabled && !user.emailVerifiedAt) {
      throw httpError(403, 'EMAIL_NOT_VERIFIED', 'Önce e-posta adresinizi doğrulayın.');
    }

    return await this.sessionService.create(user);
  }

  // Diğer tüm oturumlar kapanır, yeni oturum döner
  async changePassword(id, { oldPassword, newPassword }) {
    const user = await this.userRepository.findById(id);
    if (!(await bcrypt.compare(oldPassword, user.password))) {
      throw httpError(400, 'WRONG_PASSWORD', 'Eski şifre yanlış.');
    }

    await this.setPassword(user, newPassword);
    return await this.sessionService.create(user);
  }

  async setPassword(user, newPassword, extra = {}) {
    await user.update({ password: await bcrypt.hash(newPassword, 10), ...extra });
    await this.sessionService.revokeAll(user.id);
  }

  sendVerification(user) {
    const token = signToken({ id: user.id }, 'verify-email', '24h');
    sendInBackground({
      to: user.email,
      subject: 'TaskFlow: e-posta adresinizi doğrulayın',
      text: `Adresinizi doğrulamak için 24 saat içinde açın:\n${mail.appUrl}/verify-email?token=${token}`,
    });
  }

  assertMailEnabled() {
    if (!mailer.enabled) throw httpError(503, 'MAIL_NOT_CONFIGURED', 'E-posta gönderimi yapılandırılmamış.');
  }

  async resendVerification({ email }) {
    this.assertMailEnabled();
    const user = await this.userRepository.findByEmail(email);
    if (user && !user.emailVerifiedAt) this.sendVerification(user);
  }

  async verifyEmail({ token }) {
    const user = await this.findByMailToken(token, 'verify-email');
    if (!user.emailVerifiedAt) await user.update({ emailVerifiedAt: new Date() });
  }

  async forgotPassword({ email }) {
    this.assertMailEnabled();
    const user = await this.userRepository.findByEmail(email);
    if (!user) return;

    // pwd sayesinde bağlantı tek kullanımlıktır: şifre değişince geçersiz olur
    const token = signToken({ id: user.id, pwd: passwordStamp(user.password) }, 'reset-password', '30m');
    sendInBackground({
      to: user.email,
      subject: 'TaskFlow: şifre sıfırlama',
      text: `Şifrenizi sıfırlamak için 30 dakika içinde açın:\n${mail.appUrl}/reset-password?token=${token}\n\nBu isteği siz yapmadıysanız bu e-postayı yok sayın.`,
    });
  }

  async resetPassword({ token, newPassword }) {
    const user = await this.findByMailToken(token, 'reset-password');
    await this.setPassword(user, newPassword, { emailVerifiedAt: user.emailVerifiedAt ?? new Date() });
  }

  async findByMailToken(token, purpose) {
    const invalid = httpError(400, 'LINK_INVALID', 'Bağlantı geçersiz veya süresi dolmuş.');
    let decoded;
    try {
      decoded = verifyToken(token, purpose);
    } catch {
      throw invalid;
    }

    const user = await this.userRepository.findById(decoded.id);
    if (!user || (decoded.pwd && decoded.pwd !== passwordStamp(user.password))) throw invalid;
    return user;
  }
}

module.exports = AuthService;
