const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { db } = require('../src/config/env');

const directory = path.join(__dirname, '../backups');
const file = path.join(directory, `${db.name}-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);
const partial = `${file}.partial`;

fs.mkdirSync(directory, { recursive: true });
const output = fs.openSync(partial, 'w', 0o600);
const { status, error } = spawnSync(
  'mysqldump',
  [
    '--protocol=TCP',
    `--host=${db.host}`,
    `--port=${db.port}`,
    `--user=${db.user}`,
    '--single-transaction',
    '--no-tablespaces',
    // GTID bilgisi yedeğin aynı sunucuya geri yüklenmesini engeller
    '--set-gtid-purged=OFF',
    db.name,
  ],
  { env: { ...process.env, MYSQL_PWD: db.password }, stdio: ['ignore', output, 'inherit'] },
);
fs.closeSync(output);

if (status !== 0) {
  fs.rmSync(partial);
  console.error('Yedek alınamadı.', error?.message ?? '');
  process.exit(1);
}

// Yarım kalan dosya yedek sanılmasın diye ancak bitince adlandırılır
fs.renameSync(partial, file);
console.log(`Yedek alındı: ${file}`);
