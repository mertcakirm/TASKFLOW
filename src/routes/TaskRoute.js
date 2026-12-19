const { ROLES } = require('../constants/enums');
const taskController = require('../controllers/TaskController');
const schemas = require('../schemas/task');
const responses = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/tasks', 'Tasks');
const roles = [ROLES.MANAGER];

routes.add('get', '/', {
  summary: 'Görevleri listele',
  query: schemas.list,
  response: responses.page(responses.task),
  handler: taskController.list,
});
routes.add('get', '/:id', {
  summary: 'Görev detayı',
  response: responses.data(responses.task),
  handler: taskController.get,
});
routes.add('post', '/', {
  summary: 'Görev oluştur',
  roles,
  body: schemas.create,
  status: 201,
  response: responses.data(responses.task),
  handler: taskController.create,
});
routes.add('patch', '/:id', {
  summary: 'Görevi güncelle (atanan kişi sadece status)',
  body: schemas.update,
  response: responses.data(responses.task),
  handler: taskController.update,
});
routes.add('delete', '/:id', { summary: 'Görevi sil', roles, status: 204, handler: taskController.remove });

routes.add('post', '/:id/restore', {
  summary: 'Silinen görevi geri al',
  roles,
  response: responses.data(responses.task),
  handler: taskController.restore,
});
routes.add('get', '/:id/history', {
  summary: 'Görevin değişiklik geçmişi',
  query: schemas.subList,
  response: responses.page(responses.history),
  handler: taskController.listHistory,
});
routes.add('get', '/:id/comments', {
  summary: 'Görevin yorumları',
  query: schemas.subList,
  response: responses.page(responses.commentDetail),
  handler: taskController.listComments,
});
routes.add('post', '/:id/comments', {
  summary: 'Yorum ekle',
  body: schemas.comment,
  status: 201,
  response: responses.data(responses.comment),
  handler: taskController.addComment,
});
routes.add('delete', '/:id/comments/:commentId', {
  summary: 'Kendi yorumunu sil',
  status: 204,
  handler: taskController.removeComment,
});

routes.add('get', '/:id/attachments', {
  summary: 'Görevin dosyaları',
  response: responses.data(responses.attachment.array()),
  handler: taskController.listAttachments,
});
routes.add('post', '/:id/attachments', {
  summary: 'Dosya ekle (gövde dosyanın kendisi, en fazla 10 MB)',
  query: schemas.attachment,
  upload: true,
  status: 201,
  response: responses.data(responses.attachment),
  handler: taskController.addAttachment,
});
routes.add('get', '/:id/attachments/:attachmentId', {
  summary: 'Dosyayı indir',
  download: true,
  handler: taskController.downloadAttachment,
});
routes.add('delete', '/:id/attachments/:attachmentId', {
  summary: 'Dosyayı kalıcı sil (yükleyen veya proje sahibi)',
  status: 204,
  handler: taskController.removeAttachment,
});

module.exports = routes;
