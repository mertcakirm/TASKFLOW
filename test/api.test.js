const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const app = require('../src/app');
const { sequelize, Invitation, Project, User, Task } = require('../src/context/context');
const mailer = require('../src/utils/mailer');
const { operations } = require('../src/routes/createRouter');
const { today } = require('../src/utils/overdue');
const migrator = require('../src/context/migrator');
const InvitationService = require('../src/services/InvitationService');
const SessionService = require('../src/services/SessionService');
const { purge } = require('../src/services/PurgeService');
const { codeAt, currentStep } = require('../src/utils/totp');

const { db } = env;

const PASSWORD = 'password1';
const tokens = {};
const ids = {};
let server;
let project;
let otherProject;
let task;

// Her başarılı yanıt, dokümandaki şemayla birebir aynı olmalı
const documented = new Set();
const assertDocumented = (method, path, { status, body }) => {
  const pathname = `/api/v1${path.split('?')[0]}`;
  const operation = operations.find(
    (candidate) =>
      candidate.method === method.toLowerCase() &&
      new RegExp(`^${candidate.path.replace(/\/$/, '').replace(/:\w+/g, '[^/]+')}$`).test(pathname),
  );
  assert.equal(status, operation.status, `${method} ${path}`);
  documented.add(operation);
  if (status === 204) return;
  const { error } = operation.response.safeParse(body);
  assert.equal(error, undefined, `${method} ${path}: ${error?.message}`);
};

const api = async (method, path, { token, body, ip } = {}) => {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(ip && { 'X-Forwarded-For': ip }),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  const result = { status: response.status, body: text && JSON.parse(text) };
  if (response.ok) assertDocumented(method, path, result);
  return result;
};

// Güncel sürümle günceller
const patchTask = async (token, body) => {
  const { version } = await Task.findByPk(task.id);
  return api('PATCH', `/tasks/${task.id}`, { token, body: { version, ...body } });
};

const register = (token, name, password = PASSWORD) =>
  api('POST', '/auth/register', { body: { token, password, name } });

const createUser = async (name, role = 'manager') => {
  const user = await User.create({
    name,
    email: `${name}@example.com`,
    role,
    password: await bcrypt.hash(PASSWORD, 4),
  });
  return { id: user.id, token: (await new SessionService().create(user)).accessToken };
};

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
    const role = name.startsWith('manager') ? 'manager' : 'user';
    const invitation = await new InvitationService().issue({ email: `${name}@example.com`, role }, null);
    const { status, body } = await register(invitation.token, name);
    assert.equal(status, 201);
    assert.equal(body.data.user.role, role);
    tokens[name] = body.data.accessToken;
    ids[name] = body.data.user.id;
  }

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

