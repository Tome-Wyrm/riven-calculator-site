import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, store, SECTION_IDS } from '../src/ui/store.js';

/** A store and a count of how often it told its subscribers. */
function counted() {
  const s = createStore();
  const calls = { n: 0 };
  s.subscribe(() => { calls.n++; });
  return { s, calls };
}

test('a fresh store is class-only rifle, with no overrides', () => {
  const s = createStore();
  assert.deepEqual(s.getGlobal(), { weapon: '', cls: 'rifle' });
  for (const sec of SECTION_IDS) { assert.equal(s.hasOverride(sec), false); assert.deepEqual(s.effective(sec), s.getGlobal()); }
});

test('effective is the override when there is one, else the global', () => {
  const s = createStore();
  s.setGlobal('Felarx', 'shotgun');
  s.setOverride('v', { weapon: 'Soma', cls: 'rifle' });
  assert.deepEqual(s.effective('p'), { weapon: 'Felarx', cls: 'shotgun' });
  assert.deepEqual(s.effective('v'), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(s.hasOverride('v'), true);
  assert.equal(s.hasOverride('p'), false);
  s.setOverride('v', null);
  assert.deepEqual(s.effective('v'), { weapon: 'Felarx', cls: 'shotgun' });
});

test('subscribers hear one call per real change, none for no-ops', () => {
  const { s, calls } = counted();
  s.setGlobal('', 'rifle');            // already so
  s.setOverride('r', null);            // nothing to remove
  s.promote('r');                      // nothing to promote
  s.load({ global: { weapon: '', cls: 'rifle' }, overrides: {} });
  assert.equal(calls.n, 0);
  s.setGlobal('Soma', 'rifle');
  assert.equal(calls.n, 1);
  s.setGlobal('Soma', 'rifle');
  assert.equal(calls.n, 1);
  s.setOverride('g', { weapon: 'Felarx', cls: 'shotgun' });
  s.setOverride('g', { weapon: 'Felarx', cls: 'shotgun' });
  assert.equal(calls.n, 2);
  s.setOverride('g', null);
  assert.equal(calls.n, 3);
});

test('promote copies the override to the global, removes it, and notifies once', () => {
  const { s, calls } = counted();
  s.setOverride('v', { weapon: 'Soma', cls: 'rifle' });
  calls.n = 0;
  s.promote('v');
  assert.equal(calls.n, 1);
  assert.deepEqual(s.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(s.hasOverride('v'), false);
});

test('unsubscribe stops notifications', () => {
  const s = createStore();
  let n = 0;
  const off = s.subscribe(() => { n++; });
  s.setGlobal('Soma', 'rifle');
  off();
  s.setGlobal('', 'melee');
  assert.equal(n, 1);
});

test('snapshot and load round trip, and a snapshot is not live', () => {
  const a = createStore();
  a.setGlobal('Felarx', 'shotgun');
  a.setOverride('p', { weapon: '', cls: 'melee' });
  const snap = a.snapshot();
  a.setOverride('r', { weapon: 'Soma', cls: 'rifle' });
  assert.equal(snap.overrides.r, undefined);
  const b = createStore();
  const calls = { n: 0 };
  b.subscribe(() => { calls.n++; });
  b.load(snap);
  assert.equal(calls.n, 1);
  assert.deepEqual(b.snapshot(), snap);
  b.load(snap);
  assert.equal(calls.n, 1);
  b.load({});
  assert.deepEqual(b.snapshot(), { global: { weapon: '', cls: 'rifle' }, overrides: {} });
});

test('load ignores unknown sections; an unknown section is an error elsewhere', () => {
  const s = createStore();
  s.load({ global: { weapon: 'Soma', cls: 'rifle' }, overrides: { x: { weapon: 'Felarx', cls: 'shotgun' } } });
  assert.deepEqual(s.snapshot().overrides, {});
  assert.throws(() => s.effective(/** @type {any} */ ('x')), RangeError);
  assert.throws(() => s.setOverride(/** @type {any} */ ('x'), null), RangeError);
});

test('instances do not share state', () => {
  const a = createStore(), b = createStore();
  a.setGlobal('Soma', 'rifle');
  assert.equal(b.getGlobal().weapon, '');
  assert.equal(store.getGlobal().weapon, '');
});

test('a listener that unsubscribes while being notified does not break the others', () => {
  const s = createStore();
  let b = 0;
  const off = s.subscribe(() => off());
  s.subscribe(() => { b++; });
  s.setGlobal('Soma', 'rifle');
  assert.equal(b, 1);
});
