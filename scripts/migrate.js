const migrator = require('../src/context/migrator');
const { sequelize } = require('../src/context/context');

const main = async () => {
  const undo = process.argv[2] === 'down';
  const migrations = undo ? await migrator.down() : await migrator.up();

  for (const { name } of migrations) console.log(`${undo ? 'Geri alındı' : 'Uygulandı'}: ${name}`);
  if (migrations.length === 0) console.log('Yapılacak migration yok.');
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
