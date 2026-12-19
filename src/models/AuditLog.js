module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'AuditLog',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      actorId: { type: DataTypes.STRING(10) },
      actorEmail: { type: DataTypes.STRING },
      action: { type: DataTypes.STRING(50), allowNull: false },
      targetId: { type: DataTypes.STRING(20) },
      details: { type: DataTypes.JSON },
    },
    { updatedAt: false },
  );
