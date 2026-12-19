const { z, title } = require('./common');

const email = z.email().max(255);
const password = z.string().min(1).max(1000);
// bcrypt 72 bayttan sonrasını yok sayar
const newPassword = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Şifre en fazla 72 bayt olabilir');

module.exports = {
  register: z.object({ email, password: newPassword, name: title }),
  login: z.object({ email, password }),
  refreshToken: z.object({ refreshToken: z.string().min(1).max(255) }),
  email: z.object({ email }),
  verifyEmail: z.object({ token: z.string().min(1).max(2000) }),
  resetPassword: z.object({ token: z.string().min(1).max(2000), newPassword }),
  changePassword: z.object({ oldPassword: password, newPassword }),
};
