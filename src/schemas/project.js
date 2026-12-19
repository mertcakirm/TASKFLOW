const { z, listQuery, id, title, longText, search, deleted, version } = require('./common');
const { PROJECT_STATUSES } = require('../constants/enums');

const status = z.enum(PROJECT_STATUSES);
const create = z.object({ name: title, description: longText.nullish(), status: status.optional() });

module.exports = {
  list: listQuery(['createdAt', 'updatedAt', 'name', 'status'], {
    status: status.optional(),
    ownerId: id.optional(),
    search,
    deleted,
  }),
  create,
  update: create.partial().extend({ version }),
  member: z.object({ userId: id }),
  transfer: z.object({ ownerId: id }),
};
