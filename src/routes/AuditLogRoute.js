const { ROLES } = require('../constants/enums');
const { listAuditLogs } = require('../services/AuditService');
const schemas = require('../schemas/auditLog');
const { createRouter } = require('./createRouter');

const routes = createRouter('/api/v1/audit-logs', 'AuditLogs');

routes.add('get', '/', {
  summary: 'Yönetim kayıtları',
  roles: [ROLES.MANAGER],
  query: schemas.list,
  handler: (req) => listAuditLogs(req.valid.query),
});

module.exports = routes;
