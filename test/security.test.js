process.env.JWT_SECRET = 'test-secret';
const { test, afterEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { User, Project } = require('../src/context/context');
const { authenticateToken } = require('../src/middlewares/Authentication');
const { validateRequiredFields } = require('../src/middlewares/validator');
const { signToken, passwordStamp } = require('../src/utils/jwt');
const { parsePagination, parseOrder } = require('../src/utils/query');
const TaskService = require('../src/services/TaskService');
const ProjectService = require('../src/services/ProjectService');
const UserService = require('../src/services/UserService');

afterEach(() => mock.restoreAll());

const run = async (middleware, req) => {
  const result = { status: null, nextCalled: false, req };
  const res = {
    status(code) {
      result.status = code;
      return this;
    },
    json() {
      return this;
    },
  };
  await middleware(req, res, () => {
    result.nextCalled = true;
  });
  return result;
};

const authenticate = (dbUser) => {
  mock.method(User, 'findByPk', async () => dbUser);
  const token = signToken({ id: 'u1', role: 'manager', pwd: passwordStamp('hash') });
  return run(authenticateToken, { headers: { authorization: `Bearer ${token}` } });
};

test("silinen kullanıcının token'ı reddedilir", async () => {
  const result = await authenticate(null);
  assert.equal(result.status, 401);
  assert.equal(result.nextCalled, false);
});

test('şifre değişince eski token reddedilir', async () => {
  assert.equal((await authenticate({ id: 'u1', role: 'manager', password: 'yeni' })).status, 401);
});

test("rol token'dan değil veritabanından okunur", async () => {
  const result = await authenticate({ id: 'u1', role: 'user', password: 'hash' });
  assert.equal(result.nextCalled, true);
  assert.deepEqual(result.req.user, { id: 'u1', role: 'user' });
});

test('projesi olan kullanıcı silinmez', async () => {
  mock.method(Project, 'count', async () => 1);
  const repository = { findById: async () => ({ id: 'u2' }), delete: mock.fn() };
  await assert.rejects(new UserService(repository).deleteUser('u1', 'u2'), { statusCode: 409 });
  assert.equal(repository.delete.mock.callCount(), 0);
});

const taskService = () =>
  new TaskService({
    findById: async () => ({ id: 't1', projectId: 'p1', assigneeId: 'worker', Project: { ownerId: 'owner' } }),
    update: async (id, data) => data,
  });

test('atanan kişi görevin sadece durumunu değiştirebilir', async () => {
  assert.deepEqual(await taskService().updateTask('t1', { status: 'completed' }, 'worker'), { status: 'completed' });
  await assert.rejects(taskService().updateTask('t1', { status: 'completed', title: 'x' }, 'worker'), {
    statusCode: 403,
  });
});

test('ilgisiz kullanıcı göreve erişemez', async () => {
  await assert.rejects(taskService().getTaskById('t1', 'stranger'), { statusCode: 403 });
});

test('görev başkasının projesine taşınamaz, id yazılamaz', async () => {
  mock.method(Project, 'findByPk', async () => ({ ownerId: 'other' }));
  await assert.rejects(taskService().updateTask('t1', { projectId: 'p2' }, 'owner'), { statusCode: 403 });
  assert.deepEqual(await taskService().updateTask('t1', { id: 'x', title: 'y' }, 'owner'), { title: 'y' });
});

test('proje güncellemesi ownerId ve id yazamaz', async () => {
  const service = new ProjectService({
    findById: async () => ({ ownerId: 'owner' }),
    update: async (id, data) => data,
  });
  assert.deepEqual(await service.updateProject('p1', { name: 'n', ownerId: 'x', id: 'y' }, 'owner'), { name: 'n' });
});

test('zorunlu alanlar metin olmalı, gövde eksikse 400 döner', async () => {
  const middleware = validateRequiredFields(['email']);
  for (const body of [undefined, {}, { email: ' ' }, { email: 1 }, { email: ['a@x.com'] }]) {
    assert.equal((await run(middleware, { body })).status, 400);
  }
  assert.equal((await run(middleware, { body: { email: 'a@x.com' } })).nextCalled, true);
});

test('sayfalama ve sıralama sınırlanır', () => {
  assert.deepEqual(parsePagination({ page: '-1', limit: '999999999' }), { page: 1, limit: 100, offset: 0 });
  assert.deepEqual(parsePagination({}), { page: 1, limit: 10, offset: 0 });
  assert.deepEqual(parseOrder({ sortBy: 'nope', sortOrder: ['a'] }, Project), [['createdAt', 'DESC']]);
  assert.deepEqual(parseOrder({ sortBy: 'name', sortOrder: 'asc' }, Project), [['name', 'ASC']]);
});
