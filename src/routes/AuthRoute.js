const authController = require('../controllers/AuthController');
const schemas = require('../schemas/auth');
const { registerLimiter, passwordLimiter, accountLimiter, mailLimiter } = require('../middlewares/rateLimiter');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/auth', 'Auth');

routes.add('post', '/register', {
  summary: "Davet token'ıyla kayıt ol",
  auth: false,
  limiter: registerLimiter,
  body: schemas.register,
  status: 201,
  handler: authController.register,
});
routes.add('post', '/login', {
  summary: 'Giriş yap (twoFactorRequired dönerse code ile tekrar gönder)',
  auth: false,
  limiter: [passwordLimiter, accountLimiter],
  body: schemas.login,
  handler: authController.login,
});
routes.add('put', '/password', {
  summary: 'Şifre değiştir',
  limiter: passwordLimiter,
  body: schemas.changePassword,
  handler: authController.changePassword,
});

routes.add('post', '/refresh', {
  summary: "Yenileme token'ıyla yeni oturum al (token tek kullanımlıktır)",
  auth: false,
  body: schemas.refreshToken,
  handler: authController.refresh,
});
routes.add('post', '/logout', {
  summary: "Çıkış yap, yenileme token'ını iptal et",
  auth: false,
  body: schemas.refreshToken,
  status: 204,
  handler: authController.logout,
});
routes.add('post', '/forgot-password', {
  summary: 'Şifre sıfırlama e-postası iste',
  auth: false,
  limiter: mailLimiter,
  body: schemas.email,
  status: 202,
  handler: authController.forgotPassword,
});
routes.add('post', '/reset-password', {
  summary: "E-postadaki token'la yeni şifre belirle",
  auth: false,
  body: schemas.resetPassword,
  status: 204,
  handler: authController.resetPassword,
});

routes.add('post', '/2fa/setup', {
  summary: 'İki adımlı giriş kurulumunu başlat',
  limiter: passwordLimiter,
  body: schemas.password,
  handler: authController.setupTwoFactor,
});
routes.add('post', '/2fa/enable', {
  summary: 'Uygulamadaki kodla iki adımlı girişi aç',
  limiter: passwordLimiter,
  body: schemas.code,
  handler: authController.enableTwoFactor,
});
routes.add('post', '/2fa/disable', {
  summary: 'İki adımlı girişi kapat',
  limiter: passwordLimiter,
  body: schemas.disableTwoFactor,
  status: 204,
  handler: authController.disableTwoFactor,
});

module.exports = routes;
