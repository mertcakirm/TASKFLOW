const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { db } = require('../src/config/env');
const app = require('../src/app');
const { sequelize, User, Task } = require('../src/context/context');
const mailer = require('../src/utils/mailer');
const migrator = require('../src/context/migrator');

const PASSWORD = 'password1';
const tokens = {};
const ids = {};
let server;
let project;
let otherProject;
let task;

const api = async (method, path, { token, body } = {}) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text && JSON.parse(text) };
};

const register = (name, overrides = {}) =>
  api('POST', '/auth/register', { body: { email: `${name}@example.com`, password: PASSWORD, name, ...overrides } });

before(async () => {
  // Bu testler veritabanını siler: yanlışlıkla gerçek veritabanında çalışmasın
  assert.match(db.name, /^\w+_test$/, 'Test veritabanının adı _test ile bitmeli');

  const connection = await mysql.createConnection({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
  });
  await connection.query(`DROP DATABASE IF EXISTS \`${db.name}\``);
  await connection.query(`CREATE DATABASE \`${db.name}\``);
  await connection.end();
  await migrator.up();

  server = app.listen(0);
  for (const name of ['manager', 'manager2', 'worker', 'stranger']) {
    const { status, body } = await register(name);
    assert.equal(status, 201);
    assert.equal(body.data.user.role, 'user');
    tokens[name] = body.data.accessToken;
    ids[name] = body.data.user.id;
  }
  await User.update({ role: 'manager' }, { where: { id: [ids.manager, ids.manager2] } });

  const createProject = async (name, token) =>
    (await api('POST', '/projects', { token, body: { name, id: 'forged', ownerId: ids.stranger } })).body.data;
  project = await createProject('Proje', tokens.manager);
  otherProject = await createProject('Diğer', tokens.manager2);
  task = (
    await api('POST', '/tasks', {
      token: tokens.manager,
      body: { title: 'Görev', projectId: project.id, assigneeId: ids.worker },
    })
  ).body.data;
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await sequelize.close();
});

test('migration tabloları modellerle aynı sütunlara sahip', async () => {
  for (const model of Object.values(sequelize.models)) {
    const table = await sequelize.getQueryInterface().describeTable(model.getTableName());
    assert.deepEqual(Object.keys(table).sort(), Object.keys(model.rawAttributes).sort());
  }
});

test('kayıt: tekrar eden ve geçersiz bilgiler reddedilir', async () => {
  assert.equal((await register('worker')).status, 409);
  assert.equal((await register('short', { password: '123' })).status, 400);
  assert.equal((await register('bad', { email: 'gecersiz' })).status, 400);
});

test('id ve ownerId istekten yazılamaz', () => {
  assert.notEqual(project.id, 'forged');
  assert.equal(project.ownerId, ids.manager);
});

test('çalışan proje oluşturamaz, token olmadan erişilemez', async () => {
  assert.equal((await api('POST', '/projects', { token: tokens.worker, body: { name: 'x' } })).status, 403);
  assert.equal((await api('GET', '/projects')).status, 401);
});

test('herkes sadece ilgili olduğu proje ve görevleri görür', async () => {
  for (const [name, count] of [
    ['manager', 1],
    ['manager2', 0],
    ['worker', 1],
    ['stranger', 0],
  ]) {
    const { body } = await api('GET', '/tasks?search=Görev&sortBy=title', { token: tokens[name] });
    assert.equal(body.pagination.totalItems, count, name);
  }
  assert.equal((await api('GET', '/projects', { token: tokens.worker })).body.pagination.totalItems, 1);
  assert.equal((await api('GET', '/projects', { token: tokens.stranger })).body.pagination.totalItems, 0);
  assert.equal((await api('GET', `/projects/${project.id}`, { token: tokens.stranger })).status, 403);
  assert.equal((await api('GET', `/tasks/${task.id}`, { token: tokens.stranger })).status, 403);
});

