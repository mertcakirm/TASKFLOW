const crypto = require('crypto');
const { jwt } = require('../config/env');

// Anahtar JWT_SECRET'tan türetilir: tek başına sızan bir veritabanı yedeği TOTP sırlarını açığa çıkarmaz
const key = Buffer.from(crypto.hkdfSync('sha256', jwt.secret, '', 'taskflow-totp', 32));

const encrypt = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
};

const decrypt = (value) => {
  const data = Buffer.from(value, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
};

module.exports = { encrypt, decrypt };
