const httpError = require('../utils/httpError');

// Doğrulanmış değerleri req.valid'e yazar; şemada olmayan alanlar (id, ownerId...) atılır
const validate = (schemas) => (req, _res, next) => {
  const details = [];
  req.valid = {};

  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {});
    if (result.success) req.valid[part] = result.data;
    else details.push(...result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })));
  }

  next(details.length > 0 ? httpError(400, 'VALIDATION_ERROR', 'Geçersiz istek.', details) : undefined);
};

module.exports = validate;
