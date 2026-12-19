module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'TaskHistory',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      taskId: { type: DataTypes.STRING(10), allowNull: false },
      userId: { type: DataTypes.STRING(10) },
      action: { type: DataTypes.STRING(20), allowNull: false },
      changes: { type: DataTypes.JSON },
    },
    { tableName: 'TaskHistories', updatedAt: false },
  );
