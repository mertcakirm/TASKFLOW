# TaskFlow: frontend rehberi

Arayüzü yazmak için gereken her şey: akışlar, yetkiler, hata kodları, tipler ve tüm uçların istek/yanıt örnekleri.

Sunucu çalışırken makinenin okuyabildiği sürüm `/openapi.json`, gezilebilir sürüm `/docs` adresindedir. İkisi farklı derse onlar günceldir.

1. [Temel bilgiler](#1-temel-bilgiler)
2. [Akışlar](#2-akışlar)
3. [Yetkiler](#3-yetkiler)
4. [API istemcisi](#4-api-istemcisi)
5. [Hata kodları](#5-hata-kodları)
6. [TypeScript tipleri](#6-typescript-tipleri)
7. [Uç noktalar](#7-uç-noktalar)

## 1. Temel bilgiler

| Konu   | Değer                                                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Adres  | `http://localhost:3000/api/v1`                                                                                                    |
| Kimlik | `Authorization: Bearer <accessToken>` (çerez kullanılmaz)                                                                         |
| Gövde  | JSON, en fazla 100 KB (dosya yükleme hariç)                                                                                       |
| CORS   | Varsayılan izinli adresler `http://localhost:5173` ve `http://localhost:3000`. Başka adres için sunucudaki `CORS_ORIGINS` değişir |

Frontend'i 5173 portunda çalıştırın (Vite varsayılanı); 3000 portunu API kullanır.

**Yanıt biçimi** her uçta aynıdır. `pagination` yalnızca sayfalı listelerde bulunur:

```json
{ "success": true, "data": [], "pagination": { "page": 1, "limit": 10, "totalItems": 0, "totalPages": 0 } }
```

```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Geçersiz istek.",
  "details": [{ "field": "name", "message": "..." }]
}
```

Kodda `code` alanına göre karar verin; `message` Türkçedir ve kullanıcıya gösterilebilir. `204` yanıtlarında gövde yoktur.

**Sabit değerler**

| Alan         | Değerler                                           |
| ------------ | -------------------------------------------------- |
| Rol          | `manager` (yönetici), `user` (çalışan)             |
| Proje durumu | `active`, `completed`, `archived`, `pending`       |
| Görev durumu | `pending`, `in-progress`, `completed`, `cancelled` |
| Öncelik      | `low`, `medium`, `high`, `urgent`                  |

## 2. Akışlar

### Önerilen sayfalar

| Sayfa                                                     | Kim         | Kullandığı uçlar                                                   |
| --------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| `/login`                                                  | Herkes      | `POST /auth/login`                                                 |
| `/register?token=`                                        | Davetli     | `POST /auth/register`                                              |
| `/forgot-password`                                        | Herkes      | `POST /auth/forgot-password`                                       |
| `/reset-password?token=`                                  | Herkes      | `POST /auth/reset-password`                                        |
| `/` (özet)                                                | Giriş yapan | `GET /summary`, `GET /summary/projects`, `GET /tasks?overdue=true` |
| `/projects`, `/projects/:id`                              | Giriş yapan | Projeler, üyeler, `GET /tasks?projectId=`                          |
| `/tasks`, `/tasks/:id`                                    | Giriş yapan | Görevler, yorumlar, dosyalar, geçmiş                               |
| `/settings`                                               | Giriş yapan | Şifre, iki adımlı giriş                                            |
| `/trash`                                                  | Yönetici    | `GET /projects?deleted=true`, `GET /tasks?deleted=true`, geri alma |
| `/admin/users`, `/admin/invitations`, `/admin/audit-logs` | Yönetici    | Kullanıcılar, davetler, yönetim kaydı                              |

`/register` ve `/reset-password` yolları **aynen böyle olmalıdır**: sunucunun gönderdiği e-postalar `APP_URL` altında bu adreslere bağlanır.

### Davet ve kayıt

1. Yönetici `POST /invitations` ile e-posta ve rol girer.
2. Sunucuda e-posta açıksa davet postayla gider. Kapalıysa yanıttaki `token` ile `/register?token=...` bağlantısını yöneticiye gösterin, kendisi iletsin.
3. Davetli sayfayı açar, yalnızca ad ve şifre girer: `POST /auth/register`.
4. Yanıttaki oturumu saklayıp özet sayfasına yönlendirin.

Açık kayıt yoktur. İlk yönetici sunucuda `npm run make-manager -- <email>` ile oluşturulur.

### Giriş

1. `POST /auth/login` (`email`, `password`).
2. Yanıtta `accessToken` varsa oturumu saklayın.
3. Yanıt `{ "twoFactorRequired": true }` ise kod alanını gösterin ve **aynı isteği** `code` ekleyerek tekrarlayın. Bu yüzden e-posta ve şifreyi bu adım bitene kadar bellekte tutun.

Aynı kod ikinci kez kabul edilmez; hata alan kullanıcı uygulamadaki sonraki kodu beklemelidir.

### Oturumu yenileme

- `accessToken` 15 dakika, `refreshToken` 30 gün geçerlidir (sunucu ayarıyla değişebilir).
- `401 TOKEN_INVALID` gelince `POST /auth/refresh` çağırın, **iki token'ı da** değiştirin ve isteği bir kez tekrarlayın.
- Yenileme token'ı tek kullanımlıktır. Aynısı ikinci kez giderse sunucu o oturumu kapatır; bu yüzden istekler ve sekmeler aynı anda yenileme yapmamalıdır. [Hazır istemci](#4-api-istemcisi) bunu çözer.
- `401 REFRESH_TOKEN_INVALID` gelirse oturumu silip giriş sayfasına yönlendirin.

### Şifre

- **Değiştirme:** `PUT /auth/password` yeni oturum döner, saklayın. Diğer cihazlar kapanır.
- **Unutma:** `POST /auth/forgot-password`, sonra e-postadaki bağlantı `/reset-password?token=...` sayfasını açar, `POST /auth/reset-password`, ardından giriş. Sunucuda e-posta kapalıysa `503 MAIL_NOT_CONFIGURED` döner.

### İki adımlı girişi açma

1. Şifreyi isteyin: `POST /auth/2fa/setup`.
2. `otpauthUrl` değerini QR kod olarak, `secret` değerini elle giriş için gösterin.
3. Uygulamadaki kodu gönderin: `POST /auth/2fa/enable`.
4. Yeni oturumu saklayın ve 8 kurtarma kodunu gösterin. Bir daha görüntülenemezler; kullanıcı kaydettiğini onaylamadan ekranı kapatmayın.

Yönetici herhangi bir işlemde `403 TWO_FACTOR_SETUP_REQUIRED` alırsa onu bu kuruluma yönlendirin.

### Proje ve görev yönetimi (yönetici)

1. `POST /projects` ile proje oluşturur ve sahibi olur.
2. Kişileri `GET /users?search=` ile bulur, `POST /projects/:id/members` ile ekler.
3. `POST /tasks` ile görev oluşturur; atama, öncelik, bitiş tarihi ve etiket verir.
4. İlerlemeyi `GET /summary/projects` ile izler.

### Görev üzerinde çalışma (çalışan)

1. Görevlerini `GET /tasks` ile görür. Yalnızca kendisine atananlar için `assigneeId=<kendi id'si>` ekleyin.
2. `PATCH /tasks/:id` ile yalnızca `status` değiştirir.
3. Yorum yazar, dosya ekler, geçmişi görür.

### Düzenleme ve çakışma

Proje ve görev `PATCH` isteklerinde, düzenleme formu açıldığında okunan `version` gönderilir.

1. `409 VERSION_CONFLICT` gelirse kayıt bu arada değişmiştir.
2. Kaydı yeniden `GET` ile alın, kullanıcıya güncel halini gösterin ve tekrar kaydetmesini isteyin.
3. Yeni `version` değerini sormadan alıp isteği tekrarlamayın; başkasının değişikliğini ezersiniz.

Başarılı yanıttaki yeni `version` değerini saklayın. Değişen bir şey yoksa `version` aynı kalır.

### Dosya yükleme ve indirme

```js
// Yükleme
await api(`/tasks/${taskId}/attachments?name=${encodeURIComponent(file.name)}`, { method: 'POST', file });

// İndirme (adı liste yanıtındaki attachment.name alanından alın)
const url = URL.createObjectURL(await api(`/tasks/${taskId}/attachments/${attachment.id}`));
const link = Object.assign(document.createElement('a'), { href: url, download: attachment.name });
link.click();
URL.revokeObjectURL(url);
```

10 MB sınırını yüklemeden önce arayüzde de kontrol edin. Başkasının yüklediği bir dosyayı sayfa içinde (ör. `iframe` ile) açmayın.

### Silme ve geri alma

- Proje ve görev silme geri alınabilir: `?deleted=true` listeleri ve `/restore` uçları. Varsayılan ayarda 90 gün sonra kalıcı silinir.
- Kullanıcı, yorum, dosya ve davet silme **geri alınamaz**; onay isteyin.

## 3. Yetkiler

| İşlem                                                | Proje sahibi | Proje üyesi |          Atanan kişi          |
| ---------------------------------------------------- | :----------: | :---------: | :---------------------------: |
| Projeyi ve üyelerini görme                           |      ✅      |     ✅      |              ✅               |
| Projedeki tüm görevleri görme                        |      ✅      |     ✅      | ❌ (yalnızca kendi görevleri) |
| Yorum, dosya ekleme ve indirme, geçmiş               |      ✅      |     ✅      |              ✅               |
| Görev durumunu değiştirme                            |      ✅      |     ❌      |              ✅               |
| Görevin diğer alanlarını değiştirme                  |      ✅      |     ❌      |              ❌               |
| Görev oluşturma ve silme, projeyi ve üyeleri yönetme |      ✅      |     ❌      |              ❌               |
| Başkasının dosyasını silme                           |      ✅      |     ❌      |              ❌               |

- "Proje sahibi" sütunu, kişinin rolü hâlâ `manager` ise geçerlidir. Rolü alınmışsa projeyi yalnızca görüntüler.
- Yönetici rolü tüm projeleri görme hakkı **vermez**; yalnızca ilgili olduğu projeler listelenir.
- Davet, kullanıcı listesi ve yönetimi, yönetim kaydı yalnızca yöneticilere açıktır.

Butonları göstermek için:

```js
const isManager = me.role === 'manager';
const isOwner = isManager && task.Project.ownerId === me.id;
const canEdit = isOwner;
const canChangeStatus = isOwner || task.assigneeId === me.id;
const canDeleteFile = isOwner || attachment.userId === me.id;
const canDeleteComment = comment.userId === me.id;
```

`me` için `GET /users/me` kullanın; rol sonradan değişebilir. Asıl denetimi her zaman sunucu yapar.

## 4. API istemcisi

Olduğu gibi kullanabilirsiniz. Token'ı ekler, süresi dolunca bir kez yeniler ve hataları `ApiError` olarak fırlatır.

```js
const API = import.meta.env?.VITE_API_URL ?? 'http://localhost:3000/api/v1';
const KEY = 'taskflow-session';

export const getSession = () => JSON.parse(localStorage.getItem(KEY));
export const setSession = (session) =>
  session ? localStorage.setItem(KEY, JSON.stringify(session)) : localStorage.removeItem(KEY);

export class ApiError extends Error {
  constructor(status, { code, message, details }) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}

const send = (path, { method = 'GET', body, file, token }) =>
  fetch(API + path, {
    method,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(body && { 'Content-Type': 'application/json' }),
      ...(file && { 'Content-Type': 'application/octet-stream' }),
    },
    body: file ?? (body && JSON.stringify(body)),
  });

// Kilit, aynı anda tek yenileme yapılmasını sağlar (diğer sekmeler dahil).
// Aynı yenileme token'ı iki kez giderse sunucu oturumu kapatır.
const refresh = (expiredToken) =>
  navigator.locks.request('taskflow-refresh', async () => {
    const session = getSession();
    if (!session || session.accessToken !== expiredToken) return session; // başka bir istek yeniledi
    const response = await send('/auth/refresh', { method: 'POST', body: { refreshToken: session.refreshToken } });
    if (response.status === 401) setSession(null); // oturum bitti: giriş sayfasına yönlendirin
    if (!response.ok) return null;
    const { data } = await response.json();
    setSession(data);
    return data;
  });

// JSON uçlarında { data, pagination?, message? }, 204'te null, dosya indirmede Blob döner
export async function api(path, options = {}) {
  const token = getSession()?.accessToken;
  let response = await send(path, { ...options, token });

  if (response.status === 401 && token && (await response.clone().json()).code === 'TOKEN_INVALID') {
    const session = await refresh(token);
    if (session) response = await send(path, { ...options, token: session.accessToken });
  }
  if (!response.ok) throw new ApiError(response.status, await response.json());
  if (response.status === 204) return null;
  return response.headers.get('Content-Type').startsWith('application/json') ? response.json() : response.blob();
}
```

Kullanım:

```js
const { data } = await api('/auth/login', { method: 'POST', body: { email, password } });
if (data.twoFactorRequired) showCodeField();
else setSession(data);

const { data: tasks, pagination } = await api('/tasks?page=1&limit=20');

try {
  await api(`/tasks/${task.id}`, { method: 'PATCH', body: { version: task.version, title } });
} catch (error) {
  if (error.code === 'VERSION_CONFLICT') reloadTask();
  else showMessage(error.message);
}
```

- `navigator.locks` yalnızca HTTPS'te ve `localhost`'ta çalışır.
- Token'lar `localStorage`'da durduğu için sayfaya sızan bir betik onları okuyabilir. Kullanıcıdan gelen metni (yorum, açıklama) HTML olarak basmayın.

## 5. Hata kodları

| Durum     | Kod                                                                                                                                              | Anlamı ve yapılacak                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| 400       | `VALIDATION_ERROR`                                                                                                                               | `details[].field` ve `message` ile form alanlarını işaretleyin                    |
| 400       | `BAD_REQUEST`                                                                                                                                    | İstek veya adres bozuk                                                            |
| 400       | `RELATED_NOT_FOUND`                                                                                                                              | Seçilen kullanıcı bulunamadı                                                      |
| 400       | `WRONG_PASSWORD`                                                                                                                                 | Şifre yanlış                                                                      |
| 400       | `INVITATION_INVALID`                                                                                                                             | Davet geçersiz, kullanılmış veya süresi dolmuş                                    |
| 400       | `LINK_INVALID`                                                                                                                                   | Sıfırlama bağlantısı geçersiz; yenisini istetin                                   |
| 400       | `OWNER_MUST_BE_MANAGER`                                                                                                                          | Proje yalnızca yöneticiye devredilir                                              |
| 400       | `FILE_REQUIRED`                                                                                                                                  | Dosya boş veya `Content-Type` yanlış                                              |
| 400       | `TWO_FACTOR_NOT_SET_UP`                                                                                                                          | Önce kurulum adımını başlatın                                                     |
| 400       | `TWO_FACTOR_NOT_ENABLED`                                                                                                                         | İki adımlı giriş zaten kapalı                                                     |
| 400 / 401 | `INVALID_TWO_FACTOR_CODE`                                                                                                                        | Kod hatalı veya kullanılmış (girişte 401, ayarlarda 400)                          |
| 401       | `INVALID_CREDENTIALS`                                                                                                                            | E-posta veya şifre yanlış                                                         |
| 401       | `TOKEN_MISSING`                                                                                                                                  | Token gönderilmemiş; girişe yönlendirin                                           |
| 401       | `TOKEN_INVALID`                                                                                                                                  | Token'ın süresi dolmuş; oturumu yenileyin                                         |
| 401       | `REFRESH_TOKEN_INVALID`                                                                                                                          | Oturum bitti; girişe yönlendirin                                                  |
| 403       | `FORBIDDEN`                                                                                                                                      | Yetki yok                                                                         |
| 403       | `TWO_FACTOR_SETUP_REQUIRED`                                                                                                                      | Yönetici önce iki adımlı girişi açmalı                                            |
| 404       | `PROJECT_NOT_FOUND`, `TASK_NOT_FOUND`, `USER_NOT_FOUND`, `MEMBER_NOT_FOUND`, `COMMENT_NOT_FOUND`, `ATTACHMENT_NOT_FOUND`, `INVITATION_NOT_FOUND` | Kayıt yok veya silinmiş                                                           |
| 404       | `ROUTE_NOT_FOUND`                                                                                                                                | Adres yanlış                                                                      |
| 409       | `VERSION_CONFLICT`                                                                                                                               | Kayıt bu arada değişti ([akış](#düzenleme-ve-çakışma))                            |
| 409       | `CONFLICT`                                                                                                                                       | Kayıt zaten var (ör. kişi zaten üye)                                              |
| 409       | `EMAIL_TAKEN`                                                                                                                                    | Bu e-posta zaten kayıtlı                                                          |
| 409       | `USER_OWNS_PROJECTS`                                                                                                                             | Önce projeleri devredin; `details` projeleri listeler                             |
| 409       | `TWO_FACTOR_ALREADY_ENABLED`                                                                                                                     | İki adımlı giriş zaten açık                                                       |
| 409       | `TOO_MANY_FILES`                                                                                                                                 | Görevde 20 dosya var                                                              |
| 413       | `PAYLOAD_TOO_LARGE`                                                                                                                              | Dosya 10 MB'ı veya JSON 100 KB'ı aşıyor                                           |
| 429       | `RATE_LIMITED`                                                                                                                                   | Çok fazla deneme; beklemesini söyleyin                                            |
| 500       | `INTERNAL_ERROR`                                                                                                                                 | Sunucu hatası; `X-Request-Id` yanıt başlığını gösterin, kayıtlarda bununla aranır |
| 503       | `DATABASE_UNAVAILABLE`                                                                                                                           | Geçici sorun; sonra tekrar deneyin                                                |
| 503       | `MAIL_NOT_CONFIGURED`, `MAIL_FAILED`                                                                                                             | E-posta kapalı veya gönderilemedi                                                 |

**Deneme sınırları** (15 dakikada): giriş ve şifre isteyen işlemlerde IP başına 10 başarısız deneme, hesap başına 20 başarısız giriş; kayıtta IP başına 10, şifre sıfırlama postasında 5 istek.

## 6. TypeScript tipleri

Tarih-saat alanları (`createdAt` gibi) UTC ISO metnidir; `dueDate` yalnızca gündür (`YYYY-AA-GG`).

```ts
export type User = {
  id: string;
  name: string;
  email: string;
  role: 'manager' | 'user';
  totpEnabledAt: string | null;
  createdAt: string;
};
export type Session = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; email: string; role: 'manager' | 'user' };
};
export type LoginResult =
  | {
      accessToken: string;
      refreshToken: string;
      user: { id: string; name: string; email: string; role: 'manager' | 'user' };
    }
  | { twoFactorRequired: true };
export type TwoFactorSetup = { secret: string; otpauthUrl: string };
export type TwoFactorEnabled = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; name: string; email: string; role: 'manager' | 'user' };
  recoveryCodes: string[];
};
export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: 'active' | 'completed' | 'archived' | 'pending';
  ownerId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};
export type ProjectDetail = {
  id: string;
  name: string;
  description: string | null;
  status: 'active' | 'completed' | 'archived' | 'pending';
  ownerId: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  Owner: { id: string; name: string; email: string };
};
export type Member = { projectId: string; userId: string; createdAt: string };
export type MemberDetail = {
  projectId: string;
  userId: string;
  createdAt: string;
  User: { id: string; name: string; email: string };
};
export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: 'pending' | 'in-progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  tags: string[];
  dueDate: string | null;
  projectId: string;
  assigneeId: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  Project: { id: string; name: string; ownerId: string };
  Assignee: { id: string; name: string; email: string } | null;
};
export type Comment = { id: string; taskId: string; userId: string | null; body: string; createdAt: string };
export type CommentDetail = {
  id: string;
  taskId: string;
  userId: string | null;
  body: string;
  createdAt: string;
  User: { id: string; name: string } | null;
};
export type HistoryEntry = {
  id: number;
  taskId: string;
  userId: string | null;
  action: string;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  createdAt: string;
  User: { id: string; name: string } | null;
};
export type Attachment = {
  id: string;
  taskId: string;
  userId: string | null;
  name: string;
  size: number;
  createdAt: string;
  User: { id: string; name: string } | null;
};
export type Invitation = {
  id: number;
  email: string;
  role: 'manager' | 'user';
  expiresAt: string;
  invitedBy: string | null;
  createdAt: string;
};
export type CreatedInvitation = {
  id: number;
  email: string;
  role: 'manager' | 'user';
  expiresAt: string;
  token?: string;
};
export type AuditLog = {
  id: number;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  targetId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
};
export type Summary = {
  total: number;
  overdue: number;
  byStatus: Record<'pending' | 'in-progress' | 'completed' | 'cancelled', number>;
};
export type ProjectProgress = {
  id: string;
  name: string;
  status: 'active' | 'completed' | 'archived' | 'pending';
  total: number;
  completed: number;
  overdue: number;
  progress: number;
};
export type Pagination = { page: number; limit: number; totalItems: number; totalPages: number };
export type Data<T> = { success: true; data: T };
export type Page<T> = { success: true; data: T[]; pagination: Pagination };
export type ApiErrorBody = {
  success: false;
  code: string;
  message: string;
  details?: Record<string, unknown>[];
};
```

## 7. Uç noktalar

Örnekler çalışan sunucudan alınmıştır; token'lar kısaltılmıştır. Her uçta ayrıca [ortak hatalar](#5-hata-kodları) (401, 400 `VALIDATION_ERROR`, 5xx) dönebilir; aşağıda yalnızca uca özel olanlar yazılıdır.

### 7.1 Oturum

#### Davetle kayıt

`POST /auth/register` · Herkese açık · Başarılı: `201`

E-posta ve rol davetten gelir, formda istenmez. Yanıt doğrudan oturum açar. Şifre 8 karakter ile 72 bayt arasında olmalı (Türkçe harfler 2 bayttır).

Gövde:

| Alan       | Tür   | Zorunlu | Kural                 |
| ---------- | ----- | :-----: | --------------------- |
| `token`    | metin |   ✅    | en fazla 255 karakter |
| `password` | metin |   ✅    | en az 8 karakter      |
| `name`     | metin |   ✅    | en fazla 255 karakter |

**İstek**

```http
POST /api/v1/auth/register
Content-Type: application/json

{
  "token": "kT9vPq2L...",
  "name": "Can Arslan",
  "password": "Parola123"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "q3Zr8tX0...",
    "user": {
      "id": "c9c027f777",
      "name": "Can Arslan",
      "email": "can@example.com",
      "role": "user"
    }
  }
}
```

**Hatalar:** `400 INVITATION_INVALID`, `409 CONFLICT`, `429 RATE_LIMITED`

#### Giriş

`POST /auth/login` · Herkese açık · Başarılı: `200`

İki adımlı giriş açıksa oturum yerine `{ "twoFactorRequired": true }` döner; aynı istek `code` eklenerek tekrarlanır. `code`, uygulamadaki 6 haneli kod veya bir kurtarma kodudur.

Gövde:

| Alan       | Tür   | Zorunlu | Kural                                  |
| ---------- | ----- | :-----: | -------------------------------------- |
| `email`    | metin |   ✅    | en fazla 255 karakter                  |
| `password` | metin |   ✅    | en fazla 1000 karakter                 |
| `code`     | metin |         | en az 6 karakter, en fazla 32 karakter |

**İstek**

```http
POST /api/v1/auth/login
Content-Type: application/json

{
  "email": "ayse@example.com",
  "password": "Parola123"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "q3Zr8tX0...",
    "user": {
      "id": "3bd3a1a615",
      "name": "Ayşe Yılmaz",
      "email": "ayse@example.com",
      "role": "manager"
    }
  }
}
```

**Hatalar:** `401 INVALID_CREDENTIALS`, `401 INVALID_TWO_FACTOR_CODE`, `429 RATE_LIMITED`

#### Oturumu yenile

`POST /auth/refresh` · Herkese açık · Başarılı: `200`

Her yenileme token'ı **bir kez** kullanılır; dönen yeni çifti saklayın.

Gövde:

| Alan           | Tür   | Zorunlu | Kural                 |
| -------------- | ----- | :-----: | --------------------- |
| `refreshToken` | metin |   ✅    | en fazla 255 karakter |

**İstek**

```http
POST /api/v1/auth/refresh
Content-Type: application/json

{
  "refreshToken": "q3Zr8tX0..."
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "q3Zr8tX0...",
    "user": {
      "id": "3bd3a1a615",
      "name": "Ayşe Yılmaz",
      "email": "ayse@example.com",
      "role": "manager"
    }
  }
}
```

**Hatalar:** `401 REFRESH_TOKEN_INVALID`

#### Çıkış

`POST /auth/logout` · Herkese açık · Başarılı: `204`

Token geçersiz olsa da 204 döner. İstemci kendi sakladığı oturumu da silmelidir.

Gövde:

| Alan           | Tür   | Zorunlu | Kural                 |
| -------------- | ----- | :-----: | --------------------- |
| `refreshToken` | metin |   ✅    | en fazla 255 karakter |

**İstek**

```http
POST /api/v1/auth/logout
Content-Type: application/json

{
  "refreshToken": "q3Zr8tX0..."
}
```

**Yanıt**

`204`, gövde yok.

#### Şifre değiştir

`PUT /auth/password` · Giriş gerekli · Başarılı: `200`

Diğer tüm oturumlar kapanır ve eski token'lar anında düşer. Dönen yeni oturumu saklayın.

Gövde:

| Alan          | Tür   | Zorunlu | Kural                  |
| ------------- | ----- | :-----: | ---------------------- |
| `oldPassword` | metin |   ✅    | en fazla 1000 karakter |
| `newPassword` | metin |   ✅    | en az 8 karakter       |

**İstek**

```http
PUT /api/v1/auth/password
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "oldPassword": "Parola123",
  "newPassword": "YeniParola1"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "q3Zr8tX0...",
    "user": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com",
      "role": "user"
    }
  }
}
```

**Hatalar:** `400 WRONG_PASSWORD`, `429 RATE_LIMITED`

#### Şifremi unuttum

`POST /auth/forgot-password` · Herkese açık · Başarılı: `202`

Adres kayıtlı olmasa da aynı yanıt döner. Bağlantı 30 dakika geçerlidir: `<istemci>/reset-password?token=...`

Gövde:

| Alan    | Tür   | Zorunlu | Kural                 |
| ------- | ----- | :-----: | --------------------- |
| `email` | metin |   ✅    | en fazla 255 karakter |

**İstek**

```http
POST /api/v1/auth/forgot-password
Content-Type: application/json

{
  "email": "can@example.com"
}
```

**Yanıt**

```json
{
  "success": true,
  "message": "Adres uygunsa kısa süre içinde bir e-posta alacaksınız."
}
```

**Hatalar:** `503 MAIL_NOT_CONFIGURED`, `429 RATE_LIMITED`

#### Yeni şifre belirle

`POST /auth/reset-password` · Herkese açık · Başarılı: `204`

`token` adresteki parametredir. Oturum açmaz; kullanıcıyı giriş sayfasına yönlendirin.

Gövde:

| Alan          | Tür   | Zorunlu | Kural                  |
| ------------- | ----- | :-----: | ---------------------- |
| `token`       | metin |   ✅    | en fazla 2000 karakter |
| `newPassword` | metin |   ✅    | en az 8 karakter       |

**İstek**

```http
POST /api/v1/auth/reset-password
Content-Type: application/json

{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "newPassword": "YeniParola2"
}
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `400 LINK_INVALID`

#### İki adımlı giriş: kurulum

`POST /auth/2fa/setup` · Giriş gerekli · Başarılı: `200`

`otpauthUrl` QR kod olarak, `secret` elle giriş için gösterilir. Bu adım henüz korumayı açmaz.

Gövde:

| Alan       | Tür   | Zorunlu | Kural                  |
| ---------- | ----- | :-----: | ---------------------- |
| `password` | metin |   ✅    | en fazla 1000 karakter |

**İstek**

```http
POST /api/v1/auth/2fa/setup
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "password": "Parola123"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "secret": "WB75ZNOHGFZ22ORF3R42HD637KPTRF4N",
    "otpauthUrl": "otpauth://totp/TaskFlow%3Aayse%40example.com?secret=WB75ZNOHGFZ22ORF3R42HD637KPTRF4N&issuer=TaskFlow"
  }
}
```

**Hatalar:** `400 WRONG_PASSWORD`, `409 TWO_FACTOR_ALREADY_ENABLED`, `429 RATE_LIMITED`

#### İki adımlı giriş: aç

`POST /auth/2fa/enable` · Giriş gerekli · Başarılı: `200`

Kurtarma kodları **yalnızca bu yanıtta** görünür; kullanıcıya kaydettirin. Her biri bir kez kullanılır. Dönen yeni oturumu saklayın.

Gövde:

| Alan   | Tür   | Zorunlu | Kural                                  |
| ------ | ----- | :-----: | -------------------------------------- |
| `code` | metin |   ✅    | en az 6 karakter, en fazla 32 karakter |

**İstek**

```http
POST /api/v1/auth/2fa/enable
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "code": "319526"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "recoveryCodes": [
      "e57e2a357085f4c5",
      "8855eb39de0a88cb",
      "2e2c564e287a19c4",
      "061523f0665e9e68",
      "47019e90a75470ca",
      "65c83246874af6bd",
      "176676a7f73fc8ad",
      "e09a76101e84dc25"
    ],
    "accessToken": "eyJhbGciOiJIUzI1NiIs...",
    "refreshToken": "q3Zr8tX0...",
    "user": {
      "id": "3bd3a1a615",
      "name": "Ayşe Yılmaz",
      "email": "ayse@example.com",
      "role": "manager"
    }
  }
}
```

**Hatalar:** `400 INVALID_TWO_FACTOR_CODE`, `400 TWO_FACTOR_NOT_SET_UP`, `409 TWO_FACTOR_ALREADY_ENABLED`, `429 RATE_LIMITED`

#### İki adımlı giriş: kapat

`POST /auth/2fa/disable` · Giriş gerekli · Başarılı: `204`

Gövde:

| Alan       | Tür   | Zorunlu | Kural                                  |
| ---------- | ----- | :-----: | -------------------------------------- |
| `password` | metin |   ✅    | en fazla 1000 karakter                 |
| `code`     | metin |   ✅    | en az 6 karakter, en fazla 32 karakter |

**İstek**

```http
POST /api/v1/auth/2fa/disable
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "password": "Parola123",
  "code": "e57e2a357085f4c5"
}
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `400 WRONG_PASSWORD`, `400 INVALID_TWO_FACTOR_CODE`, `400 TWO_FACTOR_NOT_ENABLED`, `429 RATE_LIMITED`

### 7.2 Davetler

#### Davet oluştur

`POST /invitations` · **Yönetici** · Başarılı: `201`

`token` yalnızca sunucuda e-posta kapalıysa döner; o zaman bağlantıyı (`<istemci>/register?token=...`) yönetici kendisi iletir. E-posta açıksa davet postayla gider ve `token` alanı gelmez. Aynı adrese yeni davet eskisinin yerine geçer. Davet 7 gün geçerlidir.

Gövde:

| Alan    | Tür               | Zorunlu | Kural                 |
| ------- | ----------------- | :-----: | --------------------- |
| `email` | metin             |   ✅    | en fazla 255 karakter |
| `role`  | `manager`, `user` |         | varsayılan `user`     |

**İstek**

```http
POST /api/v1/invitations
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "email": "elif@example.com",
  "role": "user"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": 5,
    "email": "elif@example.com",
    "role": "user",
    "expiresAt": "2026-12-26T18:31:11.660Z",
    "token": "kT9vPq2L..."
  }
}
```

**Hatalar:** `409 EMAIL_TAKEN`, `503 MAIL_FAILED`

#### Bekleyen davetler

`GET /invitations` · **Yönetici** · Başarılı: `200`

Sorgu parametreleri:

| Alan        | Tür                  | Zorunlu | Kural                                     |
| ----------- | -------------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı             |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı             |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`, `email` |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc`        |         | varsayılan `desc`                         |

**İstek**

```http
GET /api/v1/invitations?page=1&limit=10
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": 5,
      "email": "elif@example.com",
      "role": "user",
      "invitedBy": "3bd3a1a615",
      "expiresAt": "2026-12-26T18:31:11.000Z",
      "createdAt": "2026-12-19T18:31:11.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

#### Daveti iptal et

`DELETE /invitations/:id` · **Yönetici** · Başarılı: `204`

**İstek**

```http
DELETE /api/v1/invitations/5
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `404 INVITATION_NOT_FOUND`

### 7.3 Kullanıcılar

#### Giriş yapan kullanıcı

`GET /users/me` · Giriş gerekli · Başarılı: `200`

`totpEnabledAt` doluysa iki adımlı giriş açıktır.

**İstek**

```http
GET /api/v1/users/me
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "3bd3a1a615",
    "name": "Ayşe Yılmaz",
    "email": "ayse@example.com",
    "role": "manager",
    "totpEnabledAt": null,
    "createdAt": "2026-12-19T18:31:11.000Z"
  }
}
```

#### Kullanıcıları listele

`GET /users` · **Yönetici** · Başarılı: `200`

`search` ad ve e-postada arar. Atama ve üye ekleme seçicileri için bunu kullanın.

Sorgu parametreleri:

| Alan        | Tür                          | Zorunlu | Kural                                     |
| ----------- | ---------------------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı                     |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı                     |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`, `name`, `email` |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc`                |         | varsayılan `desc`                         |
| `role`      | `manager`, `user`            |         |                                           |
| `search`    | metin                        |         | en fazla 255 karakter                     |

**İstek**

```http
GET /api/v1/users?search=mehmet
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com",
      "role": "user",
      "totpEnabledAt": null,
      "createdAt": "2026-12-19T18:31:11.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

#### Rol değiştir

`PATCH /users/:id` · **Yönetici** · Başarılı: `200`

Kendi rolünüz değiştirilemez. Değişiklik o kullanıcıda hemen geçerli olur.

Gövde:

| Alan   | Tür               | Zorunlu | Kural |
| ------ | ----------------- | :-----: | ----- |
| `role` | `manager`, `user` |   ✅    |       |

**İstek**

```http
PATCH /api/v1/users/5ed89d0bc0
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "role": "manager"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "5ed89d0bc0",
    "name": "Mehmet Demir",
    "email": "mehmet@example.com",
    "role": "manager",
    "totpEnabledAt": null,
    "createdAt": "2026-12-19T18:31:11.000Z"
  }
}
```

**Hatalar:** `403 FORBIDDEN`, `404 USER_NOT_FOUND`

#### Kullanıcının iki adımlı girişini sıfırla

`DELETE /users/:id/2fa` · **Yönetici** · Başarılı: `204`

Telefonunu ve kurtarma kodlarını kaybeden kullanıcı için. Kendiniz için kullanılamaz.

**İstek**

```http
DELETE /api/v1/users/5ed89d0bc0/2fa
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `403 FORBIDDEN`, `404 USER_NOT_FOUND`

#### Kullanıcıyı sil

`DELETE /users/:id` · **Yönetici** · Başarılı: `204`

Kalıcıdır. Kullanıcının projesi varsa (silinmişler dahil) 409 döner ve `details` bu projeleri (`id`, `name`, `deletedAt`) listeler; önce devredilmeleri gerekir. Görevleri kalır, atanan kişi boşalır.

**İstek**

```http
DELETE /api/v1/users/c9c027f777
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `409 USER_OWNS_PROJECTS`, `403 FORBIDDEN`, `404 USER_NOT_FOUND`

### 7.4 Projeler

#### Proje oluştur

`POST /projects` · **Yönetici** · Başarılı: `201`

Gövde:

| Alan          | Tür                                          | Zorunlu | Kural                   |
| ------------- | -------------------------------------------- | :-----: | ----------------------- |
| `name`        | metin                                        |   ✅    | en fazla 255 karakter   |
| `description` | metin \| null                                |         | en fazla 10000 karakter |
| `status`      | `active`, `completed`, `archived`, `pending` |         |                         |

**İstek**

```http
POST /api/v1/projects
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "Mobil Uygulama",
  "description": "iOS ve Android sürümü"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "bc086cbb5a",
    "name": "Mobil Uygulama",
    "description": "iOS ve Android sürümü",
    "status": "active",
    "ownerId": "3bd3a1a615",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.000Z",
    "deletedAt": null,
    "version": 0
  }
}
```

#### Projeleri listele

`GET /projects` · Giriş gerekli · Başarılı: `200`

Sahibi, üyesi veya görevlisi olduğunuz projeler. `search` ad ve açıklamada arar. `deleted=true` yalnızca sahibi olduğunuz silinmiş projeleri verir.

Sorgu parametreleri:

| Alan        | Tür                                          | Zorunlu | Kural                                     |
| ----------- | -------------------------------------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı                                     |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı                                     |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`, `updatedAt`, `name`, `status`   |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc`                                |         | varsayılan `desc`                         |
| `status`    | `active`, `completed`, `archived`, `pending` |         |                                           |
| `ownerId`   | metin                                        |         | en fazla 10 karakter                      |
| `search`    | metin                                        |         | en fazla 255 karakter                     |
| `deleted`   | `true`, `false`                              |         |                                           |

**İstek**

```http
GET /api/v1/projects?status=active&sortBy=name&sortOrder=asc
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama",
      "description": "iOS ve Android sürümü",
      "status": "active",
      "ownerId": "3bd3a1a615",
      "createdAt": "2026-12-19T18:31:11.000Z",
      "updatedAt": "2026-12-19T18:31:11.000Z",
      "deletedAt": null,
      "version": 0
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

