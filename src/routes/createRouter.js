const express = require('express');
const { authenticateToken, requireRole } = require('../middlewares/Authentication');
const validate = require('../middlewares/validate');

// Tanımlanan her uç; OpenAPI dokümanı buradan üretilir
const operations = [];

const readFile = express.raw({ type: 'application/octet-stream', limit: '10mb' });

// response yanıt gövdesinin şemasıdır. upload: gövde dosyadır. download: handler { name, content } döner.
// handler { data, pagination?, message? } döner, yanıt biçimi burada tek yerde kurulur
const createRouter = (prefix, tag) => {
  const router = express.Router();

  const add = (method, path, options) => {
    const { handler, status = 200, auth = true, roles, limiter, query, body, upload, download } = options;
    operations.push({ ...options, method, path: prefix + path, tag, status, auth });

    const schemas = { ...(query && { query }), ...(body && { body }) };
    router[method](
      path,
      ...[limiter, auth && authenticateToken, roles && requireRole(...roles), upload && readFile].filter(Boolean),
      validate(schemas),
      async (req, res) => {
        const result = await handler(req);
        if (status === 204) return res.status(204).end();
        if (download) {
          // Tür her zaman octet-stream: yüklenen bir HTML dosyası tarayıcıda çalışmaz, indirilir
          return res.attachment(result.name).type('application/octet-stream').send(result.content);
        }
        return res.status(status).json({ success: true, ...result });
      },
    );
  };

  return { prefix, router, add };
};

module.exports = { createRouter, operations };
