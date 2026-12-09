import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOpen, readParts, setOpen } from '../src/ui/open-parts.js';

test('readParts: the saved keys; anything unreadable means none', () => {
  assert.deepEqual([...readParts('["analysis","plan-cases"]')], ['analysis', 'plan-cases']);
  assert.deepEqual([...readParts(null)], []);
  assert.deepEqual([...readParts('{oops')], []);
  assert.deepEqual([...readParts('{"a":1}')], []);
  assert.deepEqual([...readParts('["a",3,null]')], ['a']);
});

test('a sub-section left open is saved and read back after a reload', () => {
  /** @type {Record<string, string>} */
  const store = {};
  globalThis.localStorage = /** @type {any} */ ({ getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } });
  try {
    assert.equal(isOpen('analysis'), false);
    setOpen('analysis', true);
    setOpen('plan-cases', true);
    setOpen('plan-cases', false);
    assert.equal(isOpen('analysis'), true);
    assert.deepEqual([...readParts(store.openParts)], ['analysis']);
  } finally { delete globalThis.localStorage; }
});
