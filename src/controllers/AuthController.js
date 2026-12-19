const UserRepository = require('../repositories/UserRepository');
const AuthService = require('../services/AuthService');
const SessionService = require('../services/SessionService');

const sessionService = new SessionService();
const authService = new AuthService(new UserRepository(), sessionService);

const MAIL_SENT = 'Adres uygunsa kısa süre içinde bir e-posta alacaksınız.';

module.exports = {
  register: (req) => authService.register(req.valid.body),
  login: async (req) => ({ data: await authService.login(req.valid.body) }),
  refresh: async (req) => ({ data: await sessionService.refresh(req.valid.body.refreshToken) }),
  logout: (req) => sessionService.revoke(req.valid.body.refreshToken),
  changePassword: async (req) => ({ data: await authService.changePassword(req.user.id, req.valid.body) }),
  resendVerification: async (req) => {
    await authService.resendVerification(req.valid.body);
    return { message: MAIL_SENT };
  },
  verifyEmail: (req) => authService.verifyEmail(req.valid.body),
  forgotPassword: async (req) => {
    await authService.forgotPassword(req.valid.body);
    return { message: MAIL_SENT };
  },
  resetPassword: (req) => authService.resetPassword(req.valid.body),
};