#### Proje detayı

`GET /projects/:id` · Giriş gerekli · Başarılı: `200`

**İstek**

```http
GET /api/v1/projects/bc086cbb5a
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "bc086cbb5a",
    "name": "Mobil Uygulama",
    "description": "iOS ve Android sürümü",
    "status": "active",
    "ownerId": "3bd3a1a615",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.000Z",
    "deletedAt": null,
    "version": 0,
    "Owner": {
      "id": "3bd3a1a615",
      "name": "Ayşe Yılmaz",
      "email": "ayse@example.com"
    }
  }
}
```

**Hatalar:** `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Projeyi güncelle

`PATCH /projects/:id` · **Yönetici** · Başarılı: `200`

Yalnızca sahibi. Değişen alanları ve son okuduğunuz `version` değerini gönderin.

Gövde:

| Alan          | Tür                                          | Zorunlu | Kural                   |
| ------------- | -------------------------------------------- | :-----: | ----------------------- |
| `name`        | metin                                        |         | en fazla 255 karakter   |
| `description` | metin \| null                                |         | en fazla 10000 karakter |
| `status`      | `active`, `completed`, `archived`, `pending` |         |                         |
| `version`     | tam sayı                                     |   ✅    |                         |

**İstek**

```http
PATCH /api/v1/projects/bc086cbb5a
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "version": 0,
  "name": "Mobil Uygulama v2"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "bc086cbb5a",
    "name": "Mobil Uygulama v2",
    "description": "iOS ve Android sürümü",
    "status": "active",
    "ownerId": "3bd3a1a615",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.688Z",
    "deletedAt": null,
    "version": 1
  }
}
```

**Hatalar:** `409 VERSION_CONFLICT`, `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Üye ekle

