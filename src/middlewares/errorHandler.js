const { UniqueConstraintError, ValidationError, ForeignKeyConstraintError } = require('sequelize');

const INVALID_DATA_CODES = ['ER_DATA_TOO_LONG', 'WARN_DATA_TRUNCATED'];

const toClientError = (err) => {
  if (err instanceof UniqueConstraintError) return [409, 'Bu kayıt zaten mevcut.'];
  if (err instanceof ValidationError) return [400, err.errors.map((e) => e.message).join(', ')];
  if (err instanceof ForeignKeyConstraintError) return [400, 'İlişkili kayıt bulunamadı.'];
  if (INVALID_DATA_CODES.includes(err.original?.code)) return [400, 'Geçersiz veya çok uzun alan değeri.'];
  if (err.statusCode >= 400 && err.statusCode < 500) return [err.statusCode, err.message];
  return [500, 'Sunucu hatası.'];
};

// Express hata middleware'ini 4 parametresinden tanır, next bu yüzden duruyor
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const [status, message] = toClientError(err);
  if (status === 500) console.error(err);

  return res.status(status).json({ success: false, message });
};

module.exports = errorHandler;
