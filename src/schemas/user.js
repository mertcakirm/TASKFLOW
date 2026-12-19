const { z } = require('./common');
const { ROLES } = require('../constants/enums');

module.exports = { update: z.object({ role: z.enum(ROLES) }) };
