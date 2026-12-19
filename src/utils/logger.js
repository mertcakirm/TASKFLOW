const pino = require('pino');
const errorSerializer = require('./errorSerializer');
const { logLevel } = require('../config/env');

module.exports = pino({
  level: logLevel,
  serializers: { err: errorSerializer },
});
