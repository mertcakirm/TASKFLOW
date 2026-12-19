const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

const signToken = (payload) => {
  return jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn });
};

const verifyToken = (token) => {
  return jwt.verify(token, env.jwt.secret);
};

// Token'a eklenir; şifre değişince hash de değiştiği için eski token'lar geçersiz kalır.
const passwordStamp = (passwordHash) => {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
};

module.exports = {
  signToken,
  verifyToken,
  passwordStamp,
};
