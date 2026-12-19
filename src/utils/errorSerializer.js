// Sequelize hataları sorgu parametrelerini (ör. şifre hash'i) taşır; loga sadece bu alanlar yazılır
module.exports = ({ type, name, message, code, stack }) => ({ type: type ?? name, message, code, stack });
