module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'RecoveryCode',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      userId: { type: DataTypes.STRING(10), allowNull: false },
      codeHash: { type: DataTypes.STRING(64), allowNull: false },
    },
    { updatedAt: false },
  );
