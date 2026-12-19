const { rateLimit } = require('express-rate-limit');

// shortcut: sayaç süreç belleğinde, birden fazla sunucu süreci çalışırsa ortak store (ör. Redis) gerekir
const createLimiter = (options = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'RATE_LIMITED',
      message: 'Çok fazla deneme yapıldı. Lütfen daha sonra tekrar deneyin.',
    },
    ...options,
  });

module.exports = {
  registerLimiter: createLimiter(),
  mailLimiter: createLimiter({ limit: 5 }),
  // Sadece başarısız denemeler sayılır
  passwordLimiter: createLimiter({ skipSuccessfulRequests: true }),
};
