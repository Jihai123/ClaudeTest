'use strict';
// Root deployment copies tracked files from a detached staging worktree without
// advancing the live checkout's own HEAD. Never mistake that checkout HEAD for
// the deployed build. Only the existing protected deployer's DEPLOYED status is
// authoritative. Public API exposes the validated SHA only, never private paths.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const STATE = '/root/yiju-autodeploy/status.json';
const SHA = /^[a-f0-9]{40}$/;
// The protected root deployer verifies its rollback archive before it writes
// DEPLOYED. This helper only attests existence and shape of recovery material
// (never re-verifies full archive integrity, which the deployer owns).
const MIN_ARCHIVE_BYTES = 1024 * 1024;
const ARCHIVE_PREFIX_BYTES = 64 * 1024;
function isPlainFile(file) {
  try { return fs.statSync(file).isFile(); } catch (_) { return false; }
}
function isGzipArchive(file) {
  try {
    const info = fs.statSync(file);
    if (!info.isFile() || info.size < MIN_ARCHIVE_BYTES) return false;
    const fd = fs.openSync(file, 'r');
    try {
      const head = Buffer.alloc(ARCHIVE_PREFIX_BYTES);
      const n = fs.readSync(fd, head, 0, head.length, 0);
      if (n < 10) return false;
      const buf = head.subarray(0, n);
      if (buf[0] !== 0x1f || buf[1] !== 0x8b || buf[2] !== 0x08) return false;
      // Prefix-only inflation: Z_SYNC_FLUSH tolerates the truncated tail and
      // returns the tar header area without inflating the whole archive.
      let plain;
      try { plain = zlib.gunzipSync(buf, {finishFlush: zlib.constants.Z_SYNC_FLUSH}); }
      catch (_) { return false; }
      // Real deployer rollback archives start with the SQLite copy tar member.
      return plain.length >= 512 && plain.includes(Buffer.from('database.sqlite'));
    } finally { fs.closeSync(fd); }
  } catch (_) { return false; }
}
function hasRollbackArtifacts(backup) {
  // Never follow a symlinked backup directory out of the protected state root.
  try {
    const st = fs.lstatSync(backup);
    if (!st.isDirectory() || st.isSymbolicLink()) return false;
  } catch (_) { return false; }
  // Legacy layout: direct SQLite copy plus old tracked files archive.
  if (isPlainFile(path.join(backup, 'database.sqlite')) &&
      isPlainFile(path.join(backup, 'tracked-old.tar.gz'))) return true;
  // Consolidated layout: the same protected recovery material packed into a
  // single verified rollback archive. Both layouts must stay fail-closed.
  return isGzipArchive(path.join(backup, 'rollback.tar.gz'));
}
function getDeployedSha(statusFile = STATE) {
  try {
    const info = fs.statSync(statusFile);
    if (!info.isFile() || info.size < 30 || info.size > 16384) return null;
    const obj = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
    if (obj?.status !== 'DEPLOYED' || typeof obj.sha !== 'string' ||
        !SHA.test(obj.sha)) return null;
    // Require the same protected rollback archive the original root deployer
    // creates and verifies before writing the final DEPLOYED status.
    const backup = obj.backup;
    const root = path.dirname(statusFile);
    if (typeof backup !== 'string' ||
        !backup.startsWith(path.join(root, 'backup-')) ||
        path.dirname(backup) !== root) return null;
    if (!hasRollbackArtifacts(backup)) return null;
    return obj.sha;
  } catch (_) {
    // Missing permission/status, rollback or blocked publish must not break
    // health. A null SHA is explicitly NOT a successful release attestation.
    return null;
  }
}
module.exports = {getDeployedSha};
