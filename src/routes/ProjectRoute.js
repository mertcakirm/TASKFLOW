const { ROLES } = require('../constants/enums');
const projectController = require('../controllers/ProjectController');
const schemas = require('../schemas/project');
const responses = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/projects', 'Projects');
const roles = [ROLES.MANAGER];

routes.add('get', '/', {
  summary: 'Projeleri listele',
  query: schemas.list,
  response: responses.page(responses.project),
  handler: projectController.list,
});
routes.add('get', '/:id', {
  summary: 'Proje detayı',
  response: responses.data(responses.projectDetail),
  handler: projectController.get,
});
routes.add('post', '/', {
  summary: 'Proje oluştur',
  roles,
  body: schemas.create,
  status: 201,
  response: responses.data(responses.project),
  handler: projectController.create,
});
routes.add('patch', '/:id', {
  summary: 'Projeyi güncelle',
  roles,
  body: schemas.update,
  response: responses.data(responses.project),
  handler: projectController.update,
});
routes.add('delete', '/:id', { summary: 'Projeyi sil', roles, status: 204, handler: projectController.remove });

routes.add('post', '/:id/restore', {
  summary: 'Silinen projeyi geri al',
  roles,
  response: responses.data(responses.project),
  handler: projectController.restore,
});
routes.add('post', '/:id/transfer', {
  summary: 'Projeyi başka bir yöneticiye devret',
  roles,
  body: schemas.transfer,
  response: responses.data(responses.project),
  handler: projectController.transfer,
});
routes.add('get', '/:id/members', {
  summary: 'Proje üyeleri',
  response: responses.data(responses.memberDetail.array()),
  handler: projectController.listMembers,
});
routes.add('post', '/:id/members', {
  summary: 'Projeye üye ekle',
  roles,
  body: schemas.member,
  status: 201,
  response: responses.data(responses.member),
  handler: projectController.addMember,
});
routes.add('delete', '/:id/members/:userId', {
  summary: 'Üyeyi projeden çıkar',
  roles,
  status: 204,
  handler: projectController.removeMember,
});

module.exports = routes;
