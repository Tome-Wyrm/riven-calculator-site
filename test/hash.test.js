import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/ui/store.js';
import { createHashSync } from '../src/ui/hash.js';
import { buildHash, decodeHash, encodeV2 } from '../src/url.js';

/** A hash sync over a fake address bar. */
function page(initial) {
  const bar = { hash: initial, read: () => bar.hash, write: h => { bar.hash = h; } };
  const store = createStore();
  const sync = createHashSync(store, bar);
  return { bar, store, sync, decoded: sync.init() };
}

test('a v1 link opens the same state and the bar is rewritten as v2', () => {
  const { bar, store, sync, decoded } = page('#r.weapon=Soma&r.rank=5&r.shape=%2B%2B');
  assert.deepEqual(store.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(decoded.target, 'r');
  assert.equal(sync.load('r').rank, '5');
  assert.ok(bar.hash.startsWith('ver=2&w=Soma'), bar.hash);
  assert.ok(!bar.hash.includes('r.weapon'));
  assert.ok(bar.hash.includes('r.rank=5'));
});

test('sections that have not published yet keep their fields in the bar', () => {
  const { bar, sync } = page('#ver=2&w=Soma&g.rank=3&v.rank=3');
  sync.save('r', { view: 'table', rank: 8 });          // a section mounts and publishes
  assert.ok(bar.hash.includes('g.rank=3'), bar.hash);
  assert.ok(bar.hash.includes('v.rank=3'), bar.hash);
});

test('a store change rewrites the bar', () => {
  const { bar, store } = page('');
  store.setGlobal('Soma', 'rifle');
  assert.equal(bar.hash, 'ver=2&w=Soma');
  store.setOverride('g', { weapon: 'Lex', cls: 'pistol' });
  assert.equal(bar.hash, 'ver=2&w=Soma&g.weapon=Lex');
});

test('a section on the store never writes weapon or class of its own', () => {
  const { store, sync } = page('#ver=2&w=Soma');
  sync.save('r', { rank: 5 });
  assert.equal(sync.current(), 'ver=2&w=Soma&r.rank=5');
  assert.equal(store.hasOverride('r'), false);
});

test('a section not yet on the store with a different weapon is an override', () => {
  const { sync } = page('#ver=2&w=Soma');
  sync.save('p', { weapon: 'Lex', cls: 'pistol' });
  assert.equal(sync.current(), 'ver=2&w=Soma&p.weapon=Lex');
  sync.save('p', { weapon: 'Soma', cls: 'rifle' });
  assert.equal(sync.current(), 'ver=2&w=Soma');
});

test('a section not yet on the store starts from the weapon it effectively has', () => {
  const { sync } = page('#ver=2&w=Soma&v.cls=melee');
  assert.deepEqual(sync.load('p', true), { weapon: 'Soma' });
  assert.deepEqual(sync.load('v', true), { cls: 'melee' });
});

test('a copied section link has the shared weapon, s, that section and every override', () => {
  const { sync } = page('#ver=2&w=Soma&r.rank=5&g.weapon=Lex&g.rank=2');
  const link = sync.link('r');
  assert.equal(link, 'ver=2&w=Soma&s=r&r.rank=5&g.weapon=Lex');
  const back = decodeHash(link);
  assert.equal(back.target, 'r');
  assert.equal(back.overrides.g.weapon, 'Lex');
  assert.equal(back.sections.g, undefined);
});

test('buildHash equals encodeV2 when every section is on the store', () => {
  const snap = { global: { weapon: 'Soma', cls: 'rifle' }, overrides: { g: { weapon: 'Lex', cls: 'pistol' } } };
  const fields = { r: { rank: 5 } };
  assert.equal(buildHash(snap, fields), encodeV2({ global: snap.global, overrides: snap.overrides, sections: fields }));
});
