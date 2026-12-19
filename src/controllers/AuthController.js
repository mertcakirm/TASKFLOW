const UserRepository = require('../repositories/UserRepository');
const AuthService = require('../services/AuthService');

const authService = new AuthService(new UserRepository());

module.exports = {
  register: async (req) => ({ data: await authService.register(req.valid.body) }),
  login: async (req) => ({ data: await authService.login(req.valid.body) }),
  changePassword: async (req) => ({ data: await authService.changePassword(req.user.id, req.valid.body) }),
};
