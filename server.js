const env = require('./src/config/env');
const app = require('./src/app');
const logger = require('./src/utils/logger');
const { flush } = require('./src/utils/monitoring');
const { schedulePurge } = require('./src/services/PurgeService');
const { sequelize } = require('./src/context/context');
const migrator = require('./src/context/migrator');

const SHUTDOWN_TIMEOUT_MS = 10000;

// Yeni istek almayı bırakır, süren istekleri bitirir, sonra veritabanını kapatır
const shutdown = (server) => {
  logger.info('Sunucu kapanıyor');
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  server.close(async () => {
    await sequelize.close();
    await flush();
    process.exit(0);
  });
};

const startServer = async () => {
  try {
    await sequelize.authenticate();

    const pending = await migrator.pending();
    if (pending.length > 0) {
      throw new Error(`Uygulanmamış ${pending.length} migration var. Önce "npm run migrate" çalıştırın.`);
    }

    const server = app.listen(env.port, (error) => {
      if (error) throw error;
      logger.info(`Sunucu çalışıyor: http://localhost:${env.port}`);
    });
    schedulePurge();
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => shutdown(server));
  } catch (error) {
    logger.fatal(error, 'Sunucu başlatılamadı');
    await flush();
    process.exit(1);
  }
};

startServer();
