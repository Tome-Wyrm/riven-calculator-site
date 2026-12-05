import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHash, updateHash } from '../src/ui/state.js';
import { defaultModel } from '../src/model-input.js';
import { BUFFS } from '../src/data/buffs.js';
import { VALENCE_TYPES } from '../src/sim.js';
import {
  encodeRanges, decodeRanges, encodeCalc, decodeCalc, encodeModel, decodeModel, encodePicks, decodePicks,
  encodePlanner, decodePlanner, encodeRows, decodeRows, encodeGrader, decodeGrader, MAX_ROWS,
} from '../src/url-v1.js';

// Phase 0.3: the version-1 URL codecs. Each section's save / restore code was pulled out into a pure
// encode / decode pair (src/url-v1.js); the sections' wrappers call them. These tests pin what the
// codecs read from today's links, and, for malformed values, what they do with them (dropped field by
// field, the default kept), so the redesign's v2 reader can be held to it.

/** A section's fields as the browser would carry them: written under the prefix, read back. */
const wire = (prefix, fields) => parseHash(updateHash('', prefix, fields), prefix);
const decodeFrom = (hash, prefix, decode, defaults) => decode(parseHash(hash, prefix), defaults);

const RANGES = { view: 'table', weapon: '', cls: 'rifle', shape: '++-', rank: 8, statId: 'critChance', spStat: 'ammoMax', spValue: '' };
const CALC = { weapon: '', cls: 'rifle', statId: '', op: 'gte', target: null, rank: 8, shape: '++' };
const PLANNER = {
  weapon: '', cls: 'rifle', spliced: '', recipe: '', want: ['', '', ''], alts: [[], [], []], mins: ['', '', ''], ops: ['gte', 'gte', 'gte'],
  negative: '', negAlts: [], negOp: 'gte', negMin: '', shape: 'any', from: 'fresh', myPos: ['', '', ''], myNeg: '', myVals: ['', '', ''],
  myNegVal: '', splicedMin: '', splicedOp: 'gte', myLocks: [],
};
const GRADER = { weapon: '', cls: 'rifle', rank: 8, rows: [], curse: 'size' };

// ---- the four fixtures from real links ----

test('r: a ranges link decodes to its state', () => {
  const s = decodeFrom('#r.view=table&r.weapon=Soma&r.cls=rifle&r.rank=8&r.shape=%2B%2B-', 'r', decodeRanges, RANGES);
  assert.deepEqual(s, { ...RANGES, view: 'table', weapon: 'Soma', cls: 'rifle', rank: 8, shape: '++-' });
});

test('g: a calculator link decodes to its state (a known weapon overrides the class)', () => {
  const s = decodeFrom('#g.weapon=Felarx&g.cls=rifle&g.stat=ammoEfficiency&g.op=gte&g.t=70&g.rank=8', 'g', decodeCalc, CALC);
  assert.deepEqual(s, { weapon: 'Felarx', cls: 'shotgun', statId: 'ammoEfficiency', op: 'gte', target: 70, rank: 8, shape: '++' });
});

test('p: a planner link decodes to its state', () => {
  const s = decodeFrom('#p.weapon=Felarx&p.cls=rifle&p.want=critChance%7CcritDamage,multishot&p.neg=zoom&p.shape=any', 'p', decodePlanner, PLANNER);
  assert.deepEqual(s, {
    ...PLANNER, weapon: 'Felarx', cls: 'shotgun', want: ['critChance', 'multishot', ''], alts: [['critDamage'], [], []], negative: 'zoom', shape: 'any',
  });
});

test('v: a grader link decodes to its state, rows included (":l" locks a row)', () => {
  const s = decodeFrom('#v.weapon=Soma&v.cls=rifle&v.rank=8&v.rows=damage%3A%2B267.2%3Bmultishot%3A110%3Al', 'v', decodeGrader, GRADER);
  assert.deepEqual(s, {
    weapon: 'Soma', cls: 'rifle', rank: 8, curse: 'size',
    rows: [{ statId: 'damage', value: '+267.2' }, { statId: 'multishot', value: '110', locked: true }],
  });
});

