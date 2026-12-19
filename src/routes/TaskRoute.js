const { ROLES } = require('../constants/enums');
const taskController = require('../controllers/TaskController');
const schemas = require('../schemas/task');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/tasks', 'Tasks');
const roles = [ROLES.MANAGER];

routes.add('get', '/', { summary: 'Görevleri listele', query: schemas.list, handler: taskController.list });
routes.add('get', '/:id', { summary: 'Görev detayı', handler: taskController.get });
routes.add('post', '/', {
  summary: 'Görev oluştur',
  roles,
  body: schemas.create,
  status: 201,
  handler: taskController.create,
});
routes.add('patch', '/:id', {
  summary: 'Görevi güncelle (atanan kişi sadece status)',
  body: schemas.update,
  handler: taskController.update,
});
routes.add('delete', '/:id', { summary: 'Görevi sil', roles, status: 204, handler: taskController.remove });

module.exports = routes;
