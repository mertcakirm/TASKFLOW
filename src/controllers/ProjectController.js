const ProjectRepository = require('../repositories/ProjectRepository');
const ProjectService = require('../services/ProjectService');

const projectService = new ProjectService(new ProjectRepository());

module.exports = {
  list: (req) => projectService.listProjects(req.valid.query, req.user.id),
  get: async (req) => ({ data: await projectService.getProject(req.params.id, req.user.id) }),
  create: async (req) => ({ data: await projectService.createProject(req.valid.body, req.user.id) }),
  update: async (req) => ({ data: await projectService.updateProject(req.params.id, req.valid.body, req.user.id) }),
  remove: (req) => projectService.deleteProject(req.params.id, req.user.id),
  restore: async (req) => ({ data: await projectService.restoreProject(req.params.id, req.user.id) }),
  transfer: async (req) => ({
    data: await projectService.transferProject(req.params.id, req.valid.body.ownerId, req.user.id),
  }),
  listMembers: async (req) => ({ data: await projectService.listMembers(req.params.id, req.user.id) }),
  addMember: async (req) => ({
    data: await projectService.addMember(req.params.id, req.valid.body.userId, req.user.id),
  }),
  removeMember: (req) => projectService.removeMember(req.params.id, req.params.userId, req.user.id),
};
