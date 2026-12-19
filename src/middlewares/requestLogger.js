const crypto = require('crypto');
const pinoHttp = require('pino-http');
const logger = require('../utils/logger');
const errorSerializer = require('../utils/errorSerializer');

module.exports = pinoHttp({
  logger,
  // Yanıttaki X-Request-Id ile bir hatanın tüm log satırları bulunur
  genReqId: (req, res) => {
    const incoming = req.headers['x-request-id'] ?? '';
    const id = /^[\w-]{1,64}$/.test(incoming) ? incoming : crypto.randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  autoLogging: { ignore: (req) => req.url === '/health' },
  customLogLevel: (_req, res) => (res.statusCode >= 500 ? 'error' : 'info'),
  // Başlıklar (Authorization) loglanmaz
  serializers: {
    err: errorSerializer,
    req: ({ id, method, url }) => ({ id, method, url }),
    res: ({ statusCode }) => ({ statusCode }),
  },
});
