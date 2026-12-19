const express = require('express');
const { authenticateToken, requireRole } = require('../middlewares/Authentication');
const validate = require('../middlewares/validate');

// Tanımlanan her uç; OpenAPI dokümanı buradan üretilir
const operations = [];

// handler { data, pagination?, message? } döner, yanıt biçimi burada tek yerde kurulur
const createRouter = (prefix, tag) => {
  const router = express.Router();

  const add = (method, path, { summary, handler, status = 200, auth = true, roles, limiter, query, body }) => {
    operations.push({ method, path: prefix + path, tag, summary, status, auth, roles, query, body });

    const schemas = { ...(query && { query }), ...(body && { body }) };
    router[method](
      path,
      ...[limiter, auth && authenticateToken, roles && requireRole(...roles)].filter(Boolean),
      validate(schemas),
      async (req, res) => {
        const result = await handler(req);
        if (status === 204) return res.status(204).end();
        return res.status(status).json({ success: true, ...result });
      },
    );
  };

  return { prefix, router, add };
};

module.exports = { createRouter, operations };
