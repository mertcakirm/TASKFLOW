const { ConnectionError, UniqueConstraintError, ValidationError, ForeignKeyConstraintError } = require('sequelize');
const httpError = require('../utils/httpError');
const logger = require('../utils/logger');

const INVALID_DATA_CODES = ['ER_DATA_TOO_LONG', 'WARN_DATA_TRUNCATED'];

const toClientError = (err) => {
  if (err instanceof ConnectionError) return httpError(503, 'DATABASE_UNAVAILABLE', 'Veritabanına ulaşılamıyor.');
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
  if (statusCode >= 500) (req.log ?? logger).error(err);

  return res.status(statusCode).json({ success: false, code, message, details });
};

module.exports = { notFound, errorHandler };
