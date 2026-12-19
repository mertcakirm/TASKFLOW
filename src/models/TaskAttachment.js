const crypto = require('crypto');

// shortcut: dosyalar veritabanında durur (yedeğe ve kalıcı silmeye dahildir), toplam boyut birkaç GB'ı geçerse S3 benzeri bir depoya taşınmalı
module.exports = (sequelize, DataTypes) =>
  sequelize.define(
    'TaskAttachment',
    {
      id: {
        type: DataTypes.STRING(10),
        defaultValue: () => crypto.randomBytes(5).toString('hex'),
        primaryKey: true,
      },
      taskId: { type: DataTypes.STRING(10), allowNull: false },
      userId: { type: DataTypes.STRING(10) },
      name: { type: DataTypes.STRING, allowNull: false },
      size: { type: DataTypes.INTEGER, allowNull: false },
      content: { type: DataTypes.BLOB('medium'), allowNull: false },
    },
    { updatedAt: false },
  );