// ---- round trips: decode(wire(encode(state))) is the state ----

test('r: round trips, for each view', () => {
  const table = { view: 'table', weapon: 'Soma', cls: 'rifle', shape: '+++-', rank: 3, statId: 'critChance', spStat: 'ammoMax', spValue: '' };
  assert.deepEqual(decodeRanges(wire('r', encodeRanges(table)), RANGES), table);
  const splice = { ...table, view: 'splice', spStat: 'multishot', spValue: '+120.5%' };
  assert.deepEqual(decodeRanges(wire('r', encodeRanges(splice)), RANGES), splice);
  // The compare view does not write its shape: it comes back as the default.
  const compare = { ...table, view: 'compare', statId: 'damage' };
  assert.deepEqual(decodeRanges(wire('r', encodeRanges(compare)), RANGES), { ...compare, shape: RANGES.shape });
  // The table view writes only what it shows.
  assert.deepEqual(Object.keys(encodeRanges(table)), ['view', 'weapon', 'cls', 'rank', 'shape']);
  assert.deepEqual(Object.keys(encodeRanges(compare)), ['view', 'weapon', 'cls', 'rank', 'stat']);
});

test('g: round trips, with and without a target and a shape', () => {
  const full = { weapon: 'Soma', cls: 'rifle', statId: 'damage', op: 'near', target: -12.5, rank: 0, shape: '+++-' };
  assert.deepEqual(decodeCalc(wire('g', encodeCalc(full)), CALC), full);
  const noWeapon = { weapon: '', cls: 'pistol', statId: 'multishot', op: 'lte', target: null, rank: 8, shape: '++' };
  assert.deepEqual(decodeCalc(wire('g', encodeCalc(noWeapon)), CALC), noWeapon);
  assert.equal('sh' in encodeCalc(noWeapon), false, "the default shape '++' is left out");
  assert.equal('t' in wire('g', encodeCalc(noWeapon)), false, 'no target: no t');
});

test('p: round trips, fresh and from your riven', () => {
  const fresh = {
    ...PLANNER, weapon: 'Felarx', cls: 'shotgun', spliced: 'ammoEfficiency', recipe: 'a+b',
    want: ['critChance', 'multishot', 'damage'], alts: [['critDamage', 'fireRate'], [], ['speed']], mins: ['100', '', '+50%'], ops: ['lte', 'gte', 'eq'],
    negative: 'zoom', negAlts: ['recoil'], negOp: 'lte', negMin: '30', shape: '+++-', splicedMin: '70', splicedOp: 'eq',
  };
  // A pick with no alternative that has a value goal needs its own slot's alts to be real stat ids.
  fresh.alts = [['critDamage', 'fireRate'], [], ['fireRate']];
  const back = decodePlanner(wire('p', encodePlanner(fresh)), PLANNER);
  assert.deepEqual(back, fresh);
  const mine = {
    ...fresh, from: 'mine', myPos: ['critChance', 'multishot', ''], myNeg: 'zoom', myVals: ['120.5', '', ''], myNegVal: '-31', myLocks: ['critChance', 'zoom'],
  };
  assert.deepEqual(decodePlanner(wire('p', encodePlanner(mine)), PLANNER), mine);
  assert.equal('mp' in encodePlanner(fresh), false, "the riven you have is written only for from=mine");
});

test('v: round trips, curse mode and locked rows', () => {
  const s = {
    weapon: 'Soma', cls: 'rifle', rank: 5, curse: 'mild',
    rows: [{ statId: 'damage', value: '+267.2%' }, { statId: 'multishot', value: '110', locked: true }, { statId: 'zoom', value: '-29.1' }, { statId: 'recoil', value: '' }],
  };
  assert.deepEqual(decodeGrader(wire('v', encodeGrader(s)), GRADER), s);
  assert.equal('curse' in encodeGrader({ ...s, curse: 'size' }), false);
  assert.equal(encodeRows(s.rows), 'damage:+267.2%;multishot:110:l;zoom:-29.1;recoil:');
  assert.deepEqual(decodeRows(encodeRows(s.rows)), s.rows);
});

