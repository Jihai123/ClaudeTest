'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const poster = require('../miniprogram/utils/poster');

test('homepage topics link directly to the matcher and all fourteen guides', () => {
  const root = path.join(__dirname, '..', 'public');
  const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const topics = home.split('热门对比与选城专题')[1].split('</section>')[0];
  const links = new Set(Array.from(topics.matchAll(/href="([^"]+)"/g), m => m[1]));
  assert.ok(links.has('/recommend.html'));
  const guides = [...links].filter(url => url.startsWith('/guides/'));
  assert.ok(guides.length >= 14);
  for (const url of guides) assert.ok(fs.existsSync(path.join(root, url)), url);
});

test('album permission is retried once after explicit settings approval', t => {
  t.after(() => { delete global.wx; });
  const events = [];
  global.wx = {
    saveImageToPhotosAlbum({ filePath, fail, success }) {
      assert.equal(filePath, 'wxfile://poster.png');
      events.push('save');
      if (events.length === 1) fail({ errMsg: 'saveImageToPhotosAlbum:fail auth deny' });
      else success();
    },
    showModal({ success }) {
      events.push('prompt');
      success({ confirm: true });
    },
    openSetting({ success }) {
      events.push('settings');
      success({ authSetting: { 'scope.writePhotosAlbum': true } });
    },
    showToast({ title }) { events.push(title); }
  };
  poster.savePoster.call({ data: { posterImagePath: 'wxfile://poster.png' } });
  assert.deepEqual(events, ['save', 'prompt', 'settings', 'save', '已保存到相册']);
});

test('cancelling album permission keeps the preview and does not open settings', t => {
  t.after(() => { delete global.wx; });
  const page = { data: { posterImagePath: 'wxfile://poster.png' } };
  global.wx = {
    saveImageToPhotosAlbum({ fail }) { fail({ errMsg: 'auth denied' }); },
    showModal({ success }) { success({ confirm: false }); },
    openSetting() { assert.fail('unexpected settings dialog'); }
  };
  poster.savePoster.call(page);
  assert.equal(page.data.posterImagePath, 'wxfile://poster.png');
});
