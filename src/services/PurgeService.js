const { Op } = require('sequelize');
const { sequelize, Invitation, Project, RefreshToken, Task } = require('../context/context');
const { deletedRetentionDays } = require('../config/env');
const logger = require('../utils/logger');
const { record } = require('./AuditService');

const DAY = 24 * 60 * 60 * 1000;

// Süresi geçen silinmiş kayıtları KALICI siler; projenin görev, yorum ve geçmişi de onunla gider
const purge = async () => {
  const now = new Date();
  await RefreshToken.destroy({ where: { expiresAt: { [Op.lt]: now } } });
  await Invitation.destroy({ where: { acceptedAt: null, expiresAt: { [Op.lt]: now } } });
  if (deletedRetentionDays === 0) return;

  const expired = { deletedAt: { [Op.lt]: new Date(now - deletedRetentionDays * DAY) } };
  await sequelize.transaction(async (transaction) => {
    const rows = await Project.findAll({
      attributes: ['id'],
      where: expired,
      paranoid: false,
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    const projectId = rows.map(({ id }) => id);
    const options = { force: true, transaction };
    // Projeyle birlikte giden görevler de sayılsın diye önce görevler silinir
    const tasks = await Task.destroy({ where: { [Op.or]: [expired, { projectId }] }, ...options });
    const projects = await Project.destroy({ where: { id: projectId }, ...options });
    if (tasks + projects > 0) await record({ action: 'purge.completed', details: { tasks, projects } }, transaction);
  });
};

const schedulePurge = () => {
  const run = () => purge().catch((error) => logger.error(error, 'Temizlik başarısız'));
  run();
  setInterval(run, DAY).unref();
};

module.exports = { purge, schedulePurge };
