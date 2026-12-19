const ProjectRepository = require('../repositories/ProjectRepository');
const TaskRepository = require('../repositories/TaskRepository');
const ProjectService = require('../services/ProjectService');
const SummaryService = require('../services/SummaryService');
const TaskService = require('../services/TaskService');

const summaryService = new SummaryService(
  new ProjectService(new ProjectRepository()),
  new TaskService(new TaskRepository()),
);

module.exports = {
  get: async (req) => ({ data: await summaryService.getSummary(req.user.id) }),
  listProjects: (req) => summaryService.listProjects(req.valid.query, req.user.id),
};
