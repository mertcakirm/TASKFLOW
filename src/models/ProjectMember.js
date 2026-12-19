module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'ProjectMember',
    {
      projectId: { type: DataTypes.STRING(10), primaryKey: true },
      userId: { type: DataTypes.STRING(10), primaryKey: true },
    },
    { updatedAt: false },
  );