test('a: round trips the weapon and every model setting', () => {
  const m = {
    ...defaultModel(), shape: '++-', mode: 1, scenario: 'slam', enemy: 'grineer', unit: 'lancer', level: 200, steelPath: true, armor: 2700,
    primed: true, burst: true, spread: true, energy: 500, shields: 300, uptime: 80, exposure: false,
    buffs: [BUFFS[0].id, BUFFS[1].id], builds: { [BUFFS[0].id]: 'x' }, strength: 150, duration: 120, panzer: 8, eximus: 9, heads: 70,
    valence: VALENCE_TYPES[0], valencePct: 40, incarnon: 'on', perks: [0, 2, 2, 0], perksOf: '?', arcane: '', combo: 'max', stanceCombo: 'Stance|Key|Combo',
    heavy: true, heavyAt: 9, nearby: 5, close: 12, clump: 70,
  };
  const picks = { weapon: 'Soma', cls: 'rifle', model: m };
  const back = decodePicks(wire('a', encodePicks(picks)), { weapon: '', cls: 'rifle', model: defaultModel() });
  assert.deepEqual(back, picks);
  // The defaults write nothing but the weapon and the always-written enemy / unit.
  const plain = wire('a', encodePicks({ weapon: 'Soma', cls: 'rifle', model: defaultModel() }));
  assert.deepEqual(plain, { weapon: 'Soma' });
  assert.deepEqual(decodePicks(plain, { weapon: '', cls: 'rifle', model: defaultModel() }).model, defaultModel());
  // No weapon: no model fields at all.
  assert.deepEqual(encodePicks({ weapon: '', cls: 'rifle', model: m }), { weapon: '' });
});

// ---- the old and odd forms ----

test('p: the old "id:value" min form means "at least"', () => {
  const s = decodeFrom('p.want=damage,multishot&p.min=damage:100,multishot:lte:30&p.neg=zoom&p.smin=70&p.nmin=lte:20', 'p', decodePlanner, PLANNER);
  assert.deepEqual(s.mins, ['100', '30', '']);
  assert.deepEqual(s.ops, ['gte', 'lte', 'gte']);
  assert.deepEqual([s.splicedOp, s.splicedMin], ['gte', '70'], 'a bare smin is "at least"');
  assert.deepEqual([s.negOp, s.negMin], ['lte', '20']);
  // An unknown op falls back to "at least".
  assert.deepEqual(decodeFrom('p.want=damage&p.min=damage:zz:5', 'p', decodePlanner, PLANNER).ops, ['gte', 'gte', 'gte']);
});

test('p: from=mine keeps the riven you have; its values follow the stats still there', () => {
  const s = decodeFrom('p.from=mine&p.mp=damage,bogus,multishot&p.mv=damage:150,multishot:90,zoom:5&p.ml=damage,x&p.mn=zoom&p.mnv=-9', 'p', decodePlanner, PLANNER);
  assert.equal(s.from, 'mine');
  assert.deepEqual(s.myPos, ['damage', 'multishot', '']);
  assert.deepEqual(s.myVals, ['150', '90', '']);
  assert.deepEqual(s.myLocks, ['damage']);
  assert.deepEqual([s.myNeg, s.myNegVal], ['zoom', '-9']);
});

// ---- malformed values: what happens today ----

test('malformed: an unknown weapon is ignored, the class and the rest still apply', () => {
  const r = decodeFrom('r.weapon=Nope&r.cls=pistol', 'r', decodeRanges, { ...RANGES, weapon: 'Soma' });
  assert.deepEqual([r.weapon, r.cls], ['Soma', 'pistol'], 'ranges: a class alone leaves the weapon');
  for (const [decode, prefix, d] of [[decodeCalc, 'g', CALC], [decodePlanner, 'p', PLANNER], [decodeGrader, 'v', GRADER]]) {
    const s = decodeFrom(`${prefix}.weapon=Nope&${prefix}.cls=pistol`, prefix, decode, { ...d, weapon: 'Soma' });
    assert.deepEqual([s.weapon, s.cls], ['', 'pistol'], `${prefix}: a class alone forgets the weapon`);
  }
  const a = decodeFrom('a.weapon=Nope', 'a', decodePicks, { weapon: '', cls: 'rifle', model: defaultModel() });
  assert.deepEqual([a.weapon, a.cls], ['', 'rifle']);
});

