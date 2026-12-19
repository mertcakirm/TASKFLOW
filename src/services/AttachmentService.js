const { sequelize, TaskAttachment, User } = require('../context/context');
const { ROLES } = require('../constants/enums');
const assertRole = require('../utils/assertRole');
const httpError = require('../utils/httpError');

const MAX_PER_TASK = 20;
// content listelerde okunmaz
const PUBLIC = {
  attributes: ['id', 'taskId', 'userId', 'name', 'size', 'createdAt'],
  include: [{ model: User, as: 'User', attributes: ['id', 'name'] }],
};

class AttachmentService {
  constructor(taskService) {
    this.taskService = taskService;
  }

  async list(taskId, userId) {
    const task = await this.taskService.getTask(taskId, userId);
    return await TaskAttachment.findAll({ where: { taskId: task.id }, order: [['createdAt', 'ASC']], ...PUBLIC });
  }

  async add(taskId, name, content, userId) {
    const task = await this.taskService.getTask(taskId, userId);
    if (!Buffer.isBuffer(content) || content.length === 0) {
      throw httpError(400, 'FILE_REQUIRED', 'Dosyayı application/octet-stream türünde istek gövdesi olarak gönderin.');
    }

    return await sequelize.transaction(async (transaction) => {
      // Görev kilitlenir: eşzamanlı yüklemeler sınırı aşamaz
      await task.reload({ lock: { level: transaction.LOCK.UPDATE, of: task.constructor }, transaction });
      if ((await TaskAttachment.count({ where: { taskId: task.id }, transaction })) >= MAX_PER_TASK) {
        throw httpError(409, 'TOO_MANY_FILES', `Bir göreve en fazla ${MAX_PER_TASK} dosya eklenebilir.`);
      }
      const values = { taskId: task.id, userId, name, size: content.length, content };
      const { id } = await TaskAttachment.create(values, { transaction });
      const changes = { attachment: { from: null, to: name } };
      await this.taskService.record(task, userId, 'attachment_added', changes, transaction);
      return await TaskAttachment.findByPk(id, { ...PUBLIC, transaction });
    });
  }

  async find(task, id, options) {
    const attachment = await TaskAttachment.findOne({ where: { id, taskId: task.id }, ...options });
    if (!attachment) throw httpError(404, 'ATTACHMENT_NOT_FOUND', 'Dosya bulunamadı.');
    return attachment;
  }

  async download(taskId, id, userId) {
    return await this.find(await this.taskService.getTask(taskId, userId), id);
  }

  // Yükleyen kişi veya proje sahibi silebilir
  async remove(taskId, id, user) {
    const task = await this.taskService.getTask(taskId, user.id);
    const attachment = await this.find(task, id, PUBLIC);
    if (attachment.userId !== user.id) {
      if (task.Project.ownerId !== user.id) {
        throw httpError(403, 'FORBIDDEN', 'Sadece kendi yüklediğiniz dosyayı silebilirsiniz.');
      }
      assertRole(user, [ROLES.MANAGER]);
    }
    await sequelize.transaction(async (transaction) => {
      await attachment.destroy({ transaction });
      const changes = { attachment: { from: attachment.name, to: null } };
      await this.taskService.record(task, user.id, 'attachment_removed', changes, transaction);
    });
  }
}

module.exports = AttachmentService;
