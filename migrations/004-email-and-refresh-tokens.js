const { DataTypes } = require('sequelize');

const up = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('Users', 'emailVerifiedAt', { type: DataTypes.DATE });
  // Mevcut kullanıcılar doğrulama yüzünden dışarıda kalmasın
  await queryInterface.sequelize.query('UPDATE `Users` SET `emailVerifiedAt` = `createdAt`');

  await queryInterface.createTable('RefreshTokens', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: {
      type: DataTypes.STRING(10),
      allowNull: false,
      references: { model: 'Users', key: 'id' },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    familyId: { type: DataTypes.STRING(36), allowNull: false },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    usedAt: { type: DataTypes.DATE },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('RefreshTokens', ['familyId']);
};

const down = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('RefreshTokens');
  await queryInterface.removeColumn('Users', 'emailVerifiedAt');
};

module.exports = { up, down };
