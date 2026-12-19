// Eski sürümün sync({ alter: true }) ile bıraktığı şemayı düzeltir. Yeni veritabanında veya tekrar çalışmasında zararsızdır.
const up = async ({ context: queryInterface }) => {
  const emailIndexes = (await queryInterface.showIndex('Users')).filter(
    (index) => index.unique && index.fields.length === 1 && index.fields[0].attribute === 'email',
  );
  for (const index of emailIndexes.slice(1)) {
    await queryInterface.removeIndex('Users', index.name);
  }

  // Kullanıcı silinince projeleri de silen CASCADE ilişkisini RESTRICT yapar
  const ownerKeys = (await queryInterface.getForeignKeyReferencesForTable('Projects')).filter(
    (key) => key.columnName === 'ownerId',
  );
  for (const key of ownerKeys) {
    await queryInterface.removeConstraint('Projects', key.constraintName);
  }
  await queryInterface.addConstraint('Projects', {
    fields: ['ownerId'],
    type: 'foreign key',
    name: 'projects_owner_fk',
    references: { table: 'Users', field: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  });
};

// Eski hatalı şemaya dönmenin anlamı yok
const down = async () => {};

module.exports = { up, down };
