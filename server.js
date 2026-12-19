require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const context = require('./src/context/context');
const { getJwtSecret } = require('./src/utils/jwt');

const PORT = process.env.PORT || 3000; 

const httpServer = http.createServer(app);

const startServer = async () => {
    try {
        getJwtSecret();

        await context.sequelize.authenticate();
        console.log('Veritabanı bağlantısı başarıyla sağlandı.');

        // alter: true kullanılmaz: her açılışta yeni bir unique indeks ekler, 64 sınırında sunucu açılmaz
        await context.sequelize.sync();
        console.log('Tüm modeller veritabanı ile senkronize edildi.');

        httpServer.listen(PORT, () => {
            console.log(`Sunucu çalışıyor: http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('Sunucu başlatılırken hata oluştu:', error);
        process.exit(1);
    }
};

startServer();