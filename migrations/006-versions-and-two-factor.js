const { DataTypes } = require('sequelize');

const version = { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 };

const up = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('Projects', 'version', version);
  await queryInterface.addColumn('Tasks', 'version', version);

  await queryInterface.addColumn('Users', 'totpSecret', { type: DataTypes.STRING });
  await queryInterface.addColumn('Users', 'totpEnabledAt', { type: DataTypes.DATE });
  await queryInterface.addColumn('Users', 'totpLastStep', { type: DataTypes.INTEGER });

  await queryInterface.createTable('RecoveryCodes', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    userId: {
      type: DataTypes.STRING(10),
      allowNull: false,
      references: { model: 'Users', key: 'id' },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
    },
    codeHash: { type: DataTypes.STRING(64), allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false },
  });
};

const down = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('RecoveryCodes');
  for (const column of ['totpLastStep', 'totpEnabledAt', 'totpSecret']) {
    await queryInterface.removeColumn('Users', column);
  }
  await queryInterface.removeColumn('Tasks', 'version');
  await queryInterface.removeColumn('Projects', 'version');
};

module.exports = { up, down };
