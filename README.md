# ✅ TaskFlow

**Node.js** ve **Express** ile geliştirilmiş, **yönetici** ve **çalışan** rollerine sahip bir görev yönetimi (Task Manager) backend API'si.

## ✨ Özellikler

- **Projeler:** Oluşturma, üye ekleme, başka yöneticiye devretme, silme ve geri alma.
- **Görevler:** Atama, öncelik, bitiş tarihi, yorumlar, değişiklik geçmişi, silme ve geri alma.
- **Oturum:** 15 dakikalık erişim token'ı, tek kullanımlık yenileme token'ı, çıkış.
- **E-posta:** SMTP tanımlanırsa adres doğrulama ve şifre sıfırlama.
- **Güvenlik:** Girdi doğrulama (`zod`), deneme sınırı, güvenlik başlıkları (`helmet`), `bcrypt`.
- **İşletim:** Migration (`umzug`), yapısal log (`pino`), `/health`, Docker, yedekleme.

## 👥 Roller ve Yetkiler

| İşlem | Proje sahibi | Proje üyesi | Atanan kişi |
| --- | :---: | :---: | :---: |
| Projeyi görüntüleme | ✅ | ✅ | ✅ |
| Projedeki tüm görevleri görüntüleme | ✅ | ✅ | ❌ (yalnızca kendi görevleri) |
| Yorum yapma, geçmişi görme | ✅ | ✅ | ✅ |
| Görev durumunu güncelleme | ✅ | ❌ | ✅ |
| Görevin diğer alanlarını güncelleme | ✅ | ❌ | ❌ |
| Görev/proje oluşturma, silme, üye yönetimi | ✅ | ❌ | ❌ |

- Proje oluşturmak, yönetmek ve kullanıcıları yönetmek için **yönetici** (`manager`) rolü gerekir.
- Projesi olan kullanıcı silinemez; önce projeleri devredilir. Sahibi artık yönetici olmayan bir projeyi herhangi bir yönetici devredebilir.

## 🚀 Kurulum

Gerekenler: [Node.js](https://nodejs.org/) 22.13 veya üzeri ve MySQL 8.

```bash
git clone https://github.com/mertcakirm/TASKFLOW.git
cd TASKFLOW
npm install
cp .env.example .env
```

`.env` içinde veritabanı bilgilerini ve `JWT_SECRET` değerini doldurun, veritabanını oluşturun (`CREATE DATABASE taskflow;`), sonra:

```bash
npm run migrate
npm start
```

Yeni kayıtlar çalışan rolüyle açılır. İlk yöneticiyi belirlemek için önce `/api/v1/auth/register` ile kaydolun, sonra:

```bash
npm run make-manager -- kullanici@ornek.com
```

> Eski sürümden geçiyorsanız önce sunucuyu durdurup `npm run backup` ile yedek alın. `npm run migrate` verilerinizi koruyarak şemayı günceller.

### Docker ile

`.env` içinde `JWT_SECRET` ve `DB_PASSWORD` dolu olmalı. MySQL, migration ve API birlikte başlar:

```bash
docker compose up -d --build
docker compose exec api node scripts/make-manager.js kullanici@ornek.com
```

## 📖 API

Tüm uçlar `/api/v1` altındadır. Sunucu çalışırken doküman: `http://localhost:3000/docs` (ham hali: `/openapi.json`).

```jsonc
// Başarılı; pagination yalnızca listelerde
{ "success": true, "data": [], "pagination": { "page": 1, "limit": 10, "totalItems": 0, "totalPages": 0 } }
// Hata; code sabittir, details yalnızca gerektiğinde
{ "success": false, "code": "VALIDATION_ERROR", "message": "Geçersiz istek.", "details": [{ "field": "name", "message": "..." }] }
```

İstemci, erişim token'ı 401 dönünce `POST /auth/refresh` ile yeni bir çift alır ve **her iki token'ı da** saklar. Aynı yenileme token'ı ikinci kez kullanılırsa o oturum kapatılır; bu yüzden eşzamanlı yenileme isteği göndermeyin.

## 📜 Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm start` / `npm run dev` | Sunucuyu başlatır / değişiklikte yeniden başlatır |
| `npm run migrate` / `npm run migrate:undo` | Bekleyen migration'ları uygular / sonuncuyu geri alır |
| `npm test` | `taskflow_test` veritabanını silip yeniden kurar ve testleri çalıştırır |
| `npm run lint` / `npm run format` | Kodu denetler / biçimlendirir |
| `npm run make-manager -- <email>` | Kayıtlı kullanıcıyı yönetici yapar |
| `npm run backup` | `backups/` klasörüne yedek alır (`mysqldump` gerekir) |
| `npm run backup:check -- <yedek.sql>` | Yedeği geçici bir veritabanına yükleyip dener |

## ⚙️ Canlı ortam

- Proxy arkasında (ör. Nginx) `TRUST_PROXY` değerini proxy sayısına ayarlayın; yoksa tüm kullanıcılar deneme sınırını paylaşır.
- `CORS_ORIGINS` değerine istemcinizin adresini yazın.
- `npm run backup` komutunu zamanlayın ve yedekleri başka bir makinede saklayın.
