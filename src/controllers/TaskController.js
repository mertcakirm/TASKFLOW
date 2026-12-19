const TaskRepository = require('../repositories/TaskRepository');
const TaskService = require('../services/TaskService');

const taskService = new TaskService(new TaskRepository());

module.exports = {
  list: (req) => taskService.listTasks(req.valid.query, req.user.id),
  get: async (req) => ({ data: await taskService.getTask(req.params.id, req.user.id) }),
  create: async (req) => ({ data: await taskService.createTask(req.valid.body, req.user.id) }),
  update: async (req) => ({ data: await taskService.updateTask(req.params.id, req.valid.body, req.user.id) }),
  remove: (req) => taskService.deleteTask(req.params.id, req.user.id),
  restore: async (req) => ({ data: await taskService.restoreTask(req.params.id, req.user.id) }),
  listHistory: (req) => taskService.listHistory(req.params.id, req.valid.query, req.user.id),
  listComments: (req) => taskService.listComments(req.params.id, req.valid.query, req.user.id),
  addComment: async (req) => ({
    data: await taskService.addComment(req.params.id, req.valid.body.body, req.user.id),
  }),
  removeComment: (req) => taskService.removeComment(req.params.id, req.params.commentId, req.user.id),
};
