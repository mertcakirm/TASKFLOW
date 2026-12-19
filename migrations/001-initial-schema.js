const { DataTypes } = require('sequelize');

const id = { type: DataTypes.STRING(10), primaryKey: true, allowNull: false };
const timestamps = {
  createdAt: { type: DataTypes.DATE, allowNull: false },
  updatedAt: { type: DataTypes.DATE, allowNull: false },
};

// createTable, MySQL'de CREATE TABLE IF NOT EXISTS üretir: eski veritabanında mevcut tablolara dokunmaz.
const up = async ({ context: queryInterface }) => {
  await queryInterface.createTable('Users', {
    id,
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.ENUM('manager', 'user'), defaultValue: 'user' },
    ...timestamps,
  });

  await queryInterface.createTable('Projects', {
    id,
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT },
    status: { type: DataTypes.ENUM('active', 'completed', 'archived', 'pending'), defaultValue: 'active' },
    ownerId: {
      type: DataTypes.STRING(10),
      allowNull: false,
      references: { model: 'Users', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    ...timestamps,
  });

  await queryInterface.createTable('Tasks', {
    id,
    title: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT },
    status: {
      type: DataTypes.ENUM('pending', 'in-progress', 'completed', 'cancelled'),
      allowNull: false,
      defaultValue: 'pending',
    },
    priority: {
      type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
      allowNull: false,
      defaultValue: 'medium',
    },
    projectId: {
      type: DataTypes.STRING(10),
      allowNull: false,
      references: { model: 'Projects', key: 'id' },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    assigneeId: {
      type: DataTypes.STRING(10),
      references: { model: 'Users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    ...timestamps,
  });
};

const down = async () => {
  throw new Error('İlk şema geri alınamaz: tüm veriler silinirdi.');
};

module.exports = { up, down };