`POST /projects/:id/members` · **Yönetici** · Başarılı: `201`

Yalnızca sahibi.

Gövde:

| Alan     | Tür   | Zorunlu | Kural                |
| -------- | ----- | :-----: | -------------------- |
| `userId` | metin |   ✅    | en fazla 10 karakter |

**İstek**

```http
POST /api/v1/projects/bc086cbb5a/members
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "userId": "5ed89d0bc0"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "projectId": "bc086cbb5a",
    "userId": "5ed89d0bc0",
    "createdAt": "2026-12-19T18:31:11.691Z"
  }
}
```

**Hatalar:** `409 CONFLICT`, `400 RELATED_NOT_FOUND`, `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Üyeleri listele

`GET /projects/:id/members` · Giriş gerekli · Başarılı: `200`

Sayfalama yoktur. Proje sahibi listeye kendiliğinden girmez (`Owner`, proje detayındadır).

**İstek**

```http
GET /api/v1/projects/bc086cbb5a/members
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "projectId": "bc086cbb5a",
      "userId": "5ed89d0bc0",
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir",
        "email": "mehmet@example.com"
      }
    }
  ]
}
```

**Hatalar:** `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

### 7.5 Görevler

#### Görev oluştur

`POST /tasks` · **Yönetici** · Başarılı: `201`

