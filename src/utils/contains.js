const { Op } = require('sequelize');

// % ve _ joker sayılmasın, yazıldığı gibi aransın
const contains = (text) => ({ [Op.like]: `%${text.replace(/[\\%_]/g, '\\$&')}%` });

module.exports = contains;
