const pino = require('pino');
const errorSerializer = require('./errorSerializer');
const { captureError } = require('./monitoring');
const { logLevel } = require('../config/env');

const ERROR_LEVEL = 50;

module.exports = pino({
  level: logLevel,
  serializers: { err: errorSerializer },
  hooks: {
    // logger.error(hata) ile yazılan her hata izleme servisine de gider
    logMethod(args, method, level) {
      if (level >= ERROR_LEVEL && args[0] instanceof Error) captureError(args[0], this.bindings().req?.id);
      method.apply(this, args);
    },
  },
});
