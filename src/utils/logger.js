const pino = require('pino');
const errorSerializer = require('./errorSerializer');
const { captureError } = require('./monitoring');
const { logLevel } = require('../config/env');

const ERROR_LEVEL = pino.levels.values.error;
const minimum = pino.levels.values[logLevel] ?? Infinity; // silent

module.exports = pino({
  // fatal ve silent'ta da hatalar aşağıya ulaşır: loga yazılmaz ama izleme servisine gider
  level: minimum > ERROR_LEVEL ? 'error' : logLevel,
  serializers: { err: errorSerializer },
  hooks: {
    // logger.error(hata) ile yazılan her hata izleme servisine de gider
    logMethod(args, method, level) {
      if (level >= ERROR_LEVEL && args[0] instanceof Error) captureError(args[0], this.bindings().req?.id);
      if (level >= minimum) method.apply(this, args);
    },
  },
});
