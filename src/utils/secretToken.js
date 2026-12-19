const crypto = require('crypto');

// Veritabanında sadece hash saklanır: veritabanı sızsa da token'lar kullanılamaz
const hashSecret = (secret) => crypto.createHash('sha256').update(secret).digest('hex');
const createSecret = () => crypto.randomBytes(32).toString('base64url');

module.exports = { createSecret, hashSecret };
