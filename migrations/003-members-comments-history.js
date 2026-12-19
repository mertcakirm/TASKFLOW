const { DataTypes } = require('sequelize');

const reference = (model, onDelete, options = {}) => ({
  type: DataTypes.STRING(10),
  references: { model, key: 'id' },
  onDelete,
  onUpdate: 'CASCADE',
  ...options,
});
const date = { type: DataTypes.DATE, allowNull: false };

const up = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('Projects', 'deletedAt', { type: DataTypes.DATE });
  await queryInterface.addColumn('Tasks', 'deletedAt', { type: DataTypes.DATE });
  await queryInterface.addColumn('Tasks', 'dueDate', { type: DataTypes.DATEONLY });

  await queryInterface.createTable('ProjectMembers', {
    projectId: reference('Projects', 'CASCADE', { primaryKey: true }),
    userId: reference('Users', 'CASCADE', { primaryKey: true }),
    createdAt: date,
  });

  await queryInterface.createTable('TaskComments', {
    id: { type: DataTypes.STRING(10), primaryKey: true },
    taskId: reference('Tasks', 'CASCADE', { allowNull: false }),
    userId: reference('Users', 'SET NULL'),
    body: { type: DataTypes.TEXT, allowNull: false },
    createdAt: date,
  });

  await queryInterface.createTable('TaskHistories', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    taskId: reference('Tasks', 'CASCADE', { allowNull: false }),
    userId: reference('Users', 'SET NULL'),
    action: { type: DataTypes.STRING(20), allowNull: false },
    changes: { type: DataTypes.JSON },
    createdAt: date,
  });
};

const down = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('TaskHistories');
  await queryInterface.dropTable('TaskComments');
  await queryInterface.dropTable('ProjectMembers');
  await queryInterface.removeColumn('Tasks', 'dueDate');
  await queryInterface.removeColumn('Tasks', 'deletedAt');
  await queryInterface.removeColumn('Projects', 'deletedAt');
};

module.exports = { up, down };
