const { DataTypes } = require('sequelize');

const reference = (model, onDelete, allowNull) => ({
  type: DataTypes.STRING(10),
  allowNull,
  references: { model, key: 'id' },
  onDelete,
  onUpdate: 'CASCADE',
});

const up = async ({ context: queryInterface }) => {
  // MySQL'de JSON sütununa sabit varsayılan verilemez: önce doldurulur, sonra zorunlu yapılır
  await queryInterface.addColumn('Tasks', 'tags', { type: DataTypes.JSON });
  await queryInterface.sequelize.query('UPDATE `Tasks` SET `tags` = JSON_ARRAY()');
  await queryInterface.changeColumn('Tasks', 'tags', { type: DataTypes.JSON, allowNull: false });

  await queryInterface.createTable('TaskAttachments', {
    id: { type: DataTypes.STRING(10), primaryKey: true },
    taskId: reference('Tasks', 'CASCADE', false),
    userId: reference('Users', 'SET NULL', true),
    name: { type: DataTypes.STRING, allowNull: false },
    size: { type: DataTypes.INTEGER, allowNull: false },
    content: { type: DataTypes.BLOB('medium'), allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false },
  });
};

const down = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('TaskAttachments');
  await queryInterface.removeColumn('Tasks', 'tags');
};

module.exports = { up, down };
