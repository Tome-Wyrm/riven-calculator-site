import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeV2, decodeHash, SECTIONS } from '../src/url.js';

const G0 = { weapon: '', cls: 'rifle' };
const roundTrip = state => decodeHash(encodeV2(state));

test('an empty state is just the version, and decodes to the default state', () => {
  assert.equal(encodeV2({ global: G0 }), 'ver=2');
  assert.deepEqual(decodeHash(''), { global: G0, overrides: {}, sections: {} });
  assert.deepEqual(decodeHash('#ver=2'), { global: G0, overrides: {}, sections: {} });
});

test('v2: ver is first, then w (or c), s, then sections in page order', () => {
  const hash = encodeV2({
    global: { weapon: 'Felarx', cls: 'shotgun' }, target: 'p',
    sections: { v: { rows: 'damage:+10' }, p: { want: 'critChance' }, r: { rank: 3 } },
    overrides: { v: { weapon: 'Soma', cls: 'rifle' } },
  });
  assert.equal(hash, 'ver=2&w=Felarx&s=p&r.rank=3&p.want=critChance&v.weapon=Soma&v.rows=damage%3A%2B10');
  const c = encodeV2({ global: { weapon: '', cls: 'melee' } });
  assert.equal(c, 'ver=2&c=melee');
});

test('v2 round trip: global, overrides, target and section fields', () => {
  const state = {
    global: { weapon: 'Felarx', cls: 'shotgun' }, target: 'g',
    overrides: { r: { weapon: '', cls: 'melee' }, v: { weapon: 'Soma', cls: 'rifle' } },
    sections: { r: { rank: '3', stat: 'damage' }, g: { stat: 'ammoEfficiency', op: 'lte', t: '70' }, p: { want: 'critChance|critDamage,multishot', neg: 'zoom' } },
  };
  assert.deepEqual(roundTrip(state), state);
});

test('canonical: equal states give equal strings whatever the insertion order', () => {
  const a = encodeV2({
    global: { weapon: 'Soma', cls: 'rifle' },
    overrides: { v: { weapon: 'Felarx', cls: 'shotgun' }, r: { weapon: '', cls: 'melee' } },
    sections: { g: { t: 70, stat: 'ammoEfficiency', op: 'lte' }, r: { stat: 'damage', rank: 3 } },
  });
  const b = encodeV2({
    sections: { r: { rank: 3, stat: 'damage' }, g: { op: 'lte', stat: 'ammoEfficiency', t: '70' } },
    overrides: { r: { cls: 'melee', weapon: '' }, v: { cls: 'shotgun', weapon: 'Felarx' } },
    global: { cls: 'rifle', weapon: 'Soma' },
  });
  assert.equal(a, b);
  assert.equal(encodeV2(decodeHash(a)), a);
});

test('defaults and empty values are left out', () => {
  const hash = encodeV2({ global: G0, sections: { r: { view: 'table', rank: 8, shape: '++-', stat: 'critChance', sstat: 'ammoMax', sval: '' }, g: { op: 'gte', rank: 8, t: '', stat: '' }, v: { rank: 8, rows: '' } } });
  assert.equal(hash, 'ver=2');
  assert.equal(encodeV2({ global: G0, sections: { v: { rank: 5 } } }), 'ver=2&v.rank=5');
});

test('overrides: present when set (class-only too), absent otherwise', () => {
  const none = decodeHash('ver=2&w=Soma');
  assert.deepEqual(none.overrides, {});
  const own = decodeHash('ver=2&w=Soma&g.cls=rifle&p.weapon=Felarx');
  assert.deepEqual(own.overrides, { g: { weapon: '', cls: 'rifle' }, p: { weapon: 'Felarx', cls: 'shotgun' } });
  assert.equal(encodeV2(own), 'ver=2&w=Soma&g.cls=rifle&p.weapon=Felarx');
});

test('weapon names with spaces, ampersands and apostrophes survive; an apostrophe name that is unknown is dropped', () => {
  for (const weapon of ['Ack & Brunt', 'Acceltra Prime']) {
    const state = { global: { weapon, cls: weapon === 'Ack & Brunt' ? 'melee' : 'rifle' }, overrides: { v: { weapon, cls: weapon === 'Ack & Brunt' ? 'melee' : 'rifle' } } };
    const hash = encodeV2(state);
    assert.ok(!hash.includes(' ') && !hash.includes('&&'));
    assert.deepEqual(decodeHash('#' + hash), { ...state, sections: {} });
  }
  assert.deepEqual(decodeHash('ver=2&w=Bob%27s%20Gun').global, G0);
});

test('the class follows a known weapon, whatever the link says', () => {
  assert.deepEqual(decodeHash('ver=2&w=Felarx&c=melee').global, { weapon: 'Felarx', cls: 'shotgun' });
  assert.deepEqual(decodeHash('ver=2&v.weapon=Soma&v.cls=melee').overrides, { v: { weapon: 'Soma', cls: 'rifle' } });
});

test('validation: unknown weapons, classes, sections and stat ids are dropped', () => {
  const s = decodeHash('ver=2&w=Nope&c=spaceship&s=zz&r.weapon=Nope&r.cls=spaceship&r.stat=notAStat&g.stat=nope&p.want=critChance%7Cbogus,bogus2&p.neg=bogus&v.rows=bogus%3A10&x.y=1');
  assert.deepEqual(s, { global: G0, overrides: {}, sections: { p: { want: 'critChance' } } });
  assert.equal(decodeHash('ver=2&s=v').target, 'v');
});

