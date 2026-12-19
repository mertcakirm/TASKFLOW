const crypto = require('crypto');

module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'TaskComment',
    {
      id: {
        type: DataTypes.STRING(10),
        defaultValue: () => crypto.randomBytes(5).toString('hex'),
        primaryKey: true,
      },
      taskId: { type: DataTypes.STRING(10), allowNull: false },
      userId: { type: DataTypes.STRING(10) },
      body: { type: DataTypes.TEXT, allowNull: false },
    },
    { updatedAt: false },
  );
