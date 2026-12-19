const path = require('path');
const { Umzug, SequelizeStorage } = require('umzug');
const { sequelize } = require('./context');

module.exports = new Umzug({
  migrations: { glob: ['migrations/*.js', { cwd: path.join(__dirname, '../..') }] },
  context: sequelize.getQueryInterface(),
  storage: new SequelizeStorage({ sequelize }),
  logger: undefined,
});
