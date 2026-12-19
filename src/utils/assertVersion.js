const httpError = require('./httpError');

// İstemci, düzenlediği sürümü gönderir; kayıt o sırada değiştiyse üzerine yazılmaz
const assertVersion = (record, version) => {
  if (record.version === version) return;
  throw httpError(409, 'VERSION_CONFLICT', 'Kayıt siz düzenlerken değişti. Yenileyip tekrar deneyin.', [
    { field: 'version', current: record.version },
  ]);
};

module.exports = assertVersion;
