const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const { trustProxy } = require('./config/env');
const corsOptions = require('./config/cors');
const requestLogger = require('./middlewares/requestLogger');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { sequelize } = require('./context/context');
const routes = [
  require('./routes/AuthRoute'),
  require('./routes/InvitationRoute'),
  require('./routes/UserRoute'),
  require('./routes/ProjectRoute'),
  require('./routes/TaskRoute'),
  require('./routes/SummaryRoute'),
  require('./routes/AuditLogRoute'),
];
const buildOpenApi = require('./docs/openapi');

const app = express();

if (trustProxy > 0) app.set('trust proxy', trustProxy);

app.use(requestLogger);
app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json());

app.get('/health', async (_req, res) => {
  await sequelize.authenticate();
  res.json({ success: true });
});

for (const { prefix, router } of routes) app.use(prefix, router);

const openApi = buildOpenApi();
app.get('/openapi.json', (_req, res) => res.json(openApi));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApi));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