test('ver is not a section: the grader (v) is untouched by it, and v fields still read', () => {
  const s = decodeHash('ver=2&v.rank=5');
  assert.deepEqual(s.sections, { v: { rank: '5' } });
  assert.deepEqual(decodeHash('ver=2').sections, {});
  assert.deepEqual(SECTIONS, ['r', 'g', 'a', 'p', 'v']);
});

test('the damage model fields live under a', () => {
  const s = decodeHash('ver=2&w=Soma&a.lvl=200&a.sp=1');
  assert.deepEqual(s.sections, { a: { lvl: '200', sp: '1' } });
  assert.equal(encodeV2(s), 'ver=2&w=Soma&a.lvl=200&a.sp=1');
});

// ---- v1 links migrate ----

test('v1: a single-prefix link makes its weapon the global, and opens its section', () => {
  assert.deepEqual(decodeHash('#r.view=table&r.weapon=Soma&r.cls=rifle&r.rank=8&r.shape=%2B%2B-'),
    { global: { weapon: 'Soma', cls: 'rifle' }, overrides: {}, sections: {}, target: 'r' });
  assert.deepEqual(decodeHash('#g.weapon=Felarx&g.cls=rifle&g.stat=ammoEfficiency&g.op=gte&g.t=70&g.rank=8'),
    { global: { weapon: 'Felarx', cls: 'shotgun' }, overrides: {}, sections: { g: { stat: 'ammoEfficiency', t: '70' } }, target: 'g' });
  assert.deepEqual(decodeHash('#p.weapon=Felarx&p.cls=rifle&p.want=critChance%7CcritDamage,multishot&p.neg=zoom&p.shape=any'),
    { global: { weapon: 'Felarx', cls: 'shotgun' }, overrides: {}, sections: { p: { want: 'critChance|critDamage,multishot', neg: 'zoom' } }, target: 'p' });
  assert.deepEqual(decodeHash('#v.weapon=Soma&v.cls=rifle&v.rank=8&v.rows=damage%3A%2B267.2%3Bmultishot%3A110%3Al'),
    { global: { weapon: 'Soma', cls: 'rifle' }, overrides: {}, sections: { v: { rows: 'damage:+267.2;multishot:110:l' } }, target: 'v' });
  assert.deepEqual(decodeHash('#a.weapon=Soma').global, { weapon: 'Soma', cls: 'rifle' });
});

test('v1: a class-only single-prefix link sets the global class', () => {
  assert.deepEqual(decodeHash('#r.cls=melee'), { global: { weapon: '', cls: 'melee' }, overrides: {}, sections: {}, target: 'r' });
});

test('v1: multi-prefix, the first section in page order with a weapon is global; differing ones override', () => {
  const s = decodeHash('#v.weapon=Soma&v.cls=rifle&p.weapon=Felarx&p.cls=rifle&g.weapon=Felarx&r.cls=melee&r.rank=2');
  assert.deepEqual(s.global, { weapon: 'Felarx', cls: 'shotgun' });     // g is first in page order with a weapon
  assert.deepEqual(s.overrides, { v: { weapon: 'Soma', cls: 'rifle' }, r: { weapon: '', cls: 'melee' } });
  assert.deepEqual(s.sections, { r: { rank: '2' } });
  assert.equal(s.target, undefined);
});

test('v1: an unknown weapon is no opinion; a section with no weapon follows the global', () => {
  const s = decodeHash('#r.weapon=Nope&g.weapon=Soma&p.want=critChance');
  assert.deepEqual(s.global, { weapon: 'Soma', cls: 'rifle' });
  assert.deepEqual(s.overrides, {});
  assert.deepEqual(s.sections, { p: { want: 'critChance' } });
});

test('v1 migrates to a string that decodes to the same state', () => {
  for (const h of ['#r.cls=melee&g.weapon=Felarx', '#v.weapon=Soma&p.weapon=Felarx&p.want=critChance', '#g.stat=damage']) {
    const { targets, ...s } = decodeHash(h);                 // (`targets` is for opening sections; v2 has no such thing)
    assert.deepEqual(decodeHash(encodeV2(s)), s);
  }
});

test('malformed input is safe', () => {
  for (const h of ['#', '#&&&', '#=', '#ver', '#ver=', '#w=Soma', '#%', '#r.', '#r.=x', '#__proto__.x=1', '#constructor.prototype.x=1', '#r.rank=NaN&g.t=abc&a.lvl=99999999&v.rows=%3B%3B%3B', 'ver=2&p.min=%3A%3A%3A&p.mp=,,,,&p.want=%7C%7C,,']) {
    const s = decodeHash(h);
    assert.deepEqual(Object.keys(s).sort().filter(k => k !== 'target' && k !== 'targets'), ['global', 'overrides', 'sections']);
    assert.match(encodeV2(s), /^ver=2/);
    assert.equal(encodeV2(decodeHash(encodeV2(s))), encodeV2(s));
  }
  assert.deepEqual(decodeHash(/** @type {any} */ (undefined)), { global: G0, overrides: {}, sections: {} });
});

test('a bare section id (a nav link opened in a new tab) targets that section', () => {
  for (const [id, sec] of Object.entries({ ranges: 'r', calculator: 'g', advisor: 'a', planner: 'p', grader: 'v' })) {
    const d = decodeHash(`#${id}`);
    assert.equal(d.target, sec);
    assert.deepEqual(d.sections, {});
    assert.deepEqual(d.overrides, {});
  }
  assert.equal(decodeHash('#nonsense').target, undefined);
  assert.equal(decodeHash('').target, undefined);
});
