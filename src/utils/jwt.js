const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');

// purpose: e-posta ile giden bir token oturum açmak için kullanılamasın
const signToken = (payload, purpose, expiresIn) => {
  return jwt.sign({ ...payload, purpose }, env.jwt.secret, { expiresIn });
};

const verifyToken = (token, purpose) => {
  const decoded = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] });
  if (decoded.purpose !== purpose) throw new Error('Token bu işlem için geçerli değil.');
  return decoded;
};

// Token'a eklenir; şifre değişince hash de değiştiği için eski token'lar geçersiz kalır.
const passwordStamp = (passwordHash) => {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
};

module.exports = { signToken, verifyToken, passwordStamp };
