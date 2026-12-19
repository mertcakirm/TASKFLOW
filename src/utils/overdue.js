const { Op } = require('sequelize');
const { timeZone } = require('../config/env');
const { TASK_STATUSES } = require('../constants/enums');

// en-CA: YYYY-AA-GG
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

// Bitiş tarihi bugün olan görev henüz gecikmemiştir
const overdue = () => ({
  dueDate: { [Op.lt]: today() },
  status: { [Op.notIn]: [TASK_STATUSES.COMPLETED, TASK_STATUSES.CANCELLED] },
});

module.exports = { today, overdue };
