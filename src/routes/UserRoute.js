const { ROLES } = require('../constants/enums');
const userController = require('../controllers/UserController');
const schemas = require('../schemas/user');
const responses = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/users', 'Users');
const roles = [ROLES.MANAGER];

routes.add('get', '/', {
  summary: 'Kullanıcıları listele',
  roles,
  query: schemas.list,
  response: responses.page(responses.user),
  handler: userController.list,
});
routes.add('get', '/me', {
  summary: 'Giriş yapan kullanıcı',
  response: responses.data(responses.user),
  handler: userController.me,
});
routes.add('patch', '/:id', {
  summary: 'Kullanıcının rolünü değiştir',
  roles,
  body: schemas.update,
  response: responses.data(responses.user),
  handler: userController.update,
});
routes.add('delete', '/:id', { summary: 'Kullanıcıyı sil', roles, status: 204, handler: userController.remove });
routes.add('delete', '/:id/2fa', {
  summary: 'Kullanıcının iki adımlı girişini sıfırla',
  roles,
  status: 204,
  handler: userController.resetTwoFactor,
});

module.exports = routes;
