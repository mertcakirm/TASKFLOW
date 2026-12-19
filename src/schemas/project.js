const { z, listQuery, id, title, longText, search } = require('./common');
const { PROJECT_STATUSES } = require('../constants/enums');

const status = z.enum(PROJECT_STATUSES);
const create = z.object({ name: title, description: longText.nullish(), status: status.optional() });

module.exports = {
  list: listQuery(['createdAt', 'updatedAt', 'name', 'status'], {
    status: status.optional(),
    ownerId: id.optional(),
    search,
  }),
  create,
  update: create.partial(),
};