Yalnızca proje sahibi. Atanan kişinin proje üyesi olması gerekmez.

Gövde:

| Alan          | Tür                                                | Zorunlu | Kural                                     |
| ------------- | -------------------------------------------------- | :-----: | ----------------------------------------- |
| `title`       | metin                                              |   ✅    | en fazla 255 karakter                     |
| `projectId`   | metin                                              |   ✅    | en fazla 10 karakter                      |
| `description` | metin \| null                                      |         | en fazla 10000 karakter                   |
| `status`      | `pending`, `in-progress`, `completed`, `cancelled` |         |                                           |
| `priority`    | `low`, `medium`, `high`, `urgent`                  |         |                                           |
| `assigneeId`  | metin \| null                                      |         | en fazla 10 karakter                      |
| `dueDate`     | tarih (`YYYY-AA-GG`) \| null                       |         |                                           |
| `tags`        | metin[]                                            |         | en fazla 20 öğe, öğe en fazla 50 karakter |

**İstek**

```http
POST /api/v1/tasks
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "title": "Giriş ekranını tasarla",
  "projectId": "bc086cbb5a",
  "assigneeId": "5ed89d0bc0",
  "priority": "high",
  "dueDate": "2026-12-26",
  "tags": [
    "tasarım",
    "acil"
  ]
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "2b7560ae5c",
    "title": "Giriş ekranını tasarla",
    "description": null,
    "status": "pending",
    "priority": "high",
    "tags": ["tasarım", "acil"],
    "projectId": "bc086cbb5a",
    "assigneeId": "5ed89d0bc0",
    "dueDate": "2026-12-26",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.000Z",
    "deletedAt": null,
    "version": 0,
    "Project": {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama v2",
      "ownerId": "3bd3a1a615"
    },
    "Assignee": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com"
    }
  }
}
```

