const { User, sequelize } = require('../src/context/context');
const { ROLES } = require('../src/constants/enums');

const main = async () => {
  const email = process.argv[2];
  if (!email) throw new Error('Kullanım: npm run make-manager -- <email>');

  const user = await User.findOne({ where: { email } });
  if (!user) throw new Error('Kullanıcı bulunamadı. Önce kayıt olun.');

  await user.update({ role: ROLES.MANAGER });
  console.log(`${email} artık yönetici.`);
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
