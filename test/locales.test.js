'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
for (const file of fs.readdirSync(path.join(root, 'locales'))) require(path.join(root, 'locales', file));
const { en, ...others } = globalThis.LOCALES;
const placeholders = v => [].concat(v).map(s => (s.match(/\{\w+\}/g) || []).sort().join());

for (const [name, locale] of Object.entries(others)) {
  test(`${name} matches the English keys, list lengths and placeholders`, () => {
    assert.deepEqual(Object.keys(locale).sort(), Object.keys(en).sort());
    for (const key of Object.keys(en)) assert.deepEqual(placeholders(locale[key]), placeholders(en[key]), key);
  });
}

test('every key used in the page and scripts exists', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const js = fs.readdirSync(path.join(root, 'js')).map(f => fs.readFileSync(path.join(root, 'js', f), 'utf8')).join('\n');
  const used = [...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g), ...js.matchAll(/\bt\('(\w+)'[,)]/g)].map(m => m[1]);
  assert.ok(used.length > 30);
  for (const key of used) assert.ok(key in en, key);
});
