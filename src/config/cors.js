const { corsOrigins } = require('./env');

const corsOptions = {
  origin: corsOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
  credentials: true,
  optionsSuccessStatus: 200,
};

module.exports = corsOptions;