**Hatalar:** `400 RELATED_NOT_FOUND`, `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Görevleri listele

`GET /tasks` · Giriş gerekli · Başarılı: `200`

Görebildiğiniz tüm görevler. `search` başlık ve açıklamada arar; `tag` birebir eşleşir; `overdue=true` gecikenleri, `deleted=true` sahibi olduğunuz projelerin silinmiş görevlerini verir.

Sorgu parametreleri:

| Alan         | Tür                                                                | Zorunlu | Kural                                     |
| ------------ | ------------------------------------------------------------------ | :-----: | ----------------------------------------- |
| `page`       | tam sayı                                                           |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`      | tam sayı                                                           |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`     | `createdAt`, `updatedAt`, `title`, `status`, `priority`, `dueDate` |         | varsayılan `createdAt`                    |
| `sortOrder`  | `asc`, `desc`                                                      |         | varsayılan `desc`                         |
| `status`     | `pending`, `in-progress`, `completed`, `cancelled`                 |         |                                           |
| `priority`   | `low`, `medium`, `high`, `urgent`                                  |         |                                           |
| `projectId`  | metin                                                              |         | en fazla 10 karakter                      |
| `assigneeId` | metin                                                              |         | en fazla 10 karakter                      |
| `tag`        | metin                                                              |         | en fazla 50 karakter                      |
| `overdue`    | `true`, `false`                                                    |         |                                           |
| `search`     | metin                                                              |         | en fazla 255 karakter                     |
| `deleted`    | `true`, `false`                                                    |         |                                           |

**İstek**

```http
GET /api/v1/tasks?projectId=bc086cbb5a&tag=acil&sortBy=dueDate&sortOrder=asc
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "2b7560ae5c",
      "title": "Giriş ekranını tasarla",
      "description": null,
      "status": "pending",
      "priority": "high",
      "tags": ["tasarım", "acil"],
      "projectId": "bc086cbb5a",
      "assigneeId": "5ed89d0bc0",
      "dueDate": "2026-12-26",
      "createdAt": "2026-12-19T18:31:11.000Z",
      "updatedAt": "2026-12-19T18:31:11.000Z",
      "deletedAt": null,
      "version": 0,
      "Project": {
        "id": "bc086cbb5a",
        "name": "Mobil Uygulama v2",
        "ownerId": "3bd3a1a615"
      },
      "Assignee": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir",
        "email": "mehmet@example.com"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

