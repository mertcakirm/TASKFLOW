const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();

  if (!secret) {
    throw new Error('JWT_SECRET ortam değişkeni tanımlı değil. Proje kökündeki .env dosyasına ekleyin.');
  }

  return secret;
};

const signToken = (payload) => {
  return jwt.sign(payload, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
};

const verifyToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

// Token'a eklenir; şifre değişince hash de değiştiği için eski token'lar geçersiz kalır.
const passwordStamp = (passwordHash) => {
  return crypto.createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);
};

module.exports = { 
  getJwtSecret,
  signToken, 
  verifyToken, 
  passwordStamp,
};
