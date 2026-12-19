const express = require('express');
const cors = require('cors');
const app = express();
const { trustProxy } = require('./config/env');
const corsOptions = require('./config/cors');
const requestLogger = require('./middlewares/logger');
const errorHandler = require('./middlewares/errorHandler');

if (trustProxy > 0) app.set('trust proxy', trustProxy);

app.use(cors(corsOptions));
app.use(requestLogger);
app.use(express.json());

app.use('/api/auth', require('./routes/AuthRoute'));
app.use('/api/users', require('./routes/UserRoute'));
app.use('/api/projects', require('./routes/ProjectRoute'));
app.use('/api/tasks', require('./routes/TaskRoute'));

app.use(errorHandler);

module.exports = app;
