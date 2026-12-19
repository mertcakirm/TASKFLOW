const env = require('../config/env');
const { ROLES } = require('../constants/enums');
const httpError = require('./httpError');

const assertRole = (user, roles) => {
  if (!roles.includes(user.role)) throw httpError(403, 'FORBIDDEN', 'Erişim yetkiniz bulunmamaktadır.');
  if (env.requireManager2fa && user.role === ROLES.MANAGER && !user.twoFactor) {
    throw httpError(403, 'TWO_FACTOR_SETUP_REQUIRED', 'Yönetici işlemleri için önce iki adımlı girişi açın.');
  }
};

module.exports = assertRole;
