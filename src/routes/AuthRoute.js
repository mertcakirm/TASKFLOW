const authController = require('../controllers/AuthController');
const { authenticateToken } = require('../middlewares/Authentication');
const { validateRequiredFields } = require('../middlewares/validator');
const { registerLimiter, passwordLimiter } = require('../middlewares/rateLimiter');
const router = require('express').Router();

router.post(
  '/register',
  registerLimiter,
  validateRequiredFields(['email', 'password', 'name']),
  authController.register,
);
router.post('/login', passwordLimiter, validateRequiredFields(['email', 'password']), authController.login);
router.put(
  '/change-password',
  passwordLimiter,
  validateRequiredFields(['oldPassword', 'newPassword']),
  authenticateToken,
  authController.changePassword,
);

module.exports = router;
