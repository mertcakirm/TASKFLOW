const summaryController = require('../controllers/SummaryController');
const projectSchemas = require('../schemas/project');
const { data, page, summary, projectProgress } = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/summary', 'Summary');

routes.add('get', '/', {
  summary: 'Görebildiğiniz görevlerin sayıları',
  response: data(summary),
  handler: summaryController.get,
});
routes.add('get', '/projects', {
  summary: 'Projelerin ilerlemesi (görebildiğiniz görevlere göre, yüzde)',
  query: projectSchemas.list.omit({ deleted: true }),
  response: page(projectProgress),
  handler: summaryController.listProjects,
});

module.exports = routes;