test('kayıt sadece geçerli ve tek kullanımlık davetle olur', async () => {
  const asManager = { token: tokens.manager };
  const invite = (body, options = asManager) => api('POST', '/invitations', { ...options, body });
  const pending = async () => (await api('GET', '/invitations', asManager)).body;

  assert.equal((await invite({ email: 'x@example.com' }, { token: tokens.worker })).status, 403);
  assert.equal((await invite({ email: 'gecersiz' })).status, 400);
  assert.equal((await invite({ email: 'worker@example.com' })).status, 409);
  assert.equal((await register('uydurma', 'x')).body.code, 'INVITATION_INVALID');

  const replaced = (await invite({ email: 'new@example.com' })).body.data;
  const invitation = (await invite({ email: 'new@example.com' })).body.data;
  assert.equal((await pending()).pagination.totalItems, 1);
  assert.equal((await pending()).data[0].tokenHash, undefined);
  assert.equal((await register(replaced.token, 'x')).status, 400);

  assert.equal((await register(invitation.token, 'x', '123')).status, 400);
  const raced = await Promise.all([register(invitation.token, 'new'), register(invitation.token, 'new')]);
  assert.deepEqual(raced.map((result) => result.status).sort(), [201, 400]);
  assert.equal((await pending()).pagination.totalItems, 0);

  const revoked = (await invite({ email: 'revoked@example.com' })).body.data;
  assert.equal((await api('DELETE', `/invitations/${revoked.id}`, asManager)).status, 204);
  assert.equal((await pending()).pagination.totalItems, 0);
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
  const update = patchTask;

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
  const listed = (await api('GET', members, { token: tokens.manager })).body.data;
  assert.deepEqual(
    listed.map((member) => member.User.name),
    ['stranger'],
  );

  assert.equal((await api('GET', '/tasks', asStranger)).body.pagination.totalItems, 1);
  assert.equal((await api('GET', '/projects', asStranger)).body.pagination.totalItems, 1);
  assert.equal((await patchTask(tokens.stranger, { status: 'pending' })).status, 403);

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
  const update = (body) => patchTask(tokens.manager, body);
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

test('davet ve şifre sıfırlama e-postaları', async (t) => {
  const forgot = (email) => api('POST', '/auth/forgot-password', { body: { email } });
  assert.equal((await forgot('worker@example.com')).body.code, 'MAIL_NOT_CONFIGURED');

  const sent = [];
  mailer.enabled = true;
  t.after(() => (mailer.enabled = false));
  const send = t.mock.method(mailer, 'send', async (message) => sent.push(message));
  const email = 'new@example.com';
  const login = (password) => api('POST', '/auth/login', { body: { email, password } });

  const invite = () => api('POST', '/invitations', { token: tokens.manager, body: { email: 'mail@example.com' } });
  const invited = await invite();
  assert.equal(invited.status, 201);
  assert.equal(invited.body.data.token, undefined);
  assert.match(sent[0].text, /register\?token=\S+/);
  send.mock.mockImplementationOnce(async () => Promise.reject(new Error('smtp')));
  assert.equal((await invite()).body.code, 'MAIL_FAILED');

  const session = (await login(PASSWORD)).body.data;
  const unknown = await forgot('yok@example.com');
  const known = await forgot(email);
  assert.deepEqual(unknown, known);
  assert.equal(sent.length, 2);

  const resetToken = sent.at(-1).text.match(/token=(\S+)/)[1];
  assert.equal((await api('GET', '/users/me', { token: resetToken })).status, 401);
  const reset = (token) => api('POST', '/auth/reset-password', { body: { token, newPassword: 'password3' } });
  assert.equal((await reset(session.accessToken)).status, 400);
  assert.equal((await reset(resetToken)).status, 204);
  assert.equal((await reset(resetToken)).status, 400);
  assert.equal((await api('GET', '/users/me', { token: session.accessToken })).status, 401);
  assert.equal((await api('POST', '/auth/refresh', { body: { refreshToken: session.refreshToken } })).status, 401);
  assert.equal((await login('password3')).status, 200);
});

test('eski sürümle veya eşzamanlı yapılan güncelleme reddedilir', async () => {
  for (const [path, token, field] of [
    [`/tasks/${task.id}`, tokens.manager, 'title'],
    [`/projects/${project.id}`, tokens.manager, 'name'],
  ]) {
    const { version, [field]: original } = (await api('GET', path, { token })).body.data;
    const save = (value) => api('PATCH', path, { token, body: { version, [field]: value } });

    assert.equal((await api('PATCH', path, { token, body: { [field]: 'x' } })).status, 400);
    const raced = await Promise.all([save('A'), save('B')]);
    assert.deepEqual(raced.map((result) => result.status).sort(), [200, 409]);

    const stale = await save('C');
    assert.equal(stale.body.code, 'VERSION_CONFLICT');
    const current = stale.body.details[0].current;
    assert.equal(current, version + 1);
    const restored = await api('PATCH', path, { token, body: { version: current, [field]: original } });
    assert.equal(restored.status, 200);
  }
});

test('TOTP, RFC 6238 örnekleriyle aynı kodu üretir', () => {
  const secret = Buffer.from('12345678901234567890');
  assert.equal(codeAt(secret, Math.floor(59 / 30)), '287082');
  assert.equal(codeAt(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(codeAt(secret, Math.floor(20000000000 / 30)), '353130');
});

test('iki adımlı giriş', async () => {
  const email = 'manager@example.com';
  const login = (code) => api('POST', '/auth/login', { body: { email, password: PASSWORD, code }, ip: '10.1.0.1' });
  const twoFactor = (action, body) =>
    api('POST', `/auth/2fa/${action}`, { token: tokens.manager, body, ip: '10.1.0.2' });

  env.requireManager2fa = true;
  assert.equal((await api('GET', '/users', { token: tokens.manager })).body.code, 'TWO_FACTOR_SETUP_REQUIRED');

  assert.equal((await twoFactor('setup', { password: 'yanlis' })).status, 400);
  const { secret: base32, otpauthUrl } = (await twoFactor('setup', { password: PASSWORD })).body.data;
  assert.match(otpauthUrl, /^otpauth:\/\/totp\/TaskFlow%3Amanager%40example.com\?secret=/);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...base32].map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const step = currentStep();

  assert.equal((await twoFactor('enable', { code: codeAt(secret, step + 5) })).status, 400);
  assert.equal((await login()).body.data.twoFactorRequired, undefined);
  const enabled = await twoFactor('enable', { code: codeAt(secret, step) });
  assert.equal(enabled.status, 200);
  const [recoveryCode] = enabled.body.data.recoveryCodes;
  assert.equal((await api('GET', '/users', { token: tokens.manager })).status, 200);
  env.requireManager2fa = false;

  const passwordOnly = await login();
  assert.deepEqual(passwordOnly.body.data, { twoFactorRequired: true });
  assert.equal((await login(codeAt(secret, step))).status, 401, 'kullanılmış kod');
  const next = codeAt(secret, step + 1);
  const raced = await Promise.all([login(next), login(next)]);
  assert.deepEqual(raced.map((result) => result.status).sort(), [200, 401]);

  const second = enabled.body.data.recoveryCodes[1];
  assert.equal((await login(recoveryCode)).status, 200);
  assert.equal((await login(recoveryCode)).status, 401);

  const stored = await User.findByPk(ids.manager);
  assert.ok(!stored.totpSecret.includes(base32));
  const reset = (id, token) => api('DELETE', `/users/${id}/2fa`, { token });
  assert.equal((await reset(ids.manager, tokens.manager)).status, 403);
  assert.equal((await reset(ids.manager, tokens.worker)).status, 403);
  assert.equal((await twoFactor('disable', { password: PASSWORD, code: 'yanlis-kod' })).status, 400);
  assert.equal((await twoFactor('disable', { password: PASSWORD, code: second })).status, 204);
  assert.ok((await login()).body.data.accessToken);
});

test('farklı IP adreslerinden tek hesaba deneme sınırlanır', async () => {
  const attempt = (email, i) => api('POST', '/auth/login', { body: { email, password: 'yanlis' }, ip: `10.2.0.${i}` });
  const statuses = [];
  for (let i = 1; i <= 21; i++)
    statuses.push((await attempt(i % 2 ? 'hedef@example.com' : 'HEDEF@example.com', i)).status);
  assert.deepEqual([...new Set(statuses.slice(0, 20))], [401]);
  assert.equal(statuses[20], 429);
  assert.equal((await attempt('baska@example.com', 22)).status, 401);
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
  const backdoor = { token: tokens.manager2, body: { email: 'geri@example.com', role: 'manager' } };
  assert.equal((await api('POST', '/invitations', backdoor)).status, 201);
  assert.equal((await api('PATCH', user, { ...asManager, body: { role: 'user' } })).status, 200);
  const revenge = await api('PATCH', `/users/${ids.manager}`, { token: tokens.manager2, body: { role: 'user' } });
  assert.equal(revenge.status, 403);

  assert.equal((await transfer(ids.worker)).body.code, 'OWNER_MUST_BE_MANAGER');
  assert.equal((await transfer(ids.manager)).body.data.ownerId, ids.manager);
  assert.equal((await api('DELETE', user, asManager)).status, 204);
  const pending = (await api('GET', '/invitations', asManager)).body.data;
  assert.ok(!pending.some((invitation) => invitation.email === 'geri@example.com'));

  const logs = await api('GET', `/audit-logs?targetId=${ids.manager2}&sortOrder=asc`, asManager);
  assert.deepEqual(
    logs.body.data.map((log) => [log.action, log.actorEmail]),
    [
      ['user.registered', 'manager2@example.com'],
      ['user.role_changed', 'manager@example.com'],
      ['user.deleted', 'manager@example.com'],
    ],
  );
  const transfers = await api('GET', '/audit-logs?action=project.transferred', asManager);
  assert.deepEqual(transfers.body.data[0].details, { from: ids.manager2, to: ids.manager });
  assert.equal((await api('GET', '/audit-logs', { token: tokens.worker })).status, 403);
});

test('silinen çalışanın oturumu düşer, görevi kalır', async () => {
  const path = `/users/${ids.worker}`;
  assert.equal((await api('DELETE', path, { token: tokens.manager })).status, 204);
  assert.equal((await api('GET', '/tasks', { token: tokens.worker })).status, 401);
  assert.equal((await Task.findByPk(task.id)).assigneeId, null);
});

test('süresi dolan silinmiş kayıtlar kalıcı silinir, diğerleri kalır', async () => {
  const create = async (name) => Project.create({ name, ownerId: ids.manager });
  const [expired, recent, active] = [await create('eski'), await create('yeni'), await create('aktif')];
  await Task.create({ title: 'bağlı', projectId: expired.id });
  await expired.destroy();
  await recent.destroy();
  const old = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000);
  await sequelize.query('UPDATE `Projects` SET `deletedAt` = ? WHERE `id` = ?', { replacements: [old, expired.id] });

  await purge();
  const exists = async (record) => Boolean(await Project.findByPk(record.id, { paranoid: false }));
  assert.deepEqual([await exists(expired), await exists(recent), await exists(active)], [false, true, true]);
  assert.equal(await Task.count({ where: { projectId: expired.id }, paranoid: false }), 0);

  const logs = await api('GET', '/audit-logs?action=purge.completed', { token: tokens.manager });
  assert.deepEqual(logs.body.data[0].details, { tasks: 1, projects: 1 });
});

test('aynı kullanıcının cihazları aynı anda oturum yenileyebilir', async () => {
  const { id } = await createUser('cihaz');
  const user = await User.findByPk(id);
  const sessions = [];
  for (let i = 0; i < 6; i++) sessions.push(await new SessionService().create(user));
  const results = await Promise.all(
    sessions.map(({ refreshToken }) => api('POST', '/auth/refresh', { body: { refreshToken } })),
  );
  assert.deepEqual([...new Set(results.map((result) => result.status))], [200]);
});

test('sahip, yönetici yetkisi olmadan görevleri düzenleyemez', async (t) => {
  const owner = await createUser('sahip');
  const created = await Project.create({ name: 'p', ownerId: owner.id });
  const own = await Task.create({ title: 't', projectId: created.id });
  const update = async (body) => {
    const { version } = await Task.findByPk(own.id);
    return api('PATCH', `/tasks/${own.id}`, { token: owner.token, body: { version, ...body } });
  };

  t.after(() => (env.requireManager2fa = false));
  env.requireManager2fa = true;
  assert.equal((await update({ title: 'x' })).body.code, 'TWO_FACTOR_SETUP_REQUIRED');
  env.requireManager2fa = false;
  assert.equal((await update({ title: 'x', assigneeId: owner.id.toUpperCase() })).status, 200);
  assert.equal((await Task.findByPk(own.id)).assigneeId, owner.id);

  await User.update({ role: 'user' }, { where: { id: owner.id } });
  assert.equal((await update({ title: 'y' })).status, 403);
  assert.equal((await update({ status: 'completed' })).status, 200, 'atanan kişi olarak');
  await own.reload();
  await own.update({ assigneeId: null });
  assert.equal((await update({ status: 'pending' })).status, 403);
});

test('kayıtsız adreste de şifre karşılaştırılır', async (t) => {
  const compare = t.mock.method(bcrypt, 'compare');
  const body = { email: 'kayitsiz@example.com', password: 'yanlis' };
  assert.equal((await api('POST', '/auth/login', { body, ip: '10.3.0.1' })).status, 401);
  assert.equal(compare.mock.callCount(), 1);
});

test('yöneticiler aynı anda birbirini düşüremez veya silemez', async () => {
  const requests = {
    düşürme: (actor, target) => api('PATCH', `/users/${target.id}`, { token: actor.token, body: { role: 'user' } }),
    silme: (actor, target) => api('DELETE', `/users/${target.id}`, { token: actor.token }),
  };
  for (const [name, request] of Object.entries(requests)) {
    const pair = [
      await createUser(`${name === 'silme' ? 's' : 'd'}1`),
      await createUser(`${name === 'silme' ? 's' : 'd'}2`),
    ];
    const statuses = (await Promise.all([request(...pair), request(pair[1], pair[0])])).map((result) => result.status);
    assert.equal(statuses.filter((status) => status < 300).length, 1, `${name}: ${statuses}`);
    assert.ok(!statuses.includes(500), `${name}: ${statuses}`);
    assert.equal(await User.count({ where: { id: pair.map(({ id }) => id), role: 'manager' } }), 1, name);
  }
});

test('aynı adrese eşzamanlı davetler kilitlenmez', async () => {
  const [first, second] = [await createUser('davet1'), await createUser('davet2')];
  const invite = (email, { token }) => api('POST', '/invitations', { token, body: { email } });
  for (let i = 0; i < 15; i++) {
    const email = `cift${i}@example.com`;
    const sameManager = await Promise.all(Array.from({ length: 4 }, () => invite(email, first)));
    assert.deepEqual([...new Set(sameManager.map((result) => result.status))], [201]);
    assert.equal(await Invitation.count({ where: { email } }), 1);

    const shared = `ortak${i}@example.com`;
    const twoManagers = await Promise.all([first, second, first, second].map((manager) => invite(shared, manager)));
    assert.deepEqual([...new Set(twoManagers.map((result) => result.status))], [201]);
  }
});

test('proje oluşturma ve güncelleme yönetim kaydına yazılır', async () => {
  const { token } = await createUser('kayit');
  const { id } = (await api('POST', '/projects', { token, body: { name: 'a' } })).body.data;
  const same = await api('PATCH', `/projects/${id}`, { token, body: { version: 0, name: 'a' } });
  assert.equal(same.body.data.version, 0);
  assert.equal((await api('PATCH', `/projects/${id}`, { token, body: { version: 0, name: 'b' } })).status, 200);
  const logs = (await api('GET', `/audit-logs?targetId=${id}&sortOrder=asc`, { token })).body.data;
  assert.deepEqual(
    logs.map((log) => [log.action, log.details]),
    [
      ['project.created', null],
      ['project.updated', { fields: ['name'] }],
    ],
  );
});

test('arama joker karakterleri yazıldığı gibi arar', async () => {
  const { id, token } = await createUser('arama');
  for (const name of ['100% a_b', 'a\\b', 'axb']) await Project.create({ name, ownerId: id });
  const search = async (text) =>
    (await api('GET', `/projects?deleted=false&search=${encodeURIComponent(text)}`, { token })).body.data.map(
      (found) => found.name,
    );
  assert.deepEqual(await search('%'), ['100% a_b']);
  assert.deepEqual(await search('a_b'), ['100% a_b']);
  assert.deepEqual(await search('a\\b'), ['a\\b']);
  assert.equal((await search('b')).length, 3);
});

test('bozuk kimlik ve adresler başka kayda dokunmaz, 500 dönmez', async () => {
  const { id, token } = await createUser('bozuk');
  await new InvitationService().issue({ email: 'kimlik@example.com', role: 'user' }, null);
  const invitation = await Invitation.findOne({ where: { email: 'kimlik@example.com' } });
  assert.equal((await api('DELETE', `/invitations/${invitation.id}abc`, { token })).status, 404);
  assert.ok(await Invitation.findByPk(invitation.id));
  assert.equal((await api('GET', '/tasks/%E0', { token })).status, 400);

  // JWT_SECRET değişince eski sır çözülemez
  await User.update({ totpSecret: 'A'.repeat(64) }, { where: { id } });
  const enable = await api('POST', '/auth/2fa/enable', { token, body: { code: '123456' }, ip: '10.3.0.2' });
  assert.equal(enable.body.code, 'TWO_FACTOR_NOT_SET_UP');
});

test('hatalı ayarla başlamaz, log kapalıyken de hatalar izlemeye gider', () => {
  for (const setting of [{ JWT_EXPIRES_IN: '900' }, { JWT_EXPIRES_IN: 'abc' }, { LOG_LEVEL: 'x' }]) {
    const { status, stderr } = spawnSync(process.execPath, ['-e', "require('./src/config/env')"], {
      env: { ...process.env, ...setting },
      encoding: 'utf8',
    });
    assert.equal(status, 1);
    assert.match(stderr, new RegExp(Object.keys(setting)[0]));
  }

  const script = `
    require('./src/utils/monitoring').captureError = (error) => console.log('izlendi ' + error.message);
    require('./src/utils/logger').error(new Error('hata'));`;
  for (const LOG_LEVEL of ['silent', 'fatal']) {
    const output = execFileSync(process.execPath, ['-e', script], {
      env: { ...process.env, LOG_LEVEL },
      encoding: 'utf8',
    });
    assert.equal(output, 'izlendi hata\n', LOG_LEVEL);
  }
});

const dayOffset = (days) => new Date(Date.parse(today()) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

test('özet sadece görülebilen görevleri sayar', async (t) => {
  const [owner, worker] = [await createUser('ozet'), await createUser('ozetci', 'user')];
  const summary = async ({ token }) => (await api('GET', '/summary', { token })).body.data;
  const progress = async ({ token }) => (await api('GET', '/summary/projects?sortBy=name', { token })).body.data;
  assert.deepEqual(await summary(owner), {
    total: 0,
    overdue: 0,
    byStatus: { pending: 0, 'in-progress': 0, completed: 0, cancelled: 0 },
  });
  assert.deepEqual(await progress(owner), []);

  const { id: projectId } = await Project.create({ name: 'A', ownerId: owner.id });
  const empty = await Project.create({ name: 'B', ownerId: owner.id });
  await Task.bulkCreate([
    { title: 'geciken', projectId, dueDate: dayOffset(-1), assigneeId: worker.id },
    { title: 'bugün', projectId, dueDate: dayOffset(0), status: 'in-progress' },
    { title: 'bitti', projectId, dueDate: dayOffset(-1), status: 'completed' },
    { title: 'iptal', projectId, dueDate: dayOffset(-1), status: 'cancelled' },
    { title: 'silinen', projectId, dueDate: dayOffset(-1), deletedAt: new Date() },
  ]);

  const all = await summary(owner);
  assert.deepEqual([all.total, all.overdue, all.byStatus.completed, all.byStatus.cancelled], [4, 1, 1, 1]);
  const own = { id: projectId, name: 'A', status: 'active' };
  assert.deepEqual(await progress(owner), [
    { id: empty.id, name: 'B', status: 'active', total: 0, completed: 0, overdue: 0, progress: 0 },
    { ...own, total: 3, completed: 1, overdue: 1, progress: 33 },
  ]);
  assert.equal((await summary(worker)).total, 1);
  assert.deepEqual(await progress(worker), [{ ...own, total: 1, completed: 0, overdue: 1, progress: 0 }]);

  const late = (await api('GET', '/tasks?overdue=true', { token: owner.token })).body.data;
  assert.deepEqual(
    late.map((item) => item.title),
    ['geciken'],
  );

  // İstanbul'da gün UTC'den 3 saat önce döner
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-01T21:30:00Z') });
  assert.equal(today(), '2027-01-02');
});

test('etiketler kaydedilir, filtrelenir ve geçmişe yazılır', async () => {
  const { id: ownerId, token } = await createUser('etiket');
  const { id: projectId } = await Project.create({ name: 'p', ownerId });
  const create = (body) => api('POST', '/tasks', { token, body: { title: 't', projectId, ...body } });
  assert.deepEqual((await create({})).body.data.tags, []);
  assert.equal((await create({ tags: [' '] })).status, 400);
  assert.equal((await create({ tags: 'acil' })).status, 400);
  const tagged = (await create({ tags: ['acil', ' acil ', 'ön"yüz'] })).body.data;
  assert.deepEqual(tagged.tags, ['acil', 'ön"yüz']);

  const find = async (tag) =>
    (await api('GET', `/tasks?tag=${encodeURIComponent(tag)}`, { token })).body.pagination.totalItems;
  assert.deepEqual([await find('acil'), await find('ön"yüz'), await find('aci')], [1, 1, 0]);

  const patch = async (tags) => {
    const { version } = await Task.findByPk(tagged.id);
    return (await api('PATCH', `/tasks/${tagged.id}`, { token, body: { version, tags } })).body.data;
  };
  assert.equal((await patch(['acil', 'ön"yüz'])).version, 0, 'aynı etiketler değişiklik sayılmaz');
  assert.deepEqual((await patch([])).tags, []);
  const history = (await api('GET', `/tasks/${tagged.id}/history`, { token })).body.data;
  assert.equal(history.length, 2);
  assert.deepEqual(history.find((entry) => entry.action === 'updated').changes, {
    tags: { from: ['acil', 'ön"yüz'], to: [] },
  });
});

test('dosya ekleri', async () => {
  const [owner, worker] = [await createUser('dosya'), await createUser('dosyaci', 'user')];
  const outsider = await createUser('disarida', 'user');
  const { id: projectId } = await Project.create({ name: 'p', ownerId: owner.id });
  const { id } = await Task.create({ title: 't', projectId, assigneeId: worker.id });
  const path = `/tasks/${id}/attachments`;
  const url = `http://127.0.0.1:${server.address().port}/api/v1${path}`;
  const upload = async ({ token }, name, content, type = 'application/octet-stream') => {
    const response = await fetch(`${url}?name=${encodeURIComponent(name)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': type },
      body: content,
    });
    const result = { status: response.status, body: await response.json() };
    if (response.ok) assertDocumented('POST', path, result);
    return result;
  };
  const download = ({ token }, fileId) => fetch(`${url}/${fileId}`, { headers: { Authorization: `Bearer ${token}` } });

  const html = Buffer.from('<script>alert(1)</script>\0\xff', 'latin1');
  const file = (await upload(worker, 'sayfa ğ.html', html)).body.data;
  assert.deepEqual([file.name, file.size, file.User.name], ['sayfa ğ.html', html.length, 'dosyaci']);
  const response = await download(owner, file.id);
  assert.equal(response.headers.get('content-type'), 'application/octet-stream');
  assert.match(response.headers.get('content-disposition'), /^attachment; .*filename\*=UTF-8''sayfa%20%C4%9F\.html/);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), html);
  documented.add(operations.find((operation) => operation.download));

  assert.equal((await upload(outsider, 'x', html)).status, 403);
  assert.equal((await download(outsider, file.id)).status, 403);
  const otherTask = await Task.create({ title: 'başka', projectId });
  const wrongTask = await api('DELETE', `/tasks/${otherTask.id}/attachments/${file.id}`, { token: owner.token });
  assert.equal(wrongTask.body.code, 'ATTACHMENT_NOT_FOUND');

  assert.equal((await upload(owner, '../x', html)).status, 400);
  assert.equal((await upload(owner, 'x.json', '{}', 'application/json')).body.code, 'FILE_REQUIRED');
  assert.equal((await upload(owner, 'x', '')).body.code, 'FILE_REQUIRED');
  const limit = 10 * 1024 * 1024;
  assert.equal((await upload(owner, 'büyük', Buffer.alloc(limit + 1))).body.code, 'PAYLOAD_TOO_LARGE');
  const largest = (await upload(owner, 'sınırda', Buffer.alloc(limit))).body.data;
  assert.equal(largest.size, limit);

  assert.equal((await api('DELETE', `${path}/${largest.id}`, { token: worker.token })).status, 403);
  assert.equal((await api('DELETE', `${path}/${file.id}`, { token: owner.token })).status, 204);
  const raced = await Promise.all(Array.from({ length: 22 }, (_, i) => upload(worker, `f${i}`, 'x')));
  assert.equal(raced.filter((result) => result.status === 201).length, 19);
  assert.equal(raced.filter((result) => result.body.code === 'TOO_MANY_FILES').length, 3);
  assert.equal((await api('GET', path, { token: worker.token })).body.data.length, 20);

  const history = await api('GET', `/tasks/${id}/history?limit=100`, { token: owner.token });
  assert.equal(history.body.data.filter((entry) => entry.action === 'attachment_added').length, 21);
  assert.deepEqual(history.body.data.find((entry) => entry.action === 'attachment_removed').changes, {
    attachment: { from: 'sayfa ğ.html', to: null },
  });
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
  const list = spec.paths['/api/v1/tasks'].get.responses[200].content['application/json'].schema;
  assert.deepEqual(list.required, ['success', 'data', 'pagination']);
  assert.ok(list.properties.data.items.properties.tags);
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

test('yanıt dönen her ucun şeması gerçek bir yanıtla denendi', () => {
  const missing = operations.filter((operation) => operation.status !== 204 && !documented.has(operation));
  assert.deepEqual(
    missing.map(({ method, path }) => `${method} ${path}`),
    [],
  );
});

test('örnek veriler bir kez eklenir, canlı ortama eklenmez', async () => {
  const seed = (env = {}) =>
    spawnSync(process.execPath, ['scripts/seed.js', 'manager@example.com'], {
      env: { ...process.env, ...env },
      encoding: 'utf8',
    });
  assert.match(seed({ DOMAIN: 'api.ornek.com' }).stderr, /canlı ortama/);
  const first = seed();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(await Project.count({ where: { name: 'Mobil Uygulama', ownerId: ids.manager } }), 1);
  assert.match(seed().stderr, /zaten var/);
});
