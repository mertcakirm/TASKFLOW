const {
  ConnectionError,
  UniqueConstraintError,
  ValidationError,
  ForeignKeyConstraintError,
  OptimisticLockError,
} = require('sequelize');
const httpError = require('../utils/httpError');
const logger = require('../utils/logger');

const INVALID_DATA_CODES = ['ER_DATA_TOO_LONG', 'WARN_DATA_TRUNCATED'];

const toClientError = (err) => {
  if (err instanceof ConnectionError) return httpError(503, 'DATABASE_UNAVAILABLE', 'Veritabanına ulaşılamıyor.');
  if (err instanceof OptimisticLockError) {
    return httpError(409, 'VERSION_CONFLICT', 'Kayıt siz düzenlerken değişti. Yenileyip tekrar deneyin.');
  }
  if (err instanceof UniqueConstraintError) return httpError(409, 'CONFLICT', 'Bu kayıt zaten mevcut.');
  if (err instanceof ValidationError) {
    return httpError(400, 'VALIDATION_ERROR', err.errors.map((e) => e.message).join(', '));
  }
  if (err instanceof ForeignKeyConstraintError) {
    return httpError(400, 'RELATED_NOT_FOUND', 'İlişkili kayıt bulunamadı.');
  }
  if (INVALID_DATA_CODES.includes(err.original?.code)) {
    return httpError(400, 'VALIDATION_ERROR', 'Geçersiz veya çok uzun alan değeri.');
  }
  // Express, çözülemeyen adresi (ör. /tasks/%E0) bu hatayla bildirir
  if (err instanceof URIError) return httpError(400, 'BAD_REQUEST', 'Geçersiz adres.');
  if (err.type === 'entity.too.large') return httpError(413, 'PAYLOAD_TOO_LARGE', 'Gönderilen veri çok büyük.');
  if ((err.statusCode >= 400 && err.statusCode < 500) || err.statusCode === 503) {
    return httpError(err.statusCode, err.code ?? 'BAD_REQUEST', err.message, err.details);
  }
  return httpError(500, 'INTERNAL_ERROR', 'Sunucu hatası.');
};

const notFound = (req) => {
  throw httpError(404, 'ROUTE_NOT_FOUND', `${req.method} ${req.path} bulunamadı.`);
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  const { statusCode, code, message, details } = toClientError(err);
  // statusCode taşıyan 503'ler bilinçli yanıtlardır (ör. e-posta kapalı), arıza değildir
  if (statusCode >= 500 && !err.statusCode) (req.log ?? logger).error(err);

  return res.status(statusCode).json({ success: false, code, message, details });
};

module.exports = { notFound, errorHandler };
