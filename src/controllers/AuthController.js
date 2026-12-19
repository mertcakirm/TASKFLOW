const UserRepository = require('../repositories/UserRepository');
const AuthService = require('../services/AuthService');
const SessionService = require('../services/SessionService');
const TwoFactorService = require('../services/TwoFactorService');

const sessionService = new SessionService();
const twoFactorService = new TwoFactorService();
const authService = new AuthService(new UserRepository(), sessionService, twoFactorService);

const MAIL_SENT = 'Adres uygunsa kısa süre içinde bir e-posta alacaksınız.';

module.exports = {
  register: async (req) => ({ data: await authService.register(req.valid.body) }),
  login: async (req) => ({ data: await authService.login(req.valid.body) }),
  refresh: async (req) => ({ data: await sessionService.refresh(req.valid.body.refreshToken) }),
  logout: (req) => sessionService.revoke(req.valid.body.refreshToken),
  changePassword: async (req) => ({ data: await authService.changePassword(req.user.id, req.valid.body) }),
  setupTwoFactor: async (req) => ({ data: await twoFactorService.setup(req.user.id, req.valid.body.password) }),
  // Sadece şifreyle açılmış diğer oturumlar kapanır
  enableTwoFactor: async (req) => {
    const { user, recoveryCodes } = await twoFactorService.enable(req.user.id, req.valid.body.code);
    await sessionService.revokeAll(user.id);
    return { data: { recoveryCodes, ...(await sessionService.create(user)) } };
  },
  disableTwoFactor: (req) => twoFactorService.disable(req.user.id, req.valid.body),
  forgotPassword: async (req) => {
    await authService.forgotPassword(req.valid.body);
    return { message: MAIL_SENT };
  },
  resetPassword: (req) => authService.resetPassword(req.valid.body),
};
