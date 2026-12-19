require('dotenv').config({ quiet: true });

const DEFAULT_CORS_ORIGINS = 'http://localhost:5173,https://localhost:5173,http://localhost:3000,http://127.0.0.1:5173';

const errors = [];

const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) errors.push(`${name} tanımlı değil`);
  return value;
};

const integer = (name, fallback) => {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < 0) errors.push(`${name} sıfır veya pozitif tam sayı olmalı`);
  return value;
};

const matching = (name, fallback, pattern, hint) => {
  const value = process.env[name]?.trim() || fallback;
  if (!pattern.test(value)) errors.push(`${name} ${hint}`);
  return value;
};

const timeZone = process.env.TIME_ZONE?.trim() || 'Europe/Istanbul';
try {
  new Intl.DateTimeFormat('en-CA', { timeZone });
} catch {
  errors.push('TIME_ZONE geçerli bir saat dilimi olmalı (ör. Europe/Istanbul)');
}

const smtpUrl = process.env.SMTP_URL?.trim();

const env = {
  port: integer('PORT', 3000),
  logLevel: matching(
    'LOG_LEVEL',
    'info',
    /^(trace|debug|info|warn|error|fatal|silent)$/,
    'trace, debug, info, warn, error, fatal veya silent olmalı',
  ),
  corsOrigins: (process.env.CORS_ORIGINS || DEFAULT_CORS_ORIGINS)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Uygulamanın önündeki proxy sayısı; 0 ise X-Forwarded-For başlığına güvenilmez
  trustProxy: integer('TRUST_PROXY', 0),
  // Bir görevin geciktiği bu saat dilimindeki güne göre belirlenir
  timeZone,
  db: {
    host: required('DB_HOST'),
    port: integer('DB_PORT', 3306),
    name: required('DB_NAME'),
    user: required('DB_USER'),
    password: process.env.DB_PASSWORD || '',
  },
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: matching('JWT_EXPIRES_IN', '15m', /^[1-9]\d*[smhd]$/, '15m, 1h gibi birimli bir süre olmalı'),
  },
  refreshTokenDays: integer('REFRESH_TOKEN_DAYS', 30),
  // Silinen kayıtlar bu kadar gün sonra kalıcı silinir; 0 ise hiç silinmez
  deletedRetentionDays: integer('DELETED_RETENTION_DAYS', 90),
  requireManager2fa: process.env.REQUIRE_MANAGER_2FA === 'true',
  sentryDsn: process.env.SENTRY_DSN?.trim(),
  mail: {
    smtpUrl,
    from: smtpUrl && required('MAIL_FROM'),
    appUrl: smtpUrl ? required('APP_URL')?.replace(/\/$/, '') : process.env.APP_URL,
  },
};

if (errors.length > 0) {
  throw new Error(`Ortam değişkenleri hatalı (.env.example dosyasına bakın): ${errors.join(', ')}`);
}

module.exports = env;
