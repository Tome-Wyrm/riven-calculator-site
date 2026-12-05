// Every module the page loads must at least parse and import. A syntax error in a UI module breaks the
// whole page, and nothing else here imports them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);

/** @param {URL} dir @returns {Promise<URL[]>} */
async function jsFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (e.name !== 'node_modules') out.push(...await jsFiles(new URL(`${e.name}/`, dir))); } else if (/\.m?js$/.test(e.name)) out.push(new URL(e.name, dir));
  }
  return out;
}

test('every .js file in src and tools parses', async () => {
  for (const dir of ['src/', 'tools/']) {
    for (const file of await jsFiles(new URL(dir, root))) {
      const r = spawnSync(process.execPath, ['--check', file.pathname.replace(/^\/([A-Za-z]:)/, '$1')], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${file.pathname}: ${r.stderr}`);
    }
  }
});

test('every UI module imports under stub browser globals', async () => {
  const noop = () => {};
  const element = () => new Proxy(function () {}, { get: (_t, k) => (k === 'children' ? [] : element()), apply: () => element() });
  Object.assign(globalThis, {
    document: { getElementById: element, createElement: element, addEventListener: noop, querySelector: element },
    window: { addEventListener: noop },
    location: { hash: '', origin: 'http://localhost', pathname: '/', search: '' },
    history: { replaceState: noop },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  });
  for (const file of await jsFiles(new URL('src/ui/', root))) {
    await assert.doesNotReject(import(file.href), file.pathname);
  }
});
