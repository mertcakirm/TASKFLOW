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
  changePassword: z.object({ oldPassword: password, newPassword }),
};
