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
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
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
    assert.equal(body.role, 'user');
    tokens[name] = body.token;
    ids[name] = (await User.findOne({ where: { email: `${name}@example.com` } })).id;
  }
  await User.update({ role: 'manager' }, { where: { id: [ids.manager, ids.manager2] } });

  const createProject = async (name, token) =>
    (await api('POST', '/projects/create', { token, body: { name, id: 'forged', ownerId: ids.stranger } })).body.data;
  project = await createProject('Proje', tokens.manager);
  otherProject = await createProject('Diğer', tokens.manager2);
  task = (
    await api('POST', '/tasks/create', {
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
  assert.equal((await api('POST', '/projects/create', { token: tokens.worker, body: { name: 'x' } })).status, 403);
  assert.equal((await api('GET', '/projects/get-all')).status, 401);
});

test('herkes sadece ilgili olduğu proje ve görevleri görür', async () => {
  for (const [name, count] of [
    ['manager', 1],
    ['manager2', 0],
    ['worker', 1],
    ['stranger', 0],
  ]) {
    const { body } = await api('GET', '/tasks/get-all?search=Görev&sortBy=title', { token: tokens[name] });
    assert.equal(body.data.pagination.totalItems, count, name);
  }
  assert.equal((await api('GET', '/projects/get-all', { token: tokens.worker })).body.data.totalItems, 1);
  assert.equal((await api('GET', '/projects/get-all', { token: tokens.stranger })).body.data.totalItems, 0);
  assert.equal((await api('GET', `/projects/get/${project.id}`, { token: tokens.stranger })).status, 403);
  assert.equal((await api('GET', `/tasks/get/${task.id}`, { token: tokens.stranger })).status, 403);
});

test('görev güncelleme yetkileri', async () => {
  const update = (token, body) => api('PUT', `/tasks/update/${task.id}`, { token, body });

  assert.equal((await update(tokens.worker, { title: 'x' })).status, 403);
  assert.equal((await update(tokens.worker, { status: 'completed' })).body.data.status, 'completed');
  assert.equal((await update(tokens.manager, { projectId: otherProject.id })).status, 403);
  assert.equal((await update(tokens.manager, { status: 'gecersiz' })).status, 400);
  assert.equal((await update(tokens.manager, { assigneeId: 'yok' })).status, 400);
});

test('şifre değişince eski token düşer, dönen token çalışır', async () => {
  const { status, body } = await api('PUT', '/auth/change-password', {
    token: tokens.stranger,
    body: { oldPassword: PASSWORD, newPassword: 'password2' },
  });
  assert.equal(status, 200);
  assert.equal((await api('GET', '/tasks/get-all', { token: tokens.stranger })).status, 401);
  assert.equal((await api('GET', '/tasks/get-all', { token: body.token })).status, 200);
});

test('projesi olan kullanıcı silinmez, veritabanı da engeller', async () => {
  const path = `/users/delete-user/${ids.manager2}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 409);
  await assert.rejects(User.destroy({ where: { id: ids.manager2 } }), { name: 'SequelizeForeignKeyConstraintError' });
});

test('rolü alınan yönetici yetkisini hemen kaybeder', async () => {
  const change = (token, userId) => api('PUT', '/users/change-user-role', { token, body: { userId, newRole: 'user' } });
  assert.equal((await change(tokens.manager, ids.manager2)).status, 200);
  assert.equal((await change(tokens.manager2, ids.manager)).status, 403);
});

test('silinen çalışanın oturumu düşer, görevi kalır', async () => {
  const path = `/users/delete-user/${ids.worker}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 200);
  assert.equal((await api('GET', '/tasks/get-all', { token: tokens.worker })).status, 401);
  assert.equal((await Task.findByPk(task.id)).assigneeId, null);
});

test('proje silinince görevleri de silinir', async () => {
  assert.equal((await api('DELETE', `/projects/delete/${project.id}`, { token: tokens.manager })).status, 200);
  assert.equal(await Task.count(), 0);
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