test('malformed: an unknown class or view or shape or op is dropped, the default stays', () => {
  assert.deepEqual(decodeFrom('r.cls=bogus&r.view=x&r.shape=q&r.stat=zzz&r.sstat=zzz', 'r', decodeRanges, RANGES), RANGES);
  assert.deepEqual(decodeFrom('g.cls=bogus&g.op=eq&g.sh=q&g.stat=zzz', 'g', decodeCalc, CALC), CALC);
  assert.deepEqual(decodeFrom('v.cls=bogus&v.curse=zz', 'v', decodeGrader, GRADER), GRADER);
  assert.deepEqual(decodeFrom('p.cls=bogus&p.shape=zz&p.from=zz', 'p', decodePlanner, PLANNER), PLANNER);
});

test('malformed: a bad stat id is dropped (a bad slot goes, the others stay)', () => {
  const p = decodeFrom('p.want=bogus,damage|nope|multishot,zoom&p.neg=zoom|nope&p.spliced=damage&p.mn=nope', 'p', decodePlanner, PLANNER);
  assert.deepEqual(p.want, ['damage', 'zoom', ''], 'a slot keeps its known stats; an empty one is dropped');
  assert.deepEqual(p.alts, [['multishot'], [], []]);
  assert.equal(p.negative, '', 'a curse list with an unknown stat is dropped whole');
  assert.equal(p.spliced, '', 'only a spliced stat can be the spliced pick');
  assert.equal(p.myNeg, '');
  assert.deepEqual(decodeRows('bogus:1;;damage;zoom:5:l'), [{ statId: 'damage', value: '' }, { statId: 'zoom', value: '5', locked: true }]);
  assert.equal(decodeRows('bogus:1;nope:2'), undefined, 'no known stat: no rows (the default rows stay)');
  assert.deepEqual(decodeFrom('v.rows=bogus:1', 'v', decodeGrader, { ...GRADER, rows: [{ statId: 'damage', value: '1' }] }).rows, [{ statId: 'damage', value: '1' }]);
});

test('malformed: junk numbers', () => {
  // Not a number, or out of range: the field is dropped.
  assert.equal(decodeFrom('r.rank=abc', 'r', decodeRanges, RANGES).rank, 8);
  assert.equal(decodeFrom('r.rank=9', 'r', decodeRanges, RANGES).rank, 8);
  assert.equal(decodeFrom('r.rank=-1', 'r', decodeRanges, RANGES).rank, 8);
  assert.equal(decodeFrom('g.t=abc', 'g', decodeCalc, { ...CALC, target: 5 }).target, 5);
  assert.equal(decodeFrom('g.t=', 'g', decodeCalc, { ...CALC, target: 5 }).target, 5);
  assert.equal(decodeFrom('g.t=Infinity', 'g', decodeCalc, { ...CALC, target: 5 }).target, 5);
  // A fractional rank is rounded; a target may be negative or fractional.
  assert.equal(decodeFrom('v.rank=2.6', 'v', decodeGrader, GRADER).rank, 3);
  assert.equal(decodeFrom('g.t=-0.25', 'g', decodeCalc, CALC).target, -0.25);
  // The spliced stat's typed value is cut to 12 characters.
  assert.equal(decodeFrom('r.sval=123456789012345', 'r', decodeRanges, RANGES).spValue, '123456789012');
  // The grader keeps at most MAX_ROWS rows.
  const five = 'damage:1;multishot:2;zoom:3;recoil:4;fireRate:5';
  assert.equal(MAX_ROWS, 4);
  assert.equal(decodeFrom(`v.rows=${five}`, 'v', decodeGrader, GRADER).rows.length, 4);
  // Model numbers: out-of-range or fractional counts fall back (some to the default, some to 0).
  const model = raw => decodeModel(raw, defaultModel());
  assert.equal(model({ lvl: '0' }).level, 150);
  assert.equal(model({ lvl: '10000' }).level, 150);
  assert.equal(model({ lvl: '12.5' }).level, 150);
  assert.equal(model({ en: '99999' }).energy, 0);
  assert.equal(model({ str: '1000' }).strength, 100);
  assert.equal(model({ up: '101' }).uptime, 50);
  assert.equal(model({ near: '0' }).nearby, 3, "0 is 'not given' for nearby and heavyAt");
  assert.equal(model({ close: '0' }).close, 0, 'but a real 0 for close');
  assert.equal(model({ valp: '99' }).valencePct, 60);
  assert.equal(model({ mode: 'abc' }).mode, -1);
  assert.equal(model({ perks: '0.2.9.x' }).perks, null);
  assert.deepEqual(model({ perks: '0.2.2.0' }).perks, [0, 2, 2, 0]);
  assert.equal(model({ val: 'nope' }).valence, 'best');
  assert.equal(model({ sc: 'nope' }).scenario, 'room');
  assert.equal(model({ enemy: 'Grineer!' }).enemy, '');
  assert.deepEqual(model({ buffs: 'nope.alsonope' }).buffs, []);
});

