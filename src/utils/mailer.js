const nodemailer = require('nodemailer');
const { mail } = require('../config/env');

const transport = mail.smtpUrl && nodemailer.createTransport(mail.smtpUrl);

// SMTP_URL yoksa e-posta doğrulama ve şifre sıfırlama kapalıdır
module.exports = {
  enabled: Boolean(transport),
  send: (message) => transport.sendMail({ from: mail.from, ...message }),
};
