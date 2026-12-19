const { z, listQuery, id, title, longText, search } = require('./common');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../constants/enums');

const status = z.enum(TASK_STATUSES);
const priority = z.enum(TASK_PRIORITIES);
const create = z.object({
  title,
  projectId: id,
  description: longText.nullish(),
  status: status.optional(),
  priority: priority.optional(),
  assigneeId: id.nullish(),
});

module.exports = {
  list: listQuery(['createdAt', 'updatedAt', 'title', 'status', 'priority'], {
    status: status.optional(),
    priority: priority.optional(),
    projectId: id.optional(),
    assigneeId: id.optional(),
    search,
  }),
  create,
  update: create.partial(),
};
