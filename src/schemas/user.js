const { z, listQuery, search } = require('./common');
const { ROLES } = require('../constants/enums');

const role = z.enum(ROLES);

module.exports = {
  list: listQuery(['createdAt', 'name', 'email'], { role: role.optional(), search }),
  update: z.object({ role }),
};
