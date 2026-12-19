const crypto = require('crypto');
const { Op } = require('sequelize');
const { sequelize, RefreshToken, User } = require('../context/context');
const { jwt, refreshTokenDays } = require('../config/env');
const { signToken, passwordStamp } = require('../utils/jwt');
const { createSecret, hashSecret } = require('../utils/secretToken');
const httpError = require('../utils/httpError');

const DAY = 24 * 60 * 60 * 1000;

// Yenileme token'ları tek kullanımlıktır. Aynı girişten türeyenler bir "family" oluşturur.
class SessionService {
  async create(user, { familyId = crypto.randomUUID(), transaction } = {}) {
    const refreshToken = createSecret();

    await RefreshToken.destroy({ where: { userId: user.id, expiresAt: { [Op.lt]: new Date() } }, transaction });
    await RefreshToken.create(
      {
        userId: user.id,
        familyId,
        tokenHash: hashSecret(refreshToken),
        expiresAt: new Date(Date.now() + refreshTokenDays * DAY),
      },
      { transaction },
    );

    return {
      accessToken: signToken({ id: user.id, pwd: passwordStamp(user.password) }, 'access', jwt.expiresIn),
      refreshToken,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }

  async refresh(refreshToken) {
    const session = await sequelize.transaction(async (transaction) => {
      const row = await RefreshToken.findOne({
        where: { tokenHash: hashSecret(refreshToken) },
        lock: transaction.LOCK.UPDATE,
        transaction,
      });
      if (!row || row.expiresAt < new Date()) return null;

      // Kullanılmış token tekrar gelirse çalınmış olabilir: o girişin tüm token'ları iptal edilir
      if (row.usedAt) {
        await RefreshToken.destroy({ where: { familyId: row.familyId }, transaction });
        return null;
      }

      await row.update({ usedAt: new Date() }, { transaction });
      const user = await User.findByPk(row.userId, { transaction });
      return await this.create(user, { familyId: row.familyId, transaction });
    });

    if (!session) throw httpError(401, 'REFRESH_TOKEN_INVALID', 'Oturum geçersiz. Lütfen tekrar giriş yapın.');
    return session;
  }

  async revoke(refreshToken) {
    const row = await RefreshToken.findOne({ where: { tokenHash: hashSecret(refreshToken) } });
    if (row) await RefreshToken.destroy({ where: { familyId: row.familyId } });
  }

  async revokeAll(userId) {
    await RefreshToken.destroy({ where: { userId } });
  }
}

module.exports = SessionService;
