// Yedeği geçici bir veritabanına yükler, satırları sayar ve geçici veritabanını siler. Asıl veritabanına dokunmaz.
const fs = require('fs');
const { spawnSync } = require('child_process');
const mysql = require('mysql2/promise');
const { db } = require('../src/config/env');

const main = async () => {
  const file = process.argv[2];
  if (!file) throw new Error('Kullanım: npm run backup:check -- <yedek.sql>');

  const target = `${db.name}_backup_check_${Date.now()}`;
  const connection = await mysql.createConnection({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
  });

  await connection.query('CREATE DATABASE ??', [target]);
  try {
    const { status, error } = spawnSync(
      'mysql',
      ['--protocol=TCP', `--host=${db.host}`, `--port=${db.port}`, `--user=${db.user}`, target],
      { env: { ...process.env, MYSQL_PWD: db.password }, stdio: [fs.openSync(file, 'r'), 'inherit', 'inherit'] },
    );
    if (status !== 0) throw new Error(`Yedek yüklenemedi. ${error?.message ?? ''}`);

    for (const table of ['SequelizeMeta', 'Users', 'Projects', 'Tasks']) {
      const [[{ count }]] = await connection.query('SELECT COUNT(*) AS count FROM ??.??', [target, table]);
      console.log(`${table}: ${count} satır`);
    }
    console.log('Yedek geri yüklenebiliyor.');
  } finally {
    await connection.query('DROP DATABASE ??', [target]);
    await connection.end();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
