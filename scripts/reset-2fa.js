// Tek yönetici telefonunu ve kurtarma kodlarını kaybederse kullanılır
const { User, sequelize } = require('../src/context/context');
const TwoFactorService = require('../src/services/TwoFactorService');

const main = async () => {
  const email = process.argv[2];
  const user = email && (await User.findOne({ where: { email } }));
  if (!user) throw new Error('Kullanım: npm run reset-2fa -- <kayıtlı email>');

  await new TwoFactorService().reset(null, user.id, { source: 'cli' });
  console.log(`${email} için iki adımlı giriş kapatıldı.`);
};

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
