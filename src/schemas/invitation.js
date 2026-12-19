const { z, listQuery } = require('./common');
const { ROLES } = require('../constants/enums');

module.exports = {
  list: listQuery(['createdAt', 'email']),
  create: z.object({ email: z.email().max(255), role: z.enum(ROLES).default(ROLES.USER) }),
};
