const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { mail } = require('../config/env');
const { signToken, verifyToken, passwordStamp } = require('../utils/jwt');
const { sequelize, Invitation } = require('../context/context');
const { createSecret, hashSecret } = require('../utils/secretToken');
const httpError = require('../utils/httpError');
const mailer = require('../utils/mailer');
const logger = require('../utils/logger');
const { record } = require('./AuditService');

// Kayıtsız adreste de şifre karşılaştırılır: yanıt süresi adresin kayıtlı olduğunu belli etmesin
const UNKNOWN_USER_HASH = bcrypt.hashSync(createSecret(), 10);

// Yanıt, adresin kayıtlı olup olmadığını belli etmesin diye gönderim beklenmez
const sendInBackground = (message) => {
  mailer.send(message).catch((error) => logger.error(error, 'E-posta gönderilemedi'));
};

class AuthService {
  constructor(userRepository, sessionService, twoFactorService) {
    this.twoFactorService = twoFactorService;
    this.userRepository = userRepository;
    this.sessionService = sessionService;
  }

  // Sadece davetle: e-posta ve rol davetten gelir
  async register({ token, password, name }) {
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await sequelize.transaction(async (transaction) => {
      const invitation = await Invitation.findOne({
        where: { tokenHash: hashSecret(token), acceptedAt: null, expiresAt: { [Op.gt]: new Date() } },
        lock: transaction.LOCK.UPDATE,
        transaction,
      });
      if (!invitation) throw httpError(400, 'INVITATION_INVALID', 'Davet geçersiz, kullanılmış veya süresi dolmuş.');

      await invitation.update({ acceptedAt: new Date() }, { transaction });
      const { email, role } = invitation;
      const created = await this.userRepository.create({ email, role, name, password: passwordHash }, { transaction });
      const entry = { actorId: created.id, action: 'user.registered', targetId: created.id, details: { role } };
      await record(entry, transaction);
      return created;
    });

    return await this.sessionService.create(user);
  }

  async login({ email, password, code }) {
    const user = await this.userRepository.findByEmail(email);
    const passwordMatches = await bcrypt.compare(password, user?.password ?? UNKNOWN_USER_HASH);
    if (!user || !passwordMatches) {
      throw httpError(401, 'INVALID_CREDENTIALS', 'Geçersiz email veya şifre.');
    }
    if (user.totpEnabledAt) {
      if (!code) return { twoFactorRequired: true };
      if (!(await this.twoFactorService.verify(user, code))) {
        throw httpError(401, 'INVALID_TWO_FACTOR_CODE', 'Doğrulama kodu hatalı.');
      }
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

  async setPassword(user, newPassword) {
    await user.update({ password: await bcrypt.hash(newPassword, 10) });
    await this.sessionService.revokeAll(user.id);
  }

  async forgotPassword({ email }) {
    if (!mailer.enabled) throw httpError(503, 'MAIL_NOT_CONFIGURED', 'E-posta gönderimi yapılandırılmamış.');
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
    const invalid = httpError(400, 'LINK_INVALID', 'Bağlantı geçersiz veya süresi dolmuş.');
    let decoded;
    try {
      decoded = verifyToken(token, 'reset-password');
    } catch {
      throw invalid;
    }

    const user = await this.userRepository.findById(decoded.id);
    if (!user || decoded.pwd !== passwordStamp(user.password)) throw invalid;
    await this.setPassword(user, newPassword);
  }
}

module.exports = AuthService;
