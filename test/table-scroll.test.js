import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proxyState } from '../src/ui/table-scroll.js';

test('proxyState: only a table wider than its box overflows', () => {
  assert.equal(proxyState(500, 500, 0, 300, 800).overflowing, false);
  assert.equal(proxyState(500.6, 500, 0, 300, 800).overflowing, false);   // sub-pixel noise
  assert.deepEqual(proxyState(900, 500, 0, 300, 800), { overflowing: true, width: 900, visible: false });
});

test('proxyState: shown only while the table is on screen and its own bar is not', () => {
  assert.equal(proxyState(900, 500, 100, 1500, 800).visible, true);     // tall table running past the bottom
  assert.equal(proxyState(900, 500, -200, 1500, 800).visible, true);    // scrolled into the middle of it
  assert.equal(proxyState(900, 500, 100, 700, 800).visible, false);     // its own bar is on screen
  assert.equal(proxyState(900, 500, 900, 1500, 800).visible, false);    // not on screen yet
  assert.equal(proxyState(500, 500, 100, 1500, 800).visible, false);    // nothing to scroll
});
