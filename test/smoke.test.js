import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { SECTIONS } from '../src/ui/sections.js';

const root = new URL('../', import.meta.url);

test('index.html loads every local module and stylesheet it references', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  assert.ok(refs.includes('src/main.js'), 'entry module is referenced');
  for (const ref of refs) {
    await access(new URL(ref, root));
  }
});

test('every nav link opens a section, and every section has a nav link', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const nav = html.match(/<nav[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? '';
  const links = [...nav.matchAll(/<a href="#([^"]+)" data-section="([^"]+)"/g)].map(m => ({ id: m[1], prefix: m[2] }));
  const ids = new Set([...html.matchAll(/<details id="([^"]+)"/g)].map(m => m[1]));
  for (const l of links) {
    assert.ok(ids.has(l.id), `nav link #${l.id} has no <details>`);
    assert.equal(/** @type {Record<string, string>} */ (SECTIONS)[l.prefix], l.id, `data-section ${l.prefix} names ${l.id}`);
  }
  for (const [prefix, id] of Object.entries(SECTIONS)) assert.ok(links.some(l => l.prefix === prefix && l.id === id), `no nav link for ${id}`);
});

test('every shortcut button names a section, and the no-JS line is there for main.js to hide', async () => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const shortcuts = [...html.matchAll(/<button type="button" data-section="([^"]+)"/g)].map(m => m[1]);
  assert.equal(shortcuts.length, 5);
  const labels = [...html.matchAll(/<button type="button" data-section="[^"]+">([^<]+)<\/button>/g)].map(m => m[1]);
  assert.deepEqual(shortcuts, ['v', 'g', 'p', 'a', 'r']);
  assert.deepEqual(labels, ['Grade my riven', 'Can I roll this value?', "Plan a riven's Kuva", 'What to roll for', 'Look up stat ranges']);
  for (const p of shortcuts) assert.ok(p in SECTIONS, p);
  assert.match(html, /id="no-js"/);
  assert.match(await readFile(new URL('src/main.js', root), 'utf8'), /byId\('no-js'\)/);
});
