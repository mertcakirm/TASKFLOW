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
  // Farklı IP'lerden tek hesaba yapılan denemeleri durdurur
  accountLimiter: createLimiter({
    limit: 20,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => String(req.body?.email).toLowerCase().slice(0, 255),
  }),
  mailLimiter: createLimiter({ limit: 5 }),
  // Sadece başarısız denemeler sayılır
  passwordLimiter: createLimiter({ skipSuccessfulRequests: true }),
};