#### Görev detayı

`GET /tasks/:id` · Giriş gerekli · Başarılı: `200`

**İstek**

```http
GET /api/v1/tasks/2b7560ae5c
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "2b7560ae5c",
    "title": "Giriş ekranını tasarla",
    "description": null,
    "status": "pending",
    "priority": "high",
    "tags": ["tasarım", "acil"],
    "projectId": "bc086cbb5a",
    "assigneeId": "5ed89d0bc0",
    "dueDate": "2026-12-26",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.000Z",
    "deletedAt": null,
    "version": 0,
    "Project": {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama v2",
      "ownerId": "3bd3a1a615"
    },
    "Assignee": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com"
    }
  }
}
```

**Hatalar:** `403 FORBIDDEN`, `404 TASK_NOT_FOUND`

#### Görevi güncelle

`PATCH /tasks/:id` · Giriş gerekli · Başarılı: `200`

Proje sahibi tüm alanları, atanan kişi yalnızca `status` alanını değiştirebilir. `version` her durumda gerekir. `assigneeId`, `dueDate` ve `description` için `null` alanı boşaltır. `tags` listenin tamamını değiştirir.

Gövde:

| Alan          | Tür                                                | Zorunlu | Kural                                     |
| ------------- | -------------------------------------------------- | :-----: | ----------------------------------------- |
| `title`       | metin                                              |         | en fazla 255 karakter                     |
| `projectId`   | metin                                              |         | en fazla 10 karakter                      |
| `description` | metin \| null                                      |         | en fazla 10000 karakter                   |
| `status`      | `pending`, `in-progress`, `completed`, `cancelled` |         |                                           |
| `priority`    | `low`, `medium`, `high`, `urgent`                  |         |                                           |
| `assigneeId`  | metin \| null                                      |         | en fazla 10 karakter                      |
| `dueDate`     | tarih (`YYYY-AA-GG`) \| null                       |         |                                           |
| `tags`        | metin[]                                            |         | en fazla 20 öğe, öğe en fazla 50 karakter |
| `version`     | tam sayı                                           |   ✅    |                                           |

