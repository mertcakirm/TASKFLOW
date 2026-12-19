const { z, listQuery, id } = require('./common');

module.exports = {
  list: listQuery(['createdAt'], {
    action: z.string().max(50).optional(),
    actorId: id.optional(),
    targetId: z.string().max(20).optional(),
  }),
};
