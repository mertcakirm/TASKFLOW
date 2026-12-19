const { ROLES } = require('../constants/enums');
const { listAuditLogs } = require('../services/AuditService');
const schemas = require('../schemas/auditLog');
const { page, auditLog } = require('../schemas/responses');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/audit-logs', 'AuditLogs');

routes.add('get', '/', {
  summary: 'Yönetim kayıtları',
  roles: [ROLES.MANAGER],
  query: schemas.list,
  response: page(auditLog),
  handler: (req) => listAuditLogs(req.valid.query),
});

module.exports = routes;
