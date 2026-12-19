const { User, sequelize } = require('../src/context/context');
const { mail } = require('../src/config/env');
const { ROLES } = require('../src/constants/enums');
const { audited } = require('../src/services/AuditService');
const InvitationService = require('../src/services/InvitationService');

const main = async () => {
  const email = process.argv[2];
  if (!email) throw new Error('Kullanım: npm run make-manager -- <email>');

  const user = await User.findOne({ where: { email } });
  if (user) {
    const details = { from: user.role, to: ROLES.MANAGER, source: 'cli' };
    await audited({ action: 'user.role_changed', targetId: user.id, details }, (transaction) =>
      user.update({ role: ROLES.MANAGER }, { transaction }),
    );
    console.log(`${email} artık yönetici.`);
    return;
  }

  const { token } = await new InvitationService().issue({ email, role: ROLES.MANAGER }, null);
  console.log(`${email} için yönetici daveti oluşturuldu (7 gün geçerli). Token:\n${token}`);
  if (mail.appUrl) console.log(`Bağlantı: ${mail.appUrl}/register?token=${token}`);
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
