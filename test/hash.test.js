import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/ui/store.js';
import { createHashSync } from '../src/ui/hash.js';
import { buildHash, decodeHash, encodeV2 } from '../src/url.js';

/** A hash sync over a fake address bar. */
function page(initial) {
  const bar = { hash: initial, read: () => bar.hash, write: h => { bar.hash = h; }, defer: fn => fn() };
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

test('the calculator following the shared weapon leaves g.weapon and g.cls out of the hash', () => {
  const { store, sync, bar } = page('#ver=2&w=Soma');
  sync.save('g', { stat: 'critChance', op: 'gte', t: 70, rank: 8 });   // what encodeCalc writes, minus weapon and class
  assert.ok(!/g\.(weapon|cls)/.test(bar.hash), bar.hash);
  assert.ok(bar.hash.includes('g.t=70'));
  store.setOverride('g', { weapon: 'Lex', cls: 'pistol' });
  assert.ok(bar.hash.includes('g.weapon=Lex'), bar.hash);
  assert.ok(bar.hash.includes('g.t=70'));
});

test('the calculator state survives v1 -> v2 and back to a section state', () => {
  const { sync } = page('#g.weapon=Lex&g.stat=critChance&g.op=lte&g.t=2.5&g.rank=4');
  assert.deepEqual(sync.load('g'), { stat: 'critChance', op: 'lte', t: '2.5', rank: '4' });
  assert.ok(!/g\.(weapon|cls)/.test(sync.current()));
  assert.ok(sync.current().startsWith('ver=2&w=Lex'));
});

test('the damage model fields round trip under v2, with the weapon shared', async () => {
  const { defaultModel } = await import('../src/model-input.js');
  const { encodeModel, decodeModel } = await import('../src/url-v1.js');
  const m = { ...defaultModel(), level: 200, steelPath: true, shape: '++-', scenario: 'weak', primed: true, perks: [1, 2], perksOf: '?' };
  const { sync, store } = page('');
  store.setGlobal('Soma', 'rifle');
  sync.save('a', encodeModel(m));
  const link = sync.current();
  assert.ok(link.startsWith('ver=2&w=Soma&a.'), link);
  assert.ok(!/a\.(weapon|cls)/.test(link));
  const back = decodeHash(link);
  assert.deepEqual(back.global, { weapon: 'Soma', cls: 'rifle' });
  assert.deepEqual(decodeModel(back.sections.a, defaultModel()), decodeModel(Object.fromEntries(Object.entries(encodeModel(m)).map(([k, v]) => [k, String(v)])), defaultModel()));
  assert.equal(decodeModel(back.sections.a, defaultModel()).level, 200);
});

test('a v1 Recommended rolls link keeps its weapon and model settings', () => {
  const { sync, store, decoded } = page('#a.weapon=Soma&a.lvl=200&a.sp=1');
  assert.equal(decoded.target, 'a');
  assert.deepEqual(store.getGlobal(), { weapon: 'Soma', cls: 'rifle' });
  assert.equal(sync.load('a').lvl, '200');
  assert.ok(!/a\.weapon/.test(sync.current()));
});

test('the Recommended rolls section can hold its own weapon', () => {
  const { sync, store } = page('#ver=2&w=Soma&a.weapon=Lex');
  assert.equal(store.effective('a').weapon, 'Lex');
  assert.equal(sync.current(), 'ver=2&w=Soma&a.weapon=Lex');
});

const FULL = '#ver=2&w=Soma&r.rank=5&g.rank=2&a.weapon=Akaten&a.lvl=100&p.weapon=Lex&p.want=critChance&p.from=mine&v.cls=melee&v.rank=3';

test('each section\'s Copy link: global, s, its own fields and override, every other override only', () => {
  const expected = {
    r: 'ver=2&w=Soma&s=r&r.rank=5&a.weapon=Akaten&p.weapon=Lex&v.cls=melee',
    g: 'ver=2&w=Soma&s=g&g.rank=2&a.weapon=Akaten&p.weapon=Lex&v.cls=melee',
    a: 'ver=2&w=Soma&s=a&a.weapon=Akaten&a.lvl=100&p.weapon=Lex&v.cls=melee',
    p: 'ver=2&w=Soma&s=p&a.weapon=Akaten&p.weapon=Lex&p.want=critChance&p.from=mine&v.cls=melee',
    v: 'ver=2&w=Soma&s=v&a.weapon=Akaten&p.weapon=Lex&v.cls=melee&v.rank=3',
  };
  for (const sec of ['r', 'g', 'a', 'p', 'v']) {
    const { sync } = page(FULL);
    assert.equal(sync.link(sec), expected[sec], sec);
    const back = decodeHash(sync.link(sec));
    assert.equal(back.target, sec);
    assert.deepEqual(Object.keys(back.sections), [sec].filter(k => back.sections[k]));
    assert.equal(Object.keys(back.overrides).length, 3);
  }
});

test('the live address bar holds the full state and never s', () => {
  const { bar } = page('#ver=2&w=Soma&s=p&r.rank=5&p.want=critChance');
  assert.ok(!/(^|&)s=/.test(bar.hash), bar.hash);
  assert.ok(bar.hash.includes('r.rank=5') && bar.hash.includes('p.want=critChance'));
});

test('decode of s: a v2 link names its section; none, or an unknown one, names nothing', () => {
  assert.equal(decodeHash('#ver=2&w=Soma&s=a').target, 'a');
  assert.equal(decodeHash('#ver=2&w=Soma&r.rank=5').target, undefined);
  assert.equal(decodeHash('#ver=2&s=zz').target, undefined);
  assert.equal(decodeHash('#v.rank=3').target, 'v');                       // v1 single prefix
  assert.equal(decodeHash('#a.weapon=Soma').target, 'a');
  assert.equal(decodeHash('#r.rank=5&g.rank=2').target, undefined);        // v1 multi-prefix
});

test('a copied link opens the same state on load, with a mounted section starting from its fields', () => {
  const link = page(FULL).sync.link('p');
  const { sync, decoded } = page(`#${link}`);
  assert.equal(decoded.target, 'p');
  assert.equal(sync.load('p').want, 'critChance');
  assert.ok(!/(^|&)s=/.test(sync.current()));
});

test('a fresh visit writes no section data, so no section opens on reload', async () => {
  const { encodeCalc, encodeRanges } = await import('../src/url-v1.js');
  const { initialOpen } = await import('../src/ui/sections.js');
  // What the calculator and the ranges section publish before the viewer touches anything, on any class:
  // the stat selects hold whatever the class fits, but untouched ones are written as the defaults.
  const { sync, bar } = page('');
  const bare = ({ weapon, cls, ...rest }) => rest;       // (a section on the store never publishes weapon or class)
  sync.save('g', bare(encodeCalc({ weapon: '', cls: 'melee', statId: '', op: 'gte', target: null, rank: 8, shape: '++' })));
  sync.save('r', bare(encodeRanges({ view: 'table', weapon: '', cls: 'melee', shape: '++-', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' })));
  assert.equal(bar.hash, 'ver=2');
  assert.deepEqual(initialOpen({}, decodeHash(bar.hash)).open, []);
});

test('one store change with several sections publishing gives one address-bar write', async () => {
  const writes = [];
  const bar = { hash: '', read: () => bar.hash, write: h => { bar.hash = h; writes.push(h); } };   // the real microtask batching
  const store = createStore();
  const sync = createHashSync(store, bar);
  sync.init();
  for (const sec of ['r', 'g', 'a', 'p', 'v']) store.subscribe(() => sync.save(sec, { rank: 3 }));   // each section re-renders and publishes
  writes.length = 0;
  store.setGlobal('Soma', 'rifle');
  assert.equal(writes.length, 0, 'nothing is written until the change has finished');
  await Promise.resolve();
  assert.equal(writes.length, 1);
  assert.ok(writes[0].startsWith('ver=2&w=Soma') && writes[0].includes('g.rank=3') && writes[0].includes('v.rank=3'), writes[0]);
  store.setGlobal('Soma', 'rifle');                              // no change: no write
  await Promise.resolve();
  assert.equal(writes.length, 1);
});

test('an address changed from outside is told apart from our own writes', () => {
  const { bar, store, sync } = page('#ver=2&w=Soma');
  assert.equal(sync.changedFromOutside('#' + bar.hash), false);
  store.setGlobal('Lex', 'pistol');
  assert.equal(sync.changedFromOutside('#ver=2&w=Soma'), true);
  assert.equal(sync.changedFromOutside('#r.weapon=Soma&g.weapon=Lex&g.t=70'), true);
});

test('a v1 link with several prefixes is a destination for each section with data or an override', () => {
  const d = decodeHash('#r.weapon=Soma&g.weapon=Lex&g.t=70');
  assert.deepEqual(d.global, { weapon: 'Soma', cls: 'rifle' });
  assert.deepEqual(d.overrides.g, { weapon: 'Lex', cls: 'pistol' });
  assert.equal(d.target, undefined);
  assert.deepEqual(d.targets, ['g']);                                  // r carries only the shared weapon
  assert.deepEqual(decodeHash('#r.rank=5&p.want=critChance&v.cls=melee').targets, ['r', 'p']);   // v.cls is just the shared class
  assert.equal(decodeHash('#g.weapon=Soma&r.weapon=Soma').targets, undefined);   // nothing but the weapon: no destination
  assert.equal(decodeHash('#r.rank=5').targets, undefined);            // one section: `target`, as before
  assert.equal(decodeHash('#ver=2&w=Soma&r.rank=5&g.rank=2').targets, undefined);   // v2 never has several
});
