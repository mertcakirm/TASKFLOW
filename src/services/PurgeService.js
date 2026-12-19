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

  const options = { where: { deletedAt: { [Op.lt]: new Date(now - deletedRetentionDays * DAY) } }, force: true };
  await sequelize.transaction(async (transaction) => {
    const tasks = await Task.destroy({ ...options, transaction });
    const projects = await Project.destroy({ ...options, transaction });
    if (tasks + projects > 0) await record({ action: 'purge.completed', details: { tasks, projects } }, transaction);
  });
};

const schedulePurge = () => {
  const run = () => purge().catch((error) => logger.error(error, 'Temizlik başarısız'));
  run();
  setInterval(run, DAY).unref();
};

module.exports = { purge, schedulePurge };
