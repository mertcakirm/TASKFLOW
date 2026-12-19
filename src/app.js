const express = require('express');
const cors = require('cors');
const app = express();
const corsOptions = require('./config/cors');
const requestLogger = require('./middlewares/logger');
const errorHandler = require('./middlewares/errorHandler');

app.use(cors(corsOptions)); 
app.use(requestLogger);         
app.use(express.json());  

app.use("/api/auth", require("./routes/AuthRoute"));
app.use("/api/users", require("./routes/UserRoute"));
app.use("/api/projects", require("./routes/ProjectRoute"));
app.use("/api/tasks", require("./routes/TaskRoute"));

app.use(errorHandler);

module.exports = app;