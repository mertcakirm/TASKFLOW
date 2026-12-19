const UserRepository = require('../repositories/UserRepository');
const TwoFactorService = require('../services/TwoFactorService');
const UserService = require('../services/UserService');

const twoFactorService = new TwoFactorService();
const userService = new UserService(new UserRepository());

module.exports = {
  list: (req) => userService.listUsers(req.valid.query),
  me: async (req) => ({ data: await userService.getUser(req.user.id) }),
  update: async (req) => ({ data: await userService.changeRole(req.user.id, req.params.id, req.valid.body.role) }),
  resetTwoFactor: (req) => twoFactorService.reset(req.user.id, req.params.id),
  remove: (req) => userService.deleteUser(req.user.id, req.params.id),
};
