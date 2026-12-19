const authController = require('../controllers/AuthController');
const schemas = require('../schemas/auth');
const { registerLimiter, passwordLimiter } = require('../middlewares/rateLimiter');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/auth', 'Auth');

routes.add('post', '/register', {
  summary: 'Kayıt ol',
  auth: false,
  limiter: registerLimiter,
  body: schemas.register,
  status: 201,
  handler: authController.register,
});
routes.add('post', '/login', {
  summary: 'Giriş yap',
  auth: false,
  limiter: passwordLimiter,
  body: schemas.login,
  handler: authController.login,
});
routes.add('put', '/password', {
  summary: 'Şifre değiştir',
  limiter: passwordLimiter,
  body: schemas.changePassword,
  handler: authController.changePassword,
});

module.exports = routes;
