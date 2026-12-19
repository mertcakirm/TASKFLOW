const { z, title } = require('./common');

const email = z.email().max(255);
const password = z.string().min(1).max(1000);
const code = z.string().trim().min(6).max(32);
// bcrypt 72 bayttan sonrasını yok sayar
const newPassword = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Şifre en fazla 72 bayt olabilir');

module.exports = {
  register: z.object({ token: z.string().min(1).max(255), password: newPassword, name: title }),
  // code: uygulamadaki 6 hane veya bir kurtarma kodu
  login: z.object({ email, password, code: code.optional() }),
  password: z.object({ password }),
  code: z.object({ code }),
  disableTwoFactor: z.object({ password, code }),
  refreshToken: z.object({ refreshToken: z.string().min(1).max(255) }),
  email: z.object({ email }),
  resetPassword: z.object({ token: z.string().min(1).max(2000), newPassword }),
  changePassword: z.object({ oldPassword: password, newPassword }),
};