**İstek**

```http
PATCH /api/v1/tasks/2b7560ae5c
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "version": 0,
  "status": "in-progress"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "2b7560ae5c",
    "title": "Giriş ekranını tasarla",
    "description": null,
    "status": "in-progress",
    "priority": "high",
    "tags": ["tasarım", "acil"],
    "projectId": "bc086cbb5a",
    "assigneeId": "5ed89d0bc0",
    "dueDate": "2026-12-26",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.000Z",
    "deletedAt": null,
    "version": 1,
    "Project": {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama v2",
      "ownerId": "3bd3a1a615"
    },
    "Assignee": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com"
    }
  }
}
```

**Hatalar:** `409 VERSION_CONFLICT`, `400 RELATED_NOT_FOUND`, `403 FORBIDDEN`, `404 TASK_NOT_FOUND`

Çakışma yanıtı (`409`); `details[0].current` güncel sürümdür, nadiren `details` gelmeyebilir:

```json
{
  "success": false,
  "code": "VERSION_CONFLICT",
  "message": "Kayıt siz düzenlerken değişti. Yenileyip tekrar deneyin.",
  "details": [
    {
      "field": "version",
      "current": 1
    }
  ]
}
```

#### Görevi sil

`DELETE /tasks/:id` · **Yönetici** · Başarılı: `204`

Yalnızca proje sahibi. Geri alınabilir; varsayılan ayarda 90 gün sonra kalıcı silinir.

**İstek**

```http
DELETE /api/v1/tasks/2b7560ae5c
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `403 FORBIDDEN`, `404 TASK_NOT_FOUND`

#### Silinen görevi geri al

`POST /tasks/:id/restore` · **Yönetici** · Başarılı: `200`

Görevin projesi silinmişse önce proje geri alınmalıdır (aksi halde 404).

**İstek**

```http
POST /api/v1/tasks/2b7560ae5c/restore
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "2b7560ae5c",
    "title": "Giriş ekranını tasarla",
    "description": null,
    "status": "in-progress",
    "priority": "high",
    "tags": ["tasarım", "acil"],
    "projectId": "bc086cbb5a",
    "assigneeId": "5ed89d0bc0",
    "dueDate": "2026-12-26",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.715Z",
    "deletedAt": null,
    "version": 3,
    "Project": {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama v2",
      "ownerId": "3bd3a1a615"
    },
    "Assignee": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir",
      "email": "mehmet@example.com"
    }
  }
}
```

**Hatalar:** `403 FORBIDDEN`, `404 TASK_NOT_FOUND`

### 7.6 Yorumlar, dosyalar ve geçmiş

Görevi görebilen herkes bu uçları kullanabilir. Göreve erişim yoksa `403 FORBIDDEN`, görev yoksa `404 TASK_NOT_FOUND` döner.

#### Yorum ekle

`POST /tasks/:id/comments` · Giriş gerekli · Başarılı: `201`

Gövde:

| Alan   | Tür   | Zorunlu | Kural                   |
| ------ | ----- | :-----: | ----------------------- |
| `body` | metin |   ✅    | en fazla 10000 karakter |

**İstek**

```http
POST /api/v1/tasks/2b7560ae5c/comments
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "body": "İlk taslak hazır."
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "86bf7ac813",
    "taskId": "2b7560ae5c",
    "userId": "5ed89d0bc0",
    "body": "İlk taslak hazır.",
    "createdAt": "2026-12-19T18:31:11.719Z"
  }
}
```

#### Yorumları listele

`GET /tasks/:id/comments` · Giriş gerekli · Başarılı: `200`

Hesabı silinen yazarda `userId` ve `User` `null` olur.

Sorgu parametreleri:

| Alan        | Tür           | Zorunlu | Kural                                     |
| ----------- | ------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı      |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı      |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`   |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc` |         | varsayılan `desc`                         |

**İstek**

```http
GET /api/v1/tasks/2b7560ae5c/comments?sortOrder=asc
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "86bf7ac813",
      "taskId": "2b7560ae5c",
      "userId": "5ed89d0bc0",
      "body": "İlk taslak hazır.",
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

#### Kendi yorumunu sil

`DELETE /tasks/:id/comments/:commentId` · Giriş gerekli · Başarılı: `204`

Geri alınamaz.

**İstek**

```http
DELETE /api/v1/tasks/2b7560ae5c/comments/86bf7ac813
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `403 FORBIDDEN`, `404 COMMENT_NOT_FOUND`

#### Dosya ekle

`POST /tasks/:id/attachments` · Giriş gerekli · Başarılı: `201`

Gövde dosyanın kendisidir (**`multipart/form-data` değil**). En fazla 10 MB, görev başına 20 dosya. Adda `/`, `\` ve kontrol karakteri olamaz.

Sorgu parametreleri:

| Alan   | Tür   | Zorunlu | Kural                 |
| ------ | ----- | :-----: | --------------------- |
| `name` | metin |   ✅    | en fazla 255 karakter |

**İstek**

```http
POST /api/v1/tasks/2b7560ae5c/attachments?name=taslak.pdf
Authorization: Bearer <accessToken>
Content-Type: application/octet-stream

<dosyanın kendisi>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "e21eacc1a3",
    "taskId": "2b7560ae5c",
    "userId": "5ed89d0bc0",
    "name": "taslak.pdf",
    "size": 15,
    "createdAt": "2026-12-19T18:31:11.000Z",
    "User": {
      "id": "5ed89d0bc0",
      "name": "Mehmet Demir"
    }
  }
}
```

**Hatalar:** `400 FILE_REQUIRED`, `409 TOO_MANY_FILES`, `413 PAYLOAD_TOO_LARGE`

#### Dosyaları listele

`GET /tasks/:id/attachments` · Giriş gerekli · Başarılı: `200`

Sayfalama yoktur. `size` bayt cinsindendir.

**İstek**

```http
GET /api/v1/tasks/2b7560ae5c/attachments
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "e21eacc1a3",
      "taskId": "2b7560ae5c",
      "userId": "5ed89d0bc0",
      "name": "taslak.pdf",
      "size": 15,
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir"
      }
    }
  ]
}
```

#### Dosyayı indir

`GET /tasks/:id/attachments/:attachmentId` · Giriş gerekli · Başarılı: `200`

Token başlıkla gittiği için düz `<a href>` çalışmaz; [Blob olarak indirin](#dosya-yükleme-ve-indirme).

**İstek**

```http
GET /api/v1/tasks/2b7560ae5c/attachments/e21eacc1a3
Authorization: Bearer <accessToken>
```

**Yanıt**

```http
200 OK
content-type: application/octet-stream
content-disposition: attachment; filename=taslak.pdf
content-length: 15

<dosyanın kendisi>
```

**Hatalar:** `404 ATTACHMENT_NOT_FOUND`

#### Dosyayı sil

`DELETE /tasks/:id/attachments/:attachmentId` · Giriş gerekli · Başarılı: `204`

Yükleyen kişi veya proje sahibi. Geri alınamaz.

**İstek**

```http
DELETE /api/v1/tasks/2b7560ae5c/attachments/e21eacc1a3
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `403 FORBIDDEN`, `404 ATTACHMENT_NOT_FOUND`

#### Değişiklik geçmişi

`GET /tasks/:id/history` · Giriş gerekli · Başarılı: `200`

`action`: `created`, `updated`, `deleted`, `restored`, `attachment_added`, `attachment_removed`. `changes` yalnızca değişen alanları taşır, yoksa `null`.

Sorgu parametreleri:

