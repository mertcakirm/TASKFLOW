# ✅ TaskFlow

**Node.js** ve **Express** ile geliştirilmiş, **yönetici** ve **çalışan** rollerine sahip bir görev yönetimi (Task Manager) backend API'si.

## ✨ Özellikler

- **Projeler:** Oluşturma, üye ekleme, başka yöneticiye devretme, silme ve geri alma.
- **Görevler:** Atama, öncelik, bitiş tarihi, etiketler, dosya ekleri, yorumlar, değişiklik geçmişi, silme ve geri alma.
- **Özet:** Duruma göre görev sayıları, geciken görevler ve proje ilerlemesi.
- **Oturum:** 15 dakikalık erişim token'ı, tek kullanımlık yenileme token'ı, çıkış.
- **Davetle kayıt:** Yalnızca yöneticinin davet ettiği kişiler kaydolabilir.
- **Yönetim kaydı:** Rol, kullanıcı, davet, üyelik ve proje işlemlerini kimin yaptığı saklanır.
- **İki adımlı giriş:** Kimlik doğrulama uygulaması (TOTP) ve kurtarma kodları; yöneticilere zorunlu kılınabilir.
- **Çakışma kontrolü:** İki kişi aynı kaydı düzenlerse ikincisi uyarılır, diğerinin değişikliği ezilmez.
- **E-posta:** SMTP tanımlanırsa davet ve şifre sıfırlama e-postaları.
- **Güvenlik:** Girdi doğrulama (`zod`), deneme sınırı, güvenlik başlıkları (`helmet`), `bcrypt`.
- **İşletim:** Migration (`umzug`), yapısal log (`pino`), `/health`, Docker, yedekleme.

## 👥 Roller ve Yetkiler

| İşlem | Proje sahibi | Proje üyesi | Atanan kişi |
| --- | :---: | :---: | :---: |
| Projeyi görüntüleme | ✅ | ✅ | ✅ |
| Projedeki tüm görevleri görüntüleme | ✅ | ✅ | ❌ (yalnızca kendi görevleri) |
| Yorum yapma, dosya ekleme ve indirme, geçmişi görme | ✅ | ✅ | ✅ |
| Görev durumunu güncelleme | ✅ | ❌ | ✅ |
| Görevin diğer alanlarını güncelleme | ✅ | ❌ | ❌ |
| Görev/proje oluşturma, silme, üye yönetimi | ✅ | ❌ | ❌ |

- Proje oluşturmak, yönetmek ve kullanıcıları yönetmek için **yönetici** (`manager`) rolü gerekir. Rolü alınan proje sahibi projeyi ve görevlerini yalnızca görüntüler; kendisine atanan görevin durumunu yine değiştirebilir.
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

İlk yönetici için davet oluşturun. Komut bir token yazar; `POST /api/v1/auth/register` ile `token`, `name` ve `password` göndererek kaydolun. Sonraki kullanıcıları `POST /api/v1/invitations` ile davet edin:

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

Tüm uçlar `/api/v1` altındadır. Sunucu çalışırken doküman: `http://localhost:3000/docs` (ham hali: `/openapi.json`). Arayüz geliştirirken: [akışlar ve istek/yanıt örnekleri](docs/FRONTEND.md).

```jsonc
// Başarılı; pagination yalnızca listelerde
{ "success": true, "data": [], "pagination": { "page": 1, "limit": 10, "totalItems": 0, "totalPages": 0 } }
// Hata; code sabittir, details yalnızca gerektiğinde
{ "success": false, "code": "VALIDATION_ERROR", "message": "Geçersiz istek.", "details": [{ "field": "name", "message": "..." }] }
```

İstemci, erişim token'ı 401 dönünce `POST /auth/refresh` ile yeni bir çift alır ve **her iki token'ı da** saklar. Aynı yenileme token'ı ikinci kez kullanılırsa o oturum kapatılır; bu yüzden eşzamanlı yenileme isteği göndermeyin.

**Güncelleme:** Proje ve görev `PATCH` isteklerinde, `GET` ile gelen `version` değerini de gönderin. Kayıt bu arada değiştiyse `409 VERSION_CONFLICT` döner; kaydı yenileyip tekrar deneyin.

**İki adımlı giriş:** `POST /auth/2fa/setup` ile gelen `otpauthUrl` değerini QR kod olarak gösterin, uygulamadaki kodu `POST /auth/2fa/enable` ile gönderin. Kurtarma kodları yalnızca bu yanıtta görünür. Sonraki girişlerde yanıt `twoFactorRequired` olursa aynı isteği `code` ekleyerek tekrarlayın.

