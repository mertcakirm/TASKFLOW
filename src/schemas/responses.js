const { z } = require('./common');
const { PROJECT_STATUSES, TASK_STATUSES, TASK_PRIORITIES, ROLES } = require('../constants/enums');

// Dönen veri. Testler her yanıtı bunlarla karşılaştırır: fazla veya eksik alan testi düşürür.
const id = z.string();
const date = z.iso.datetime();
const count = z
  .int()
  .min(0)
  .meta({ examples: [1] });
const role = z.enum(ROLES);

const person = z.strictObject({ id, name: z.string(), email: z.string() });
const author = z.strictObject({ id, name: z.string() }).nullable();

const user = z.strictObject({ ...person.shape, role, totpEnabledAt: date.nullable(), createdAt: date });
const session = z.strictObject({
  accessToken: z.string(),
  refreshToken: z.string(),
  user: z.strictObject({ ...person.shape, role }),
});

const project = z.strictObject({
  id,
  name: z.string(),
  description: z.string().nullable(),
  status: z.enum(PROJECT_STATUSES),
  ownerId: id,
  version: count,
  createdAt: date,
  updatedAt: date,
  deletedAt: date.nullable(),
});
const member = z.strictObject({ projectId: id, userId: id, createdAt: date });

const task = z.strictObject({
  id,
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES),
  tags: z.array(z.string()),
  dueDate: z.iso.date().nullable(),
  projectId: id,
  assigneeId: id.nullable(),
  version: count,
  createdAt: date,
  updatedAt: date,
  deletedAt: date.nullable(),
  Project: z.strictObject({ id, name: z.string(), ownerId: id }),
  Assignee: person.nullable(),
});
const comment = z.strictObject({ id, taskId: id, userId: id.nullable(), body: z.string(), createdAt: date });

const invitation = z.strictObject({ id: count, email: z.string(), role, expiresAt: date });

const success = z.literal(true);
const pagination = z.strictObject({ page: count, limit: count, totalItems: count, totalPages: count });

module.exports = {
  // Yanıt gövdeleri
  data: (schema) => z.strictObject({ success, data: schema }),
  page: (schema) => z.strictObject({ success, data: z.array(schema), pagination }),
  message: z.strictObject({ success, message: z.string() }),

  user,
  session,
  login: z.union([session, z.strictObject({ twoFactorRequired: z.literal(true) })]),
  twoFactorSetup: z.strictObject({ secret: z.string(), otpauthUrl: z.string() }),
  twoFactorEnabled: session.extend({ recoveryCodes: z.array(z.string()) }),
  project,
  projectDetail: project.extend({ Owner: person }),
  member,
  memberDetail: member.extend({ User: person }),
  task,
  comment,
  commentDetail: comment.extend({ User: author }),
  history: z.strictObject({
    id: count,
    taskId: id,
    userId: id.nullable(),
    action: z.string(),
    changes: z.record(z.string(), z.strictObject({ from: z.unknown(), to: z.unknown() })).nullable(),
    createdAt: date,
    User: author,
  }),
  attachment: z.strictObject({
    id,
    taskId: id,
    userId: id.nullable(),
    name: z.string(),
    size: count,
    createdAt: date,
    User: author,
  }),
  invitation: invitation.extend({ invitedBy: id.nullable(), createdAt: date }),
  // token sadece e-posta kapalıyken döner
  createdInvitation: invitation.extend({ token: z.string().optional() }),
  auditLog: z.strictObject({
    id: count,
    actorId: id.nullable(),
    actorEmail: z.string().nullable(),
    action: z.string(),
    targetId: z.string().nullable(),
    details: z.record(z.string(), z.unknown()).nullable(),
    createdAt: date,
  }),
  summary: z.strictObject({ total: count, overdue: count, byStatus: z.record(z.enum(TASK_STATUSES), count) }),
  projectProgress: z.strictObject({
    id,
    name: z.string(),
    status: z.enum(PROJECT_STATUSES),
    total: count,
    completed: count,
    overdue: count,
    progress: z.int().min(0).max(100),
  }),
};
