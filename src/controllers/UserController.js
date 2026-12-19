const UserRepository = require('../repositories/UserRepository');
const UserService = require('../services/UserService');

const userService = new UserService(new UserRepository());

module.exports = {
  list: (req) => userService.listUsers(req.valid.query),
  me: async (req) => ({ data: await userService.getUser(req.user.id) }),
  update: async (req) => ({ data: await userService.changeRole(req.user.id, req.params.id, req.valid.body.role) }),
  remove: (req) => userService.deleteUser(req.user.id, req.params.id),
};
