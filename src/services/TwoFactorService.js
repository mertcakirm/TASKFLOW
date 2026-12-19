const crypto = require('crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { RecoveryCode, User } = require('../context/context');
const { encrypt, decrypt } = require('../utils/encryption');
const { hashSecret } = require('../utils/secretToken');
const { toBase32, findStep } = require('../utils/totp');
const httpError = require('../utils/httpError');
const logger = require('../utils/logger');
const { audited } = require('./AuditService');

const RECOVERY_CODE_COUNT = 8;
const DISABLED = { totpSecret: null, totpEnabledAt: null, totpLastStep: null };

const invalidCode = (status) => httpError(status, 'INVALID_TWO_FACTOR_CODE', 'Doğrulama kodu hatalı.');

// JWT_SECRET değiştiyse çözülemez: kurtarma kodları çalışır, yarım kalan kurulum yeniden başlatılır
const readSecret = (user) => {
  try {
    return decrypt(user.totpSecret);
  } catch (error) {
    logger.error(error, 'TOTP sırrı çözülemedi');
    return null;
  }
};

const assertPassword = async (user, password) => {
  if (!(await bcrypt.compare(password, user.password))) {
    throw httpError(400, 'WRONG_PASSWORD', 'Şifre yanlış.');
  }
};

class TwoFactorService {
  async setup(userId, password) {
    const user = await User.findByPk(userId);
    if (user.totpEnabledAt) throw httpError(409, 'TWO_FACTOR_ALREADY_ENABLED', 'İki adımlı giriş zaten açık.');
    await assertPassword(user, password);

    const secret = crypto.randomBytes(20);
    await user.update({ totpSecret: encrypt(secret) });

    const base32 = toBase32(secret);
    const account = encodeURIComponent(`TaskFlow:${user.email}`);
    return { secret: base32, otpauthUrl: `otpauth://totp/${account}?secret=${base32}&issuer=TaskFlow` };
  }

  // Kurtarma kodları sadece burada, bir kez gösterilir
  async enable(userId, code) {
    const user = await User.findByPk(userId);
    if (user.totpEnabledAt) throw httpError(409, 'TWO_FACTOR_ALREADY_ENABLED', 'İki adımlı giriş zaten açık.');
    const secret = user.totpSecret && readSecret(user);
    if (!secret) throw httpError(400, 'TWO_FACTOR_NOT_SET_UP', 'Önce kurulumu başlatın.');

    const step = findStep(secret, code);
    if (step === undefined) throw invalidCode(400);

    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () => crypto.randomBytes(8).toString('hex'));
    await audited({ actorId: userId, action: 'two_factor.enabled', targetId: userId }, async (transaction) => {
      await user.update({ totpEnabledAt: new Date(), totpLastStep: step }, { transaction });
      await RecoveryCode.destroy({ where: { userId }, transaction });
      await RecoveryCode.bulkCreate(
        recoveryCodes.map((recoveryCode) => ({ userId, codeHash: hashSecret(recoveryCode) })),
        { transaction },
      );
    });
    return { user, recoveryCodes };
  }

  // Her kod bir kez geçer: koşullu yazma, aynı kodla gelen eşzamanlı iki istekten birini reddeder
  async verify(user, code) {
    if (!/^\d{6}$/.test(code)) {
      const codeHash = hashSecret(code.toLowerCase());
      return (await RecoveryCode.destroy({ where: { userId: user.id, codeHash }, limit: 1 })) > 0;
    }

    const secret = readSecret(user);
    const step = secret && findStep(secret, code);
    if (!step) return false;

    const [claimed] = await User.update(
      { totpLastStep: step },
      { where: { id: user.id, totpLastStep: { [Op.lt]: step } } },
    );
    return claimed > 0;
  }

  async disable(userId, { password, code }) {
    const user = await User.findByPk(userId);
    if (!user.totpEnabledAt) throw httpError(400, 'TWO_FACTOR_NOT_ENABLED', 'İki adımlı giriş açık değil.');
    await assertPassword(user, password);
    if (!(await this.verify(user, code))) throw invalidCode(400);
    await this.remove(user, { actorId: userId, action: 'two_factor.disabled' });
  }

  // Telefonunu ve kurtarma kodlarını kaybeden kullanıcı için
  async reset(actorId, userId, details) {
    const user = await User.findByPk(userId);
    if (!user) throw httpError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
    if (user.id === actorId) {
      throw httpError(403, 'FORBIDDEN', 'Kendi iki adımlı girişinizi şifre ve kodla kapatabilirsiniz.');
    }
    await this.remove(user, { actorId, action: 'two_factor.reset', details });
  }

  async remove(user, entry) {
    await audited({ ...entry, targetId: user.id }, async (transaction) => {
      await user.update(DISABLED, { transaction });
      await RecoveryCode.destroy({ where: { userId: user.id }, transaction });
    });
  }
}

module.exports = TwoFactorService;