| Alan        | Tür           | Zorunlu | Kural                                     |
| ----------- | ------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı      |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı      |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`   |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc` |         | varsayılan `desc`                         |

**İstek**

```http
GET /api/v1/tasks/2b7560ae5c/history?limit=10
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": 8,
      "taskId": "2b7560ae5c",
      "userId": "3bd3a1a615",
      "action": "attachment_removed",
      "changes": {
        "attachment": {
          "to": null,
          "from": "taslak.pdf"
        }
      },
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "3bd3a1a615",
        "name": "Ayşe Yılmaz"
      }
    },
    {
      "id": 7,
      "taskId": "2b7560ae5c",
      "userId": "5ed89d0bc0",
      "action": "attachment_added",
      "changes": {
        "attachment": {
          "to": "taslak.pdf",
          "from": null
        }
      },
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir"
      }
    },
    {
      "id": 6,
      "taskId": "2b7560ae5c",
      "userId": "3bd3a1a615",
      "action": "restored",
      "changes": null,
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "3bd3a1a615",
        "name": "Ayşe Yılmaz"
      }
    },
    {
      "id": 5,
      "taskId": "2b7560ae5c",
      "userId": "3bd3a1a615",
      "action": "deleted",
      "changes": null,
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "3bd3a1a615",
        "name": "Ayşe Yılmaz"
      }
    },
    {
      "id": 4,
      "taskId": "2b7560ae5c",
      "userId": "5ed89d0bc0",
      "action": "updated",
      "changes": {
        "status": {
          "to": "in-progress",
          "from": "pending"
        }
      },
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "5ed89d0bc0",
        "name": "Mehmet Demir"
      }
    },
    {
      "id": 1,
      "taskId": "2b7560ae5c",
      "userId": "3bd3a1a615",
      "action": "created",
      "changes": null,
      "createdAt": "2026-12-19T18:31:11.000Z",
      "User": {
        "id": "3bd3a1a615",
        "name": "Ayşe Yılmaz"
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 6,
    "totalPages": 1
  }
}
```

### 7.7 Özet

#### Görev sayıları

`GET /summary` · Giriş gerekli · Başarılı: `200`

Yalnızca görebildiğiniz görevler sayılır.

**İstek**

```http
GET /api/v1/summary
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "total": 3,
    "overdue": 1,
    "byStatus": {
      "pending": 1,
      "in-progress": 1,
      "completed": 1,
      "cancelled": 0
    }
  }
}
```

#### Proje ilerlemesi

`GET /summary/projects` · Giriş gerekli · Başarılı: `200`

`progress` yüzdedir (0-100). İptal edilen görevler `total` ve `progress` hesabına girmez.

Sorgu parametreleri:

| Alan        | Tür                                          | Zorunlu | Kural                                     |
| ----------- | -------------------------------------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı                                     |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı                                     |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`, `updatedAt`, `name`, `status`   |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc`                                |         | varsayılan `desc`                         |
| `status`    | `active`, `completed`, `archived`, `pending` |         |                                           |
| `ownerId`   | metin                                        |         | en fazla 10 karakter                      |
| `search`    | metin                                        |         | en fazla 255 karakter                     |

**İstek**

```http
GET /api/v1/summary/projects
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": "bc086cbb5a",
      "name": "Mobil Uygulama v2",
      "status": "active",
      "total": 3,
      "completed": 1,
      "overdue": 1,
      "progress": 33
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

### 7.8 Proje yaşam döngüsü

Yalnızca proje sahibinin yapabildiği işlemler.

#### Üyeyi çıkar

`DELETE /projects/:id/members/:userId` · **Yönetici** · Başarılı: `204`

Kişiye atanmış görev varsa o görevi görmeye devam eder.

**İstek**

```http
DELETE /api/v1/projects/bc086cbb5a/members/5ed89d0bc0
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `404 MEMBER_NOT_FOUND`, `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Projeyi sil

`DELETE /projects/:id` · **Yönetici** · Başarılı: `204`

Görevleri de gizlenir. Geri alınabilir; varsayılan ayarda 90 gün sonra kalıcı silinir.

**İstek**

```http
DELETE /api/v1/projects/bc086cbb5a
Authorization: Bearer <accessToken>
```

**Yanıt**

`204`, gövde yok.

**Hatalar:** `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Silinen projeyi geri al

`POST /projects/:id/restore` · **Yönetici** · Başarılı: `200`

**İstek**

```http
POST /api/v1/projects/bc086cbb5a/restore
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "bc086cbb5a",
    "name": "Mobil Uygulama v2",
    "description": "iOS ve Android sürümü",
    "status": "active",
    "ownerId": "3bd3a1a615",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.744Z",
    "deletedAt": null,
    "version": 3
  }
}
```

**Hatalar:** `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

#### Projeyi devret

`POST /projects/:id/transfer` · **Yönetici** · Başarılı: `200`

Yeni sahip yönetici olmalı. Eski sahip, üye veya görevli değilse projeyi artık göremez. Sahibi artık yönetici olmayan projeyi herhangi bir yönetici devredebilir.

Gövde:

| Alan      | Tür   | Zorunlu | Kural                |
| --------- | ----- | :-----: | -------------------- |
| `ownerId` | metin |   ✅    | en fazla 10 karakter |

**İstek**

```http
POST /api/v1/projects/bc086cbb5a/transfer
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "ownerId": "f7633af49d"
}
```

**Yanıt**

```json
{
  "success": true,
  "data": {
    "id": "bc086cbb5a",
    "name": "Mobil Uygulama v2",
    "description": "iOS ve Android sürümü",
    "status": "active",
    "ownerId": "f7633af49d",
    "createdAt": "2026-12-19T18:31:11.000Z",
    "updatedAt": "2026-12-19T18:31:11.746Z",
    "deletedAt": null,
    "version": 4
  }
}
```

**Hatalar:** `400 OWNER_MUST_BE_MANAGER`, `403 FORBIDDEN`, `404 PROJECT_NOT_FOUND`

### 7.9 Yönetim kaydı

#### Kayıtları listele

`GET /audit-logs` · **Yönetici** · Başarılı: `200`

`action` değerleri: `user.registered`, `user.role_changed`, `user.deleted`, `invitation.created`, `invitation.revoked`, `two_factor.enabled`, `two_factor.disabled`, `two_factor.reset`, `project.created`, `project.updated`, `project.deleted`, `project.restored`, `project.transferred`, `project.member_added`, `project.member_removed`, `purge.completed`. Sunucunun veya komut satırının yaptığı işlemlerde `actorId` ve `actorEmail` `null` olur.

Sorgu parametreleri:

| Alan        | Tür           | Zorunlu | Kural                                     |
| ----------- | ------------- | :-----: | ----------------------------------------- |
| `page`      | tam sayı      |         | en az 1, en fazla 1000000, varsayılan `1` |
| `limit`     | tam sayı      |         | en az 1, en fazla 100, varsayılan `10`    |
| `sortBy`    | `createdAt`   |         | varsayılan `createdAt`                    |
| `sortOrder` | `asc`, `desc` |         | varsayılan `desc`                         |
| `action`    | metin         |         | en fazla 50 karakter                      |
| `actorId`   | metin         |         | en fazla 10 karakter                      |
| `targetId`  | metin         |         | en fazla 20 karakter                      |

**İstek**

```http
GET /api/v1/audit-logs?action=project.transferred
Authorization: Bearer <accessToken>
```

**Yanıt**

```json
{
  "success": true,
  "data": [
    {
      "id": 23,
      "actorId": "3bd3a1a615",
      "actorEmail": "ayse@example.com",
      "action": "project.transferred",
      "targetId": "bc086cbb5a",
      "details": {
        "to": "f7633af49d",
        "from": "3bd3a1a615"
      },
      "createdAt": "2026-12-19T18:31:11.000Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "totalItems": 1,
    "totalPages": 1
  }
}
```
