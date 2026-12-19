// Eski sürümün sync({ alter: true }) ile bıraktığı şemayı düzeltir. Tekrar çalıştırmak güvenlidir.
const { User, Project, sequelize } = require('../src/context/context');

const main = async () => {
  const queryInterface = sequelize.getQueryInterface();
  const users = User.getTableName();
  const projects = Project.getTableName();

  const emailIndexes = (await queryInterface.showIndex(users)).filter(
    (index) => index.unique && index.fields.length === 1 && index.fields[0].attribute === 'email',
  );
  for (const index of emailIndexes.slice(1)) {
    await queryInterface.removeIndex(users, index.name);
  }
  console.log(`${Math.max(0, emailIndexes.length - 1)} fazla email indeksi silindi.`);

  const ownerKeys = (await queryInterface.getForeignKeyReferencesForTable(projects)).filter(
    (key) => key.columnName === 'ownerId',
  );
  for (const key of ownerKeys) {
    await queryInterface.removeConstraint(projects, key.constraintName);
  }
  await queryInterface.addConstraint(projects, {
    fields: ['ownerId'],
    type: 'foreign key',
    name: 'projects_owner_fk',
    references: { table: users, field: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  });
  console.log('Proje sahibi ilişkisi RESTRICT yapıldı.');
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
