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

module.exports = routes;
