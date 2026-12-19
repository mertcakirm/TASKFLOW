const { Sequelize, DataTypes } = require('sequelize');
const { db } = require('../config/env');

const sequelize = new Sequelize(db.name, db.user, db.password, {
  host: db.host,
  port: db.port,
  dialect: 'mysql',
  logging: false,
});

const _context = {};

_context.User = require('../models/User')(sequelize, DataTypes);
_context.Project = require('../models/Project')(sequelize, DataTypes);
_context.Task = require('../models/Task')(sequelize, DataTypes);
_context.ProjectMember = require('../models/ProjectMember')(sequelize, DataTypes);
_context.TaskComment = require('../models/TaskComment')(sequelize, DataTypes);
_context.TaskHistory = require('../models/TaskHistory')(sequelize, DataTypes);
_context.TaskAttachment = require('../models/TaskAttachment')(sequelize, DataTypes);
_context.RefreshToken = require('../models/RefreshToken')(sequelize, DataTypes);
_context.Invitation = require('../models/Invitation')(sequelize, DataTypes);
_context.AuditLog = require('../models/AuditLog')(sequelize, DataTypes);
_context.RecoveryCode = require('../models/RecoveryCode')(sequelize, DataTypes);

const { User, Project, Task, ProjectMember, TaskComment, TaskHistory, TaskAttachment } = _context;

// --- İLİŞKİLER ---

// 1. Kullanıcı - Proje Sahibi İlişkisi
User.hasMany(Project, { foreignKey: 'ownerId', onDelete: 'RESTRICT', as: 'OwnedProjects' });
Project.belongsTo(User, { foreignKey: 'ownerId', onDelete: 'RESTRICT', as: 'Owner' });

// 2. Proje - Görev İlişkisi
Project.hasMany(Task, { foreignKey: 'projectId', onDelete: 'CASCADE', as: 'Tasks' });
Task.belongsTo(Project, { foreignKey: 'projectId', as: 'Project' });

// 3. Kullanıcı - Görev Atama İlişkisi
User.hasMany(Task, { foreignKey: 'assigneeId', as: 'AssignedTasks' });
Task.belongsTo(User, { foreignKey: 'assigneeId', as: 'Assignee' });

// 4. Üye, yorum, geçmiş ve dosya kayıtlarının kullanıcısı
for (const model of [ProjectMember, TaskComment, TaskHistory, TaskAttachment]) {
  model.belongsTo(User, { foreignKey: 'userId', as: 'User' });
}

_context.sequelize = sequelize;
_context.Sequelize = Sequelize;

module.exports = _context;
