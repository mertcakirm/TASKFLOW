const env = require('./src/config/env');
const app = require('./src/app');
const { sequelize } = require('./src/context/context');
const migrator = require('./src/context/migrator');

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('Veritabanı bağlantısı başarıyla sağlandı.');

    const pending = await migrator.pending();
    if (pending.length > 0) {
      throw new Error(`Uygulanmamış ${pending.length} migration var. Önce "npm run migrate" çalıştırın.`);
    }

    app.listen(env.port, (error) => {
      if (error) throw error;
      console.log(`Sunucu çalışıyor: http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error('Sunucu başlatılırken hata oluştu:', error);
    process.exit(1);
  }
};

startServer();
