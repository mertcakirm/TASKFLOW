const { ROLES } = require('../constants/enums');
const projectController = require('../controllers/ProjectController');
const schemas = require('../schemas/project');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/projects', 'Projects');
const roles = [ROLES.MANAGER];

routes.add('get', '/', { summary: 'Projeleri listele', query: schemas.list, handler: projectController.list });
routes.add('get', '/:id', { summary: 'Proje detayı', handler: projectController.get });
routes.add('post', '/', {
  summary: 'Proje oluştur',
  roles,
  body: schemas.create,
  status: 201,
  handler: projectController.create,
});
routes.add('patch', '/:id', {
  summary: 'Projeyi güncelle',
  roles,
  body: schemas.update,
  handler: projectController.update,
});
routes.add('delete', '/:id', { summary: 'Projeyi sil', roles, status: 204, handler: projectController.remove });

routes.add('post', '/:id/restore', {
  summary: 'Silinen projeyi geri al',
  roles,
  handler: projectController.restore,
});
routes.add('post', '/:id/transfer', {
  summary: 'Projeyi başka bir yöneticiye devret',
  roles,
  body: schemas.transfer,
  handler: projectController.transfer,
});
routes.add('get', '/:id/members', { summary: 'Proje üyeleri', handler: projectController.listMembers });
routes.add('post', '/:id/members', {
  summary: 'Projeye üye ekle',
  roles,
  body: schemas.member,
  status: 201,
  handler: projectController.addMember,
});
routes.add('delete', '/:id/members/:userId', {
  summary: 'Üyeyi projeden çıkar',
  roles,
  status: 204,
  handler: projectController.removeMember,
});

module.exports = routes;