test('malformed: empty links change nothing', () => {
  assert.deepEqual(decodeRanges({}, RANGES), RANGES);
  assert.deepEqual(decodeCalc({}, CALC), CALC);
  assert.deepEqual(decodePlanner({}, PLANNER), PLANNER);
  assert.deepEqual(decodeGrader({}, GRADER), GRADER);
  assert.deepEqual(decodePicks({}, { weapon: '', cls: 'rifle', model: defaultModel() }).model, defaultModel());
  // The planner is the one that resets: with any field present, from goes back to 'fresh'.
  assert.equal(decodePlanner({ shape: '++-' }, { ...PLANNER, from: 'mine' }).from, 'fresh');
  assert.equal(decodePlanner({}, { ...PLANNER, from: 'mine' }).from, 'mine');
});

test('decoders do not change the defaults they are given', () => {
  const d = structuredClone(PLANNER);
  decodePlanner(parseHash('p.want=damage,multishot&p.neg=zoom&p.from=mine', 'p'), d);
  assert.deepEqual(d, PLANNER);
  const m = defaultModel();
  decodeModel({ lvl: '200', sp: '1', perks: '0.2.2.0' }, m);
  assert.deepEqual(m, defaultModel());
});

test('p: each slot keeps its own minimum, even when stats repeat across slots', () => {
  const s = {
    ...PLANNER, want: ['critChance', 'damage', 'critChance'], alts: [['damage'], ['critChance'], []],
    mins: ['100', '50', '70'], ops: ['gte', 'lte', 'eq'],
  };
  const back = decodePlanner(wire('p', encodePlanner(s)), PLANNER);
  assert.deepEqual([back.mins, back.ops], [s.mins, s.ops]);
  // An empty slot in the middle: slots are counted as written in `want`.
  const gap = { ...PLANNER, want: ['damage', '', 'multishot'], mins: ['1', '', '2'], ops: ['gte', 'gte', 'lte'] };
  const g = decodePlanner(wire('p', encodePlanner(gap)), PLANNER);
  assert.deepEqual([g.want.slice(0, 2), g.mins.slice(0, 2), g.ops.slice(0, 2)], [['damage', 'multishot'], ['1', '2'], ['gte', 'lte']]);
});

test('p: a curse minimum is neither written nor read without a curse', () => {
  const s = { ...PLANNER, want: ['damage', '', ''], negative: '', negOp: 'lte', negMin: '20' };
  assert.equal(encodePlanner(s).nmin, '');
  const back = decodePlanner(wire('p', encodePlanner(s)), PLANNER);
  assert.deepEqual([back.negOp, back.negMin], ['gte', '']);
  // An old link that carries one anyway: ignored.
  const old = decodeFrom('p.want=damage&p.nmin=lte:20', 'p', decodePlanner, PLANNER);
  assert.deepEqual([old.negOp, old.negMin], ['gte', '']);
  const withCurse = decodeFrom('p.want=damage&p.neg=zoom&p.nmin=lte:20', 'p', decodePlanner, PLANNER);
  assert.deepEqual([withCurse.negOp, withCurse.negMin], ['lte', '20']);
});
