# ✅ TaskFlow

**Node.js** ve **Express** ile geliştirilmiş, **yönetici** ve **çalışan** rollerine sahip bir görev yönetimi (Task Manager) backend API'si. Kullanıcılar proje oluşturabilir, proje içindeki görevleri yönetebilir; yetkiler role göre ayrılır.

## ✨ Özellikler

- **Rol Tabanlı Yetkilendirme:** Yönetici (`Manager`) ve çalışan (`User`) rolleriyle endpoint bazlı erişim kontrolü.
- **Proje Yönetimi:** Proje oluşturma, listeleme, güncelleme ve silme.
- **Görev Yönetimi:** Proje içinde görev oluşturma, çalışanlara atama, durum güncelleme ve takip.
- **Kimlik Doğrulama:** `jsonwebtoken` ile JWT tabanlı oturum yönetimi, `bcrypt` ile güvenli parola hashleme.
- **ORM Desteği:** `Sequelize` ile veritabanı modelleme ve ilişki yönetimi.
- **Veritabanı:** MySQL, `umzug` ile migration.
- **CORS & Ortam Değişkenleri:** `cors` ve `dotenv` ile esnek yapılandırma.

## 👥 Roller ve Yetkiler

| İşlem | Yönetici | Çalışan |
| --- | :---: | :---: |
| Proje oluşturma / silme | ✅ | ❌ |
| Görev oluşturma ve atama | ✅ | ❌ |
| Atanan görevleri görüntüleme | ✅ | ✅ |
| Atanan görevin durumunu güncelleme | ✅ | ✅ |

Herkes yalnızca sahibi olduğu veya görev aldığı projeleri ve bunlardaki görevleri görür. Projesi olan kullanıcı silinemez.

## 🧰 Kullanılan Teknolojiler & Paketler

| Alan | Teknoloji |
| --- | --- |
| Çalışma Ortamı | Node.js |
| Framework | Express `^5.3.0` |
| ORM | Sequelize `^6.37.8` |
| Veritabanı | MySQL (`mysql2`) |
| Kimlik Doğrulama | `jsonwebtoken`, `bcrypt` |
| Diğer | `cors`, `dotenv` |
| Geliştirme | ESLint, Prettier |

## 📦 Gereksinimler

- [Node.js](https://nodejs.org/) (22.13 veya üzeri)
- npm
- MySQL veritabanı

## 🚀 Çalıştırma Adımları

1. Projeyi bilgisayarınıza klonlayın:

```bash
   git clone https://github.com/mertcakirm/TASKFLOW.git
```

2. Proje dizinine gidin:

```bash
   cd TASKFLOW
```

3. Gerekli bağımlılıkları yükleyin:

```bash
   npm install
```

4. Örnek ayar dosyasını kopyalayıp veritabanı bilgilerini ve `JWT_SECRET` değerini doldurun:

```bash
   cp .env.example .env
```

5. Veritabanını oluşturun (`CREATE DATABASE taskflow;`) ve tabloları kurun. Her güncellemeden sonra da çalıştırın:

```bash
   npm run migrate
```

> Eski sürümden geçiyorsanız önce sunucuyu durdurup veritabanını yedekleyin. Bu komut birikmiş indeksleri temizler ve kullanıcı silinince projelerin silinmesini engeller; verilerinize dokunmaz.

6. Sunucuyu çalıştırın:

```bash
   npm start
```

   Geliştirme modunda (otomatik yeniden başlatma):

```bash
   npm run dev
```

7. İlk yöneticiyi belirleyin. Yeni kayıtlar her zaman çalışan rolüyle açılır; önce `/api/auth/register` ile kaydolun, sonra:

```bash
   npm run make-manager -- kullanici@ornek.com
```

## 📜 Kullanılabilir Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm start` | Sunucuyu `node server.js` ile başlatır |
| `npm run dev` | Sunucuyu `node --watch` ile geliştirme modunda başlatır |
| `npm test` | Testleri çalıştırır; `taskflow_test` veritabanını silip yeniden kurar |
| `npm run make-manager -- <email>` | Kayıtlı kullanıcıyı yönetici yapar |
| `npm run migrate` | Bekleyen migration'ları uygular |
| `npm run migrate:undo` | Son migration'ı geri alır |
| `npm run lint` | Kod kurallarını ve biçimi denetler |
| `npm run format` | Kodu biçimlendirir |
