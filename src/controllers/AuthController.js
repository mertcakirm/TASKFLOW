const _context = require('../context/context');
const UserRepository = require('../repositories/UserRepository');
const AuthService = require('../services/AuthService');

// Hatalar Express 5 tarafından errorHandler middleware'ine iletilir.
class AuthController {
  constructor(authService) {
    this.authService = authService;
  }

  register = async (req, res) => {
    const { email, password, name } = req.body;
    const result = await this.authService.register({ email, password, name });

    return res.status(201).json(result);
  };

  login = async (req, res) => {
    const { email, password } = req.body;
    const result = await this.authService.login({ email, password });

    return res.status(200).json(result);
  };

  changePassword = async (req, res) => {
    const { id } = req.user;
    const { oldPassword, newPassword } = req.body;
    const result = await this.authService.changePassword(id, { oldPassword, newPassword });

    return res.status(200).json(result);
  };
}

const userRepository = new UserRepository(_context);
const authService = new AuthService(userRepository);

module.exports = new AuthController(authService);
