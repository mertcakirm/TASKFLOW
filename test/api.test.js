const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mysql = require('mysql2/promise');
const { db } = require('../src/config/env');
const app = require('../src/app');
const { sequelize, User, Project, Task } = require('../src/context/context');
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
    tokens[name] = body.data.token;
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
  for (const model of [User, Project, Task]) {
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

test('şifre değişince eski token düşer, dönen token çalışır', async () => {
  const { status, body } = await api('PUT', '/auth/password', {
    token: tokens.stranger,
    body: { oldPassword: PASSWORD, newPassword: 'password2' },
  });
  assert.equal(status, 200);
  assert.equal((await api('GET', '/tasks', { token: tokens.stranger })).status, 401);
  assert.equal((await api('GET', '/tasks', { token: body.data.token })).status, 200);
});

test('projesi olan kullanıcı silinmez, veritabanı da engeller', async () => {
  const path = `/users/${ids.manager2}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 409);
  await assert.rejects(User.destroy({ where: { id: ids.manager2 } }), { name: 'SequelizeForeignKeyConstraintError' });
});

test('rolü alınan yönetici yetkisini hemen kaybeder', async () => {
  const change = (token, userId) => api('PATCH', `/users/${userId}`, { token, body: { role: 'user' } });
  assert.equal((await change(tokens.manager, ids.manager2)).status, 200);
  assert.equal((await change(tokens.manager2, ids.manager)).status, 403);
});

test('silinen çalışanın oturumu düşer, görevi kalır', async () => {
  const path = `/users/${ids.worker}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 204);
  assert.equal((await api('GET', '/tasks', { token: tokens.worker })).status, 401);
  assert.equal((await Task.findByPk(task.id)).assigneeId, null);
});

test('proje silinince görevleri de silinir', async () => {
  assert.equal((await api('DELETE', `/projects/${project.id}`, { token: tokens.manager })).status, 204);
  assert.equal(await Task.count(), 0);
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
