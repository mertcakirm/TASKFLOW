const { ROLES } = require('../constants/enums');

module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'Invitation',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      email: { type: DataTypes.STRING, allowNull: false },
      role: { type: DataTypes.ENUM(...Object.values(ROLES)), allowNull: false },
      tokenHash: { type: DataTypes.STRING(64), allowNull: false },
      invitedBy: { type: DataTypes.STRING(10) },
      acceptedAt: { type: DataTypes.DATE },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
    },
    { updatedAt: false },
  );