test('görev güncelleme yetkileri', async () => {
  const update = (token, body) => api('PATCH', `/tasks/${task.id}`, { token, body });

  assert.equal((await update(tokens.worker, { title: 'x' })).status, 403);
  assert.equal((await update(tokens.worker, { status: 'completed' })).body.data.status, 'completed');
  assert.equal((await update(tokens.manager, { projectId: otherProject.id })).status, 403);
  assert.equal((await update(tokens.manager, { status: 'gecersiz' })).status, 400);
  assert.equal((await update(tokens.manager, { assigneeId: 'yok' })).status, 400);
});

test('kullanıcı listesi yöneticiye açık, şifre sızmaz', async () => {
  const list = await api('GET', '/users?search=work', { token: tokens.manager });
  assert.equal(list.body.data[0].id, ids.worker);
  assert.equal(list.body.data[0].password, undefined);
  assert.equal((await api('GET', '/users', { token: tokens.worker })).status, 403);

  const me = await api('GET', '/users/me', { token: tokens.worker });
  assert.equal(me.body.data.email, 'worker@example.com');
  assert.equal(me.body.data.password, undefined);
});

test('proje üyesi görevleri görür ve yorum yapar ama güncelleyemez', async () => {
  const members = `/projects/${project.id}/members`;
  const asStranger = { token: tokens.stranger };

  assert.equal((await api('POST', members, { ...asStranger, body: { userId: ids.stranger } })).status, 403);
  assert.equal((await api('POST', `/tasks/${task.id}/comments`, { ...asStranger, body: { body: 'x' } })).status, 403);

  const add = () => api('POST', members, { token: tokens.manager, body: { userId: ids.stranger } });
  assert.equal((await add()).status, 201);
  assert.equal((await add()).status, 409);

  assert.equal((await api('GET', '/tasks', asStranger)).body.pagination.totalItems, 1);
  assert.equal((await api('GET', '/projects', asStranger)).body.pagination.totalItems, 1);
  assert.equal((await api('PATCH', `/tasks/${task.id}`, { ...asStranger, body: { status: 'pending' } })).status, 403);

  const comment = await api('POST', `/tasks/${task.id}/comments`, { ...asStranger, body: { body: 'Merhaba' } });
  assert.equal(comment.status, 201);
  const commentPath = `/tasks/${task.id}/comments/${comment.body.data.id}`;
  assert.equal((await api('DELETE', commentPath, { token: tokens.worker })).status, 403);
  const comments = await api('GET', `/tasks/${task.id}/comments`, { token: tokens.worker });
  assert.equal(comments.body.data[0].User.name, 'stranger');
  assert.equal((await api('DELETE', commentPath, asStranger)).status, 204);

  assert.equal((await api('DELETE', `${members}/${ids.stranger}`, { token: tokens.manager })).status, 204);
  assert.equal((await api('GET', '/tasks', asStranger)).body.pagination.totalItems, 0);
});

test('görev geçmişi sadece gerçek değişiklikleri kaydeder', async () => {
  const update = (body) => api('PATCH', `/tasks/${task.id}`, { token: tokens.manager, body });
  assert.equal((await update({ dueDate: '2027-02-30' })).status, 400);
  assert.equal((await update({ dueDate: '2027-01-15' })).body.data.dueDate, '2027-01-15');
  await update({ dueDate: '2027-01-15' });

  const { body } = await api('GET', `/tasks/${task.id}/history?sortOrder=asc`, { token: tokens.worker });
  assert.deepEqual(
    body.data.map((entry) => [entry.action, entry.changes, entry.User.name]),
    [
      ['created', null, 'manager'],
      ['updated', { status: { from: 'pending', to: 'completed' } }, 'worker'],
      ['updated', { dueDate: { from: null, to: '2027-01-15' } }, 'manager'],
    ],
  );
});