**Özet:** `GET /summary` görev sayılarını, `GET /summary/projects` proje ilerlemesini (yüzde) verir. Sayılar yalnızca görebildiğiniz görevleri kapsar; iptal edilenler ilerlemeye katılmaz. Geciken görevlerin listesi: `GET /tasks?overdue=true`. Gün, `TIME_ZONE` ayarına göre değişir.

**Etiketler:** Görevde `tags: ["acil", "api"]` gönderin; `PATCH` listenin tamamını değiştirir. Filtre: `GET /tasks?tag=acil` (büyük/küçük harf ayırır).

**Dosyalar:** Dosyayı doğrudan istek gövdesi olarak gönderin (en fazla 10 MB, görev başına 20 dosya). Dosyalar veritabanında saklanır ve yedeklere girer. Silinen dosya geri alınamaz.

```js
await fetch(`/api/v1/tasks/${id}/attachments?name=${encodeURIComponent(file.name)}`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
  body: file,
});
```

## 📜 Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm start` / `npm run dev` | Sunucuyu başlatır / değişiklikte yeniden başlatır |
| `npm run migrate` / `npm run migrate:undo` | Bekleyen migration'ları uygular / sonuncuyu geri alır |
| `npm test` | `taskflow_test` veritabanını silip yeniden kurar ve testleri çalıştırır |
| `npm run lint` / `npm run format` | Kodu denetler / biçimlendirir |
| `npm run make-manager -- <email>` | Kullanıcıyı yönetici yapar; kayıtlı değilse yönetici daveti oluşturur |
| `npm run reset-2fa -- <email>` | Telefonunu ve kodlarını kaybeden kullanıcının iki adımlı girişini kapatır |
| `npm run seed -- [yönetici emaili]` | Geliştirme için örnek kullanıcı, proje ve görev ekler; projeler verilen yöneticinin olur |
| `npm run backup` | `backups/` klasörüne yedek alır (`mysqldump` gerekir) |
| `npm run backup:check -- <yedek.sql>` | Yedeği geçici bir veritabanına yükleyip dener |

## ⚙️ Sunucuya yayınlama

Docker kurulu herhangi bir Linux sunucuda çalışır. `compose.prod.yaml`, API'nin önüne otomatik HTTPS için Caddy'yi ve günlük yedeği ekler.

1. Alan adınızın DNS kaydını sunucuya yönlendirin, 80 ve 443 portlarını açın.
2. Sunucuda depoyu klonlayın ve `.env` dosyasını doldurun. `JWT_SECRET` ve `DB_PASSWORD` yanında şunlar gerekir:

```env
DOMAIN=api.ornek.com
CORS_ORIGINS=https://app.ornek.com
COMPOSE_FILE=compose.yaml:compose.prod.yaml
```

   Önerilenler: `REQUIRE_MANAGER_2FA=true` ve hata bildirimleri için `SENTRY_DSN`.

   `JWT_SECRET` değerini sonradan değiştirirseniz oturumlar kapanır ve iki adımlı giriş yalnızca kurtarma kodlarıyla çalışır.

3. İlk kurulum ve elle güncelleme. Betik önce yedek alır, sonra günceller ve API sağlıklı olana kadar bekler:

```bash
sh deploy/deploy.sh
```

### Otomatik yayın

`main`'e gelen her değişiklik, CI geçince sunucuya kurulur. GitHub'da **Settings → Secrets and variables → Actions** altında tanımlayın; `DEPLOY_HOST` yoksa bu adım atlanır.

| Tür | Ad | Değer |
| --- | --- | --- |
| Variable | `DEPLOY_HOST`, `DEPLOY_USER` | Sunucu adresi ve SSH kullanıcısı |
| Variable | `DEPLOY_PATH` | Deponun sunucudaki yolu |
| Secret | `DEPLOY_SSH_KEY` | Yalnızca bu iş için üretilmiş özel anahtar |
| Secret | `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan <sunucu>` çıktısı |

### Silinen kayıtlar

Silinen proje ve görevler `DELETED_RETENTION_DAYS` (varsayılan 90) gün boyunca geri alınabilir, sonra sunucu onları **kalıcı olarak** siler. `0` bu temizliği kapatır.

### Yedekler

Her gün `backups/` klasörüne yazılır, 14 günden eskiler silinir. Sunucu bozulursa yedekler de gider: klasörü düzenli olarak **başka bir yere kopyalayın**. Geri yüklemek için:

```bash
gunzip -c backups/<dosya>.sql.gz | docker compose exec -T db sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -utaskflow taskflow'
```

### `main` koruması

GitHub'da **Settings → Rules → Rulesets → New ruleset → Import a ruleset** ile `.github/rulesets/main.json` dosyasını yükleyin. Değişiklikler yalnızca CI'dan geçen PR'larla `main`'e girer.
