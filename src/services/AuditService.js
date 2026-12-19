const { sequelize, AuditLog, User } = require('../context/context');
const { toFindOptions, toPage } = require('../utils/pagination');

const record = async ({ actorId, action, targetId, details }, transaction) => {
  const actor = actorId && (await User.findByPk(actorId, { attributes: ['email'], transaction }));
  await AuditLog.create({ actorId, actorEmail: actor?.email, action, targetId, details }, { transaction });
};

// İşlem ve kaydı birlikte yazılır: biri başarısız olursa ikisi de geri alınır
const audited = (entry, work) =>
  sequelize.transaction(async (transaction) => {
    const result = await work(transaction);
    await record(entry, transaction);
    return result;
  });

const listAuditLogs = async (query) => {
  const where = {};
  for (const field of ['action', 'actorId', 'targetId']) {
    if (query[field]) where[field] = query[field];
  }
  return toPage(await AuditLog.findAndCountAll({ where, ...toFindOptions(query) }), query);
};

module.exports = { record, audited, listAuditLogs };
