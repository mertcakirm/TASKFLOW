const { ROLES } = require('../constants/enums');
const invitationController = require('../controllers/InvitationController');
const schemas = require('../schemas/invitation');
const responses = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/invitations', 'Invitations');
const roles = [ROLES.MANAGER];

routes.add('get', '/', {
  summary: 'Bekleyen davetler',
  roles,
  query: schemas.list,
  response: responses.page(responses.invitation),
  handler: invitationController.list,
});
routes.add('post', '/', {
  summary: 'Kullanıcı davet et (e-posta kapalıysa yanıtta token döner)',
  roles,
  body: schemas.create,
  status: 201,
  response: responses.data(responses.createdInvitation),
  handler: invitationController.create,
});
routes.add('delete', '/:id', { summary: 'Daveti iptal et', roles, status: 204, handler: invitationController.remove });

module.exports = routes;
