const nodemailer = require('nodemailer');
const { mail } = require('../config/env');

const transport = mail.smtpUrl && nodemailer.createTransport({ url: mail.smtpUrl, connectionTimeout: 10000 });

// SMTP_URL yoksa davet e-postası ve şifre sıfırlama kapalıdır
module.exports = {
  enabled: Boolean(transport),
  send: (message) => transport.sendMail({ from: mail.from, ...message }),
};
