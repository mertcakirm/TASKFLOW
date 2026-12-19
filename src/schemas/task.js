const { z, listQuery, id, title, longText, search, deleted, version } = require('./common');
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
  dueDate: z.iso.date().nullish(),
});

module.exports = {
  list: listQuery(['createdAt', 'updatedAt', 'title', 'status', 'priority', 'dueDate'], {
    status: status.optional(),
    priority: priority.optional(),
    projectId: id.optional(),
    assigneeId: id.optional(),
    search,
    deleted,
  }),
  create,
  update: create.partial().extend({ version }),
  subList: listQuery(['createdAt']),
  comment: z.object({ body: longText.trim().min(1) }),
};
