const { verifyToken, passwordStamp } = require('../utils/jwt');
const { User } = require('../context/context');
const env = require('../config/env');
const { ROLES } = require('../constants/enums');
const httpError = require('../utils/httpError');

// 1. Token doğrulama ve kullanıcıyı (id, role) req.user'a atama
const authenticateToken = async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme.toLowerCase() !== 'bearer' || !token) {
    throw httpError(401, 'TOKEN_MISSING', 'Erişim reddedildi: Token bulunamadı.');
  }

  let decoded;
  try {
    decoded = verifyToken(token, 'access');
  } catch {
    throw httpError(401, 'TOKEN_INVALID', 'Geçersiz veya süresi dolmuş token.');
  }

  // Rol token'dan değil veritabanından okunur: silinen veya rolü değişen kullanıcı hemen etkilenir
  const user = await User.findByPk(decoded.id);
  if (!user || decoded.pwd !== passwordStamp(user.password)) {
    throw httpError(401, 'TOKEN_INVALID', 'Oturum geçersiz. Lütfen tekrar giriş yapın.');
  }

  req.user = { id: user.id, role: user.role, twoFactor: Boolean(user.totpEnabledAt) };
  next();
};

// 2. Rol kontrolü middleware
const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw httpError(403, 'FORBIDDEN', 'Erişim yetkiniz bulunmamaktadır.');
    if (env.requireManager2fa && req.user.role === ROLES.MANAGER && !req.user.twoFactor) {
      throw httpError(403, 'TWO_FACTOR_SETUP_REQUIRED', 'Yönetici işlemleri için önce iki adımlı girişi açın.');
    }
    next();
  };

module.exports = { authenticateToken, requireRole };
