const { z, listQuery, id, title, longText, search, flag, deleted, version } = require('./common');
const { TASK_STATUSES, TASK_PRIORITIES } = require('../constants/enums');

const status = z.enum(TASK_STATUSES);
const priority = z.enum(TASK_PRIORITIES);
const tag = z.string().trim().min(1).max(50);
const create = z.object({
  title,
  projectId: id,
  description: longText.nullish(),
  status: status.optional(),
  priority: priority.optional(),
  assigneeId: id.nullish(),
  dueDate: z.iso.date().nullish(),
  tags: z
    .array(tag)
    .max(20)
    .transform((tags) => [...new Set(tags)])
    .optional(),
});

module.exports = {
  list: listQuery(['createdAt', 'updatedAt', 'title', 'status', 'priority', 'dueDate'], {
    status: status.optional(),
    priority: priority.optional(),
    projectId: id.optional(),
    assigneeId: id.optional(),
    tag: tag.optional(),
    // true: bitiş tarihi geçmiş, tamamlanmamış görevler
    overdue: flag,
    search,
    deleted,
  }),
  create,
  update: create.partial().extend({ version }),
  subList: listQuery(['createdAt']),
  attachment: z.object({
    name: title.regex(/^[^\p{Cc}/\\]+$/u, 'Dosya adında / \\ veya kontrol karakteri olamaz'),
  }),
  comment: z.object({ body: longText.trim().min(1) }),
};
