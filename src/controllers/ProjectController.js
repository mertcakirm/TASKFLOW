const ProjectRepository = require('../repositories/ProjectRepository');
const ProjectService = require('../services/ProjectService');

const projectService = new ProjectService(new ProjectRepository());

module.exports = {
  list: (req) => projectService.listProjects(req.valid.query, req.user.id),
  get: async (req) => ({ data: await projectService.getProject(req.params.id, req.user.id) }),
  create: async (req) => ({ data: await projectService.createProject(req.valid.body, req.user.id) }),
  update: async (req) => ({ data: await projectService.updateProject(req.params.id, req.valid.body, req.user.id) }),
  remove: (req) => projectService.deleteProject(req.params.id, req.user.id),
};
