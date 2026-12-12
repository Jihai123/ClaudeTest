'use strict';
// Root deployment copies tracked files from a detached staging worktree without
// advancing the live checkout's own HEAD. Never mistake that checkout HEAD for
// the deployed build. Only the existing protected deployer's DEPLOYED status is
// authoritative. Public API exposes the validated SHA only, never private paths.
const fs = require('node:fs');
const path = require('node:path');
const STATE = '/root/yiju-autodeploy/status.json';
const SHA = /^[a-f0-9]{40}$/;
// The protected root deployer verifies its rollback archive before it writes
// DEPLOYED. A consolidated archive must be a real non-trivial gzip stream.
const MIN_ARCHIVE_BYTES = 1024 * 1024;
function isPlainFile(file) {
  try { return fs.statSync(file).isFile(); } catch (_) { return false; }
}
function isGzipArchive(file) {
  try {
    const info = fs.statSync(file);
    if (!info.isFile() || info.size < MIN_ARCHIVE_BYTES) return false;
    const fd = fs.openSync(file, 'r');
    try {
      const head = Buffer.alloc(2);
      if (fs.readSync(fd, head, 0, 2, 0) !== 2) return false;
      return head[0] === 0x1f && head[1] === 0x8b;
    } finally { fs.closeSync(fd); }
  } catch (_) { return false; }
}
function hasRollbackArtifacts(backup) {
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
