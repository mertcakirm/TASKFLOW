// İstemciye gösterilecek hata: code sabittir, message kullanıcıya yöneliktir
const httpError = (statusCode, code, message, details) =>
  Object.assign(new Error(message), { statusCode, code, details });

module.exports = httpError;
