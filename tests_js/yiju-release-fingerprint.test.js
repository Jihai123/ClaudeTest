const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const {getDeployedSha} = require('../server/utils/releaseFingerprint');
const target = '0123456789abcdef0123456789abcdef01234567';

test('exact live release SHA comes only from the protected success record plus rollback artifacts', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yiju-release-fp-'));
  try {
    const state = path.join(dir, 'status.json');
    const backup = path.join(dir, 'backup-20261121T180000');
    fs.mkdirSync(backup);
    fs.writeFileSync(path.join(backup, 'database.sqlite'), 'fixture');
    fs.writeFileSync(path.join(backup, 'tracked-old.tar.gz'), 'fixture');
    const write = (status, sha=target, folder=backup) => fs.writeFileSync(state,
      JSON.stringify({status, sha, backup: folder, at: new Date().toISOString()}));
    write('DEPLOYED');
    assert.equal(getDeployedSha(state), target);
    for (const status of ['ROLLED_BACK', 'FAILED_ROLLBACK', 'BLOCKED_SHA', 'UP_TO_DATE']) {
      write(status);
      assert.equal(getDeployedSha(state), null, 'must fail closed on ' + status);
    }
    write('DEPLOYED', 'bad-sha');
    assert.equal(getDeployedSha(state), null);
    write('DEPLOYED', target, path.join(dir, 'outside'));
    assert.equal(getDeployedSha(state), null);
    write('DEPLOYED');
    fs.unlinkSync(path.join(backup, 'database.sqlite'));
    assert.equal(getDeployedSha(state), null, 'missing backup cannot attest success');
    fs.unlinkSync(state);
    assert.equal(getDeployedSha(state), null, 'missing private status cannot break health');
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
  }
});

test('consolidated rollback archive attests the exact SHA and still fails closed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yiju-release-fp-'));
  try {
    const state = path.join(dir, 'status.json');
    const backup = path.join(dir, 'backup-20261211T105020');
    fs.mkdirSync(backup);
    const archive = path.join(backup, 'rollback.tar.gz');
    const write = (status, sha = target, folder = backup) => fs.writeFileSync(state,
      JSON.stringify({status, sha, backup: folder, at: new Date().toISOString()}));
    // Real gzip stream whose inflated tar header names the SQLite rollback copy.
    const realGzip = () => {
      const tarHead = Buffer.alloc(512);
      Buffer.from('./database.sqlite').copy(tarHead, 0);
      return zlib.gzipSync(Buffer.concat([tarHead, crypto.randomBytes(1200000)]));
    };
    write('DEPLOYED');
    assert.equal(getDeployedSha(state), null, 'missing archive cannot attest success');
    fs.writeFileSync(archive, realGzip());
    assert.equal(getDeployedSha(state), target);
    fs.writeFileSync(archive, Buffer.alloc(1024 * 1024 + 2));
    assert.equal(getDeployedSha(state), null, 'non-gzip archive must fail closed');
    fs.writeFileSync(archive, Buffer.concat([Buffer.from([0x1f, 0x8b, 0x08]), crypto.randomBytes(2 * 1024 * 1024)]));
    assert.equal(getDeployedSha(state), null, 'corrupt gzip payload must fail closed');
    fs.writeFileSync(archive, realGzip());
    // A symlinked backup directory must never be followed outside the state root.
    const evil = path.join(dir, 'backup-evil');
    fs.symlinkSync(backup, evil, 'dir');
    write('DEPLOYED', target, evil);
    assert.equal(getDeployedSha(state), null, 'symlink backup must fail closed');
    write('DEPLOYED');
    for (const status of ['ROLLED_BACK', 'FAILED_ROLLBACK', 'BLOCKED_SHA', 'UP_TO_DATE']) {
      write(status);
      assert.equal(getDeployedSha(state), null, 'must fail closed on ' + status);
    }
    write('DEPLOYED', 'bad-sha');
    assert.equal(getDeployedSha(state), null);
    write('DEPLOYED', target, path.join(dir, 'outside'));
    assert.equal(getDeployedSha(state), null);
  } finally {
    fs.rmSync(dir, {recursive:true,force:true});
  }
});

test('health maintains prior contract and resolves the real deployment state dynamically', () => {
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /status: 'ok', timestamp: new Date\(\)\.toISOString\(\), release_sha: getDeployedSha\(\)/);
  assert.doesNotMatch(server, /LIVE_RELEASE_SHA|git rev-parse HEAD/);
  const helper = fs.readFileSync(path.join(root, 'server/utils/releaseFingerprint.js'), 'utf8');
  assert.match(helper, /\/root\/yiju-autodeploy\/status\.json/);
  assert.match(helper, /hasRollbackArtifacts/);
  assert.match(helper, /rollback\.tar\.gz/);
  assert.match(helper, /Z_SYNC_FLUSH/, 'consolidated archives need real gzip prefix inflation');
  assert.doesNotMatch(helper, /execFileSync|git.*rev-parse/);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.match(pkg.scripts['test:city-data'], /yiju-release-fingerprint\.test\.js/,
    'release fingerprint regression must run in the release gate');
  const probe = fs.readFileSync(path.join(root, 'scripts/ops/yiju_public_api_probe.mjs'), 'utf8');
  assert.match(probe, /hasReleaseShaField: Object\.prototype\.hasOwnProperty\.call\(json, 'release_sha'\)/);
});
