const Sentry = require('@sentry/node');
const { sentryDsn } = require('../config/env');

// SENTRY_DSN yoksa hiçbir şey gönderilmez
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: process.env.NODE_ENV || 'development',
    // Varsayılan eklentiler istek gövdesini (şifreler) ve başlıkları toplar; sadece yakalanmamış hatalar dinlenir
    defaultIntegrations: false,
    integrations: [Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration({ mode: 'strict' })],
    skipOpenTelemetrySetup: true,
  });
}

module.exports = {
  captureError: (error, requestId) => Sentry.captureException(error, { tags: { requestId } }),
  flush: () => Sentry.close(2000),
};