test('silinen görev ve proje geri alınabilir', async () => {
  const token = tokens.manager;
  const total = async (path) => (await api('GET', path, { token })).body.pagination.totalItems;

  for (const path of ['/tasks', '/projects']) {
    const item = `${path}/${path === '/tasks' ? task.id : project.id}`;
    assert.equal((await api('DELETE', item, { token })).status, 204);
    assert.equal((await api('GET', item, { token })).status, 404);
    assert.equal(await total('/tasks'), 0);
    assert.equal(await total(`${path}?deleted=true`), 1);
    assert.equal((await api('POST', `${item}/restore`, { token: tokens.manager2 })).status, 403);
    assert.equal((await api('POST', `${item}/restore`, { token })).status, 200);
    assert.equal(await total('/tasks'), 1);
    assert.equal(await total(`${path}?deleted=true`), 0);
  }
});

test("yenileme token'ı tek kullanımlıktır, tekrar kullanılırsa oturum kapanır", async () => {
  const login = async () =>
    (await api('POST', '/auth/login', { body: { email: 'manager2@example.com', password: PASSWORD } })).body.data;
  const refresh = (refreshToken) => api('POST', '/auth/refresh', { body: { refreshToken } });

  const first = await login();
  const second = await refresh(first.refreshToken);
  assert.equal(second.status, 200);
  assert.equal((await api('GET', '/users/me', { token: second.body.data.accessToken })).status, 200);
  assert.equal((await refresh(first.refreshToken)).status, 401);
  assert.equal((await refresh(second.body.data.refreshToken)).status, 401);

  const raced = await login();
  const results = await Promise.all([refresh(raced.refreshToken), refresh(raced.refreshToken)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 401]);

  const session = await login();
  assert.equal((await api('POST', '/auth/logout', { body: { refreshToken: session.refreshToken } })).status, 204);
  assert.equal((await refresh(session.refreshToken)).status, 401);
  assert.equal((await api('GET', '/users/me', { token: session.refreshToken })).status, 401);
});

