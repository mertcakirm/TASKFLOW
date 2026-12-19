const { Op, Transaction } = require('sequelize');
const { mail } = require('../config/env');
const { sequelize, Invitation, User } = require('../context/context');
const { createSecret, hashSecret } = require('../utils/secretToken');
const { toFindOptions, toPage } = require('../utils/pagination');
const httpError = require('../utils/httpError');
const logger = require('../utils/logger');
const mailer = require('../utils/mailer');
const { audited, record } = require('./AuditService');

const VALID_DAYS = 7;
const PUBLIC_FIELDS = ['id', 'email', 'role', 'invitedBy', 'expiresAt', 'createdAt'];

class InvitationService {
  // Aynı adrese yeni davet, bekleyen eskisinin yerine geçer
  async issue({ email, role }, managerId) {
    if (await User.findOne({ where: { email } })) {
      throw httpError(409, 'EMAIL_TAKEN', 'Bu email adresi zaten kullanımda.');
    }

    const token = createSecret();
    // READ COMMITTED: varsayılan düzeyde aynı adrese eşzamanlı davetler birbirini kilitler (deadlock)
    const isolationLevel = Transaction.ISOLATION_LEVELS.READ_COMMITTED;
    const invitation = await sequelize.transaction({ isolationLevel }, async (transaction) => {
      // Aynı yöneticinin çift tıklaması sıraya girer, tek davet kalır
      if (managerId) await User.findByPk(managerId, { lock: transaction.LOCK.UPDATE, transaction });
      await Invitation.destroy({ where: { email, acceptedAt: null }, transaction });
      const created = await Invitation.create(
        {
          email,
          role,
          invitedBy: managerId,
          tokenHash: hashSecret(token),
          expiresAt: new Date(Date.now() + VALID_DAYS * 24 * 60 * 60 * 1000),
        },
        { transaction },
      );
      const entry = {
        actorId: managerId,
        action: 'invitation.created',
        targetId: created.id,
        details: { email, role },
      };
      await record(entry, transaction);
      return created;
    });

    const { id, expiresAt } = invitation;
    return { id, email, role, expiresAt, token };
  }

  async create(data, managerId) {
    const { token, ...invitation } = await this.issue(data, managerId);
    // E-posta kapalıysa token'ı davet edilene yönetici iletir
    if (!mailer.enabled) return { ...invitation, token };

    try {
      await mailer.send({
        to: invitation.email,
        subject: 'TaskFlow daveti',
        text: `TaskFlow'a davet edildiniz. Hesabınızı ${VALID_DAYS} gün içinde oluşturun:\n${mail.appUrl}/register?token=${token}`,
      });
    } catch (error) {
      logger.error(error, 'Davet e-postası gönderilemedi');
      throw httpError(503, 'MAIL_FAILED', 'Davet e-postası gönderilemedi. Lütfen tekrar deneyin.');
    }
    return invitation;
  }

  async list(query) {
    const where = { acceptedAt: null, expiresAt: { [Op.gt]: new Date() } };
    return toPage(
      await Invitation.findAndCountAll({ where, attributes: PUBLIC_FIELDS, ...toFindOptions(query) }),
      query,
    );
  }

  async revoke(id, managerId) {
    // MySQL '23abc' değerini 23 sayar
    const invitation = /^\d+$/.test(id) && (await Invitation.findOne({ where: { id, acceptedAt: null } }));
    if (!invitation) throw httpError(404, 'INVITATION_NOT_FOUND', 'Bekleyen davet bulunamadı.');

    await audited(
      {
        actorId: managerId,
        action: 'invitation.revoked',
        targetId: invitation.id,
        details: { email: invitation.email },
      },
      (transaction) => invitation.destroy({ transaction }),
    );
  }
}

module.exports = InvitationService;
