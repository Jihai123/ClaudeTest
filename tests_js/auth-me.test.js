const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('GET /auth/me uses token verification and returns only current user fields', () => {
  let getPath, middleware, endpoint;
  const verifyToken = function trustedJwtMiddleware() {};
  const router = {
    post() {},
    get(route, ...handlers) {
      if (route === '/me') {
        getPath = route;
        middleware = handlers[0];
        endpoint = handlers[1];
      }
    }
  };
  const fakeRequire = (name) => {
    if (name === 'express') return { Router: () => router };
    if (name === 'bcryptjs') return {};
    if (name === 'jsonwebtoken') return {};
    if (name === '../models/database') return {};
    if (name === '../middleware/validator') return {
      validateRegister: [], validateLogin: []
    };
    if (name === '../middleware/auth') return { verifyToken };
    if (name === '../utils/sanitize') return { sanitizeObject: value => value };
    throw new Error('Unexpected require ' + name);
  };
  const source = fs.readFileSync(
    path.join(__dirname, '../server/routes/auth.js'), 'utf8'
  );
  const module = { exports: {} };
  new vm.Script('(function(require, module, exports) {' + source + '\n})')
    .runInNewContext({ process: { env: {} }, console })(fakeRequire, module, module.exports);

  assert.equal(getPath, '/me');
  assert.equal(middleware, verifyToken, 'JWT must be verified before returning the user');
  let payload;
  endpoint({
    user: { id: 8, username: 'example', email: 'sample@example.org',
      role: 'admin', password: 'not-for-output', secret: 'not-for-output' }
  }, { json(body) { payload = body; } });
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    user: { id: 8, username: 'example', email: 'sample@example.org', role: 'admin' }
  });
});

test('POST /auth/wechat-login avoids UNIQUE username collisions for shared OpenID prefixes and duplicate nicknames', async () => {
  let wechatHandler;
  const router = {
    post(route, ...handlers) {
      if (route === '/wechat-login') wechatHandler = handlers[handlers.length - 1];
    },
    get() {}
  };
  const users = [];
  let nextId = 1;
  const fakeDb = {
    async get(sql, params) {
      if (sql.includes('wechat_openid')) {
        return users.find(u => u.wechat_openid === params[0]) || null;
      }
      return null;
    },
    async run(sql, params) {
      const [username, email, password, openid, avatar, role] = params;
      if (users.some(u => u.username === username)) {
        const err = new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.username');
        err.code = 'SQLITE_CONSTRAINT';
        throw err;
      }
      if (users.some(u => u.email === email)) {
        const err = new Error('SQLITE_CONSTRAINT: UNIQUE constraint failed: users.email');
        err.code = 'SQLITE_CONSTRAINT';
        throw err;
      }
      const row = { id: nextId++, username, email, password, wechat_openid: openid, avatar, role };
      users.push(row);
      return { id: row.id };
    }
  };
  const fakeRequire = (name) => {
    if (name === 'express') return { Router: () => router };
    if (name === 'bcryptjs') return { async hash(s) { return 'hashed_' + s.slice(0, 8); } };
    if (name === 'jsonwebtoken') return { sign(p) { return 'jwt_' + p.id; } };
    if (name === '../models/database') return fakeDb;
    if (name === '../middleware/validator') return { validateRegister: [], validateLogin: [] };
    if (name === '../middleware/auth') return { verifyToken: () => {} };
    if (name === '../utils/sanitize') return { sanitizeObject: v => v };
    throw new Error('Unexpected require ' + name);
  };
  const source = fs.readFileSync(path.join(__dirname, '../server/routes/auth.js'), 'utf8');
  const module = { exports: {} };
  new vm.Script('(function(require, module, exports) {' + source + '\n})')
    .runInNewContext({ process: { env: { JWT_SECRET: 'test-secret' } }, console })(fakeRequire, module, module.exports);

  assert.equal(typeof wechatHandler, 'function');

  async function callLogin(code, nickName) {
    let status = 200;
    let body = null;
    const res = {
      status(s) { status = s; return res; },
      json(b) { body = b; return res; }
    };
    await wechatHandler({ body: { code, userInfo: { nickName } } }, res);
    return { status, body };
  }

  // Two distinct users sharing identical 6-char prefix "oqxRW1" with empty nickname must both succeed
  const r1 = await callLogin('oqxRW1_user_alpha_11111', '');
  const r2 = await callLogin('oqxRW1_user_beta_22222', '');
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.notEqual(r1.body.user.username, r2.body.user.username);

  // Two distinct users typing the exact same custom nickname must both succeed via suffix retry
  const r3 = await callLogin('oqxRW1_user_gamma_33333', '张阿姨');
  const r4 = await callLogin('oqxRW1_user_delta_44444', '张阿姨');
  assert.equal(r3.status, 200);
  assert.equal(r4.status, 200);
  assert.equal(r3.body.user.username, '张阿姨');
  assert.ok(r4.body.user.username.startsWith('张阿姨_'), `expected suffixed username, got ${r4.body.user.username}`);
});