test('e-posta doğrulama ve şifre sıfırlama', async (t) => {
  const forgot = (email) => api('POST', '/auth/forgot-password', { body: { email } });
  assert.equal((await forgot('worker@example.com')).body.code, 'MAIL_NOT_CONFIGURED');

  const sent = [];
  mailer.enabled = true;
  t.after(() => (mailer.enabled = false));
  t.mock.method(mailer, 'send', async (message) => sent.push(message));
  const lastToken = () => sent.at(-1).text.match(/token=(\S+)/)[1];
  const email = 'mail@example.com';
  const login = (password) => api('POST', '/auth/login', { body: { email, password } });

  const registered = await register('mail');
  assert.equal(registered.status, 201);
  assert.equal(registered.body.data.accessToken, undefined);
  assert.equal((await login(PASSWORD)).body.code, 'EMAIL_NOT_VERIFIED');

  const verifyToken = lastToken();
  assert.equal((await api('GET', '/users/me', { token: verifyToken })).status, 401);
  assert.equal((await api('POST', '/auth/verify-email', { body: { token: verifyToken } })).status, 204);
  const session = (await login(PASSWORD)).body.data;

  const unknown = await forgot('yok@example.com');
  const known = await forgot(email);
  assert.deepEqual(unknown, known);
  assert.equal(sent.length, 2);

  const resetToken = lastToken();
  assert.equal((await api('GET', '/users/me', { token: resetToken })).status, 401);
  const reset = (token) => api('POST', '/auth/reset-password', { body: { token, newPassword: 'password3' } });
  assert.equal((await reset(verifyToken)).status, 400);
  assert.equal((await reset(resetToken)).status, 204);
  assert.equal((await reset(resetToken)).status, 400);
  assert.equal((await api('GET', '/users/me', { token: session.accessToken })).status, 401);
  assert.equal((await api('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } })).status, 401);
  assert.equal((await login('password3')).status, 200);
});

test('şifre değişince eski token düşer, dönen token çalışır', async () => {
  const { status, body } = await api('PUT', '/auth/password', {
    token: tokens.stranger,
    body: { oldPassword: PASSWORD, newPassword: 'password2' },
  });
  assert.equal(status, 200);
  assert.equal((await api('GET', '/tasks', { token: tokens.stranger })).status, 401);
  assert.equal((await api('GET', '/tasks', { token: body.data.accessToken })).status, 200);
});

test('ayrılan yöneticinin projeleri devredilir, sonra hesabı silinir', async () => {
  const asManager = { token: tokens.manager };
  const user = `/users/${ids.manager2}`;
  const transfer = (ownerId) =>
    api('POST', `/projects/${otherProject.id}/transfer`, { ...asManager, body: { ownerId } });

  const blocked = await api('DELETE', user, asManager);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.details[0].id, otherProject.id);
  await assert.rejects(User.destroy({ where: { id: ids.manager2 } }), { name: 'SequelizeForeignKeyConstraintError' });

  assert.equal((await transfer(ids.manager)).status, 403);
  assert.equal((await api('PATCH', user, { ...asManager, body: { role: 'user' } })).status, 200);
  const revenge = await api('PATCH', `/users/${ids.manager}`, { token: tokens.manager2, body: { role: 'user' } });
  assert.equal(revenge.status, 403);

  assert.equal((await transfer(ids.worker)).body.code, 'OWNER_MUST_BE_MANAGER');
  assert.equal((await transfer(ids.manager)).body.data.ownerId, ids.manager);
  assert.equal((await api('DELETE', user, asManager)).status, 204);
});

test('silinen çalışanın oturumu düşer, görevi kalır', async () => {
  const path = `/users/${ids.worker}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 204);
  assert.equal((await api('GET', '/tasks', { token: tokens.worker })).status, 401);
  assert.equal((await Task.findByPk(task.id)).assigneeId, null);
});

test('hatalı istekler sabit kod ve alan ayrıntısı döner', async () => {
  const token = tokens.manager;
  const invalid = await api('POST', '/projects', { token, body: { name: ' ' } });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.code, 'VALIDATION_ERROR');
  assert.equal(invalid.body.details[0].field, 'name');

  for (const query of ['limit=-1', 'limit=101', 'page=0', 'sortBy=password', 'sortBy=title&sortBy=id', 'status=x']) {
    assert.equal((await api('GET', `/tasks?${query}`, { token })).status, 400, query);
  }
  assert.equal((await api('POST', '/auth/login')).status, 400);
  assert.equal((await api('GET', '/yok')).body.code, 'ROUTE_NOT_FOUND');
});

test('sağlık ucu, istek kimliği ve güvenlik başlıkları', async () => {
  const url = `http://127.0.0.1:${server.address().port}/health`;
  const response = await fetch(url, { headers: { 'X-Request-Id': 'abc-1' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-request-id'), 'abc-1');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const forged = await fetch(url, { headers: { 'X-Request-Id': 'a b' } });
  assert.match(forged.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
});

test('OpenAPI dokümanı uçları ve şemaları içerir', async () => {
  const origin = `http://127.0.0.1:${server.address().port}`;
  const spec = await (await fetch(`${origin}/openapi.json`)).json();
  const create = spec.paths['/api/v1/tasks'].post;
  assert.deepEqual(create.requestBody.content['application/json'].schema.required, ['title', 'projectId']);
  assert.ok(spec.paths['/api/v1/tasks/{id}'].patch);
  assert.equal((await fetch(`${origin}/docs/`)).status, 200);
});

test('art arda hatalı giriş denemeleri sınırlanır', async () => {
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    const body = { email: 'manager@example.com', password: 'yanlis' };
    statuses.push((await api('POST', '/auth/login', { body })).status);
  }
  assert.equal(statuses[0], 401);
  assert.equal(statuses.at(-1), 429);
});
