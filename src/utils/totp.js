const crypto = require('crypto');

const STEP_SECONDS = 30;
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const toBase32 = (buffer) => {
  const bits = [...buffer].map((byte) => byte.toString(2).padStart(8, '0')).join('');
  return bits
    .match(/.{1,5}/g)
    .map((chunk) => BASE32[parseInt(chunk.padEnd(5, '0'), 2)])
    .join('');
};

const currentStep = () => Math.floor(Date.now() / 1000 / STEP_SECONDS);

// RFC 6238: SHA-1, 6 hane, 30 saniye (kimlik doğrulama uygulamalarının varsayılanı)
const codeAt = (secret, step) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac('sha1', secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
};

// Telefon saati biraz kaymış olabilir: bir önceki ve sonraki kod da kabul edilir
const findStep = (secret, code) => {
  if (!/^\d{6}$/.test(code)) return undefined;
  const now = currentStep();
  return [now - 1, now, now + 1].find((step) =>
    crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code)),
  );
};

module.exports = { toBase32, currentStep, codeAt, findStep };
