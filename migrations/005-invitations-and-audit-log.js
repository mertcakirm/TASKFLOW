const { DataTypes } = require('sequelize');

const date = { type: DataTypes.DATE, allowNull: false };

const up = async ({ context: queryInterface }) => {
  await queryInterface.createTable('Invitations', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    email: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.ENUM('manager', 'user'), allowNull: false },
    tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    invitedBy: {
      type: DataTypes.STRING(10),
      references: { model: 'Users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    acceptedAt: { type: DataTypes.DATE },
    expiresAt: date,
    createdAt: date,
  });
  await queryInterface.addIndex('Invitations', ['email']);

  // Bilerek foreign key yok: kullanıcı silinse de kayıt ve kimin yaptığı kalır
  await queryInterface.createTable('AuditLogs', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    actorId: { type: DataTypes.STRING(10) },
    actorEmail: { type: DataTypes.STRING },
    action: { type: DataTypes.STRING(50), allowNull: false },
    targetId: { type: DataTypes.STRING(20) },
    details: { type: DataTypes.JSON },
    createdAt: date,
  });
  await queryInterface.addIndex('AuditLogs', ['targetId']);

  // Adresin sahibi olduğunu artık davet bağlantısı kanıtlıyor
  await queryInterface.removeColumn('Users', 'emailVerifiedAt');
};

const down = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('Users', 'emailVerifiedAt', { type: DataTypes.DATE });
  await queryInterface.sequelize.query('UPDATE `Users` SET `emailVerifiedAt` = `createdAt`');
  await queryInterface.dropTable('AuditLogs');
  await queryInterface.dropTable('Invitations');
};

module.exports = { up, down };
