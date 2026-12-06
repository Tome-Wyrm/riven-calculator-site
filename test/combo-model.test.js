import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterOptions, initialState, labelOf, reduce, visible } from '../src/ui/combo-model.js';

const O = [
  { value: '', label: "Don't care" },
  { value: 'critChance', label: 'Critical Chance', aliases: ['CC'] },
  { value: 'critDamage', label: 'Critical Damage', aliases: ['CD'] },
  { value: 'impact', label: 'Impact', aliases: ['IPS'] },
  { value: 'puncture', label: 'Puncture', aliases: ['IPS'] },
  { value: 'viral', label: 'Viral (spliced)' },
];
const key = (k, extra = {}) => ({ type: 'key', key: k, ...extra });
const step = (s, ev) => reduce(s, ev, O);

test('filter: substring, case-insensitive, aliases by prefix, order kept', () => {
  assert.equal(filterOptions(O, '').length, O.length);
  assert.deepEqual(filterOptions(O, 'crit').map(o => o.value), ['critChance', 'critDamage']);
  assert.deepEqual(filterOptions(O, 'DAM').map(o => o.value), ['critDamage']);
  assert.deepEqual(filterOptions(O, 'cc').map(o => o.value), ['critChance']);
  assert.deepEqual(filterOptions(O, 'ips').map(o => o.value), ['impact', 'puncture']);
  assert.deepEqual(filterOptions(O, 'spliced').map(o => o.value), ['viral']);
  assert.deepEqual(filterOptions(O, ' care ').map(o => o.value), ['']);
  assert.deepEqual(filterOptions(O, 'zzz'), []);
  assert.equal(labelOf(O, 'impact'), 'Impact');
  assert.equal(labelOf(O, 'nope'), '');
});

test('initial state shows the chosen label, closed', () => {
  const s = initialState(O, 'impact');
  assert.deepEqual(s, { open: false, text: 'Impact', typed: false, active: -1, committed: 'impact' });
  assert.equal(visible(s, O).length, O.length);
});

test('ArrowDown opens on the chosen option; Alt+ArrowDown opens without moving', () => {
  let r = step(initialState(O, 'impact'), key('ArrowDown'));
  assert.deepEqual([r.state.open, r.state.active, r.prevent], [true, 3, true]);
  r = step(initialState(O, 'impact'), key('ArrowDown', { altKey: true }));
  assert.deepEqual([r.state.open, r.state.active], [true, -1]);
  r = step(r.state, key('ArrowDown'));
  assert.equal(r.state.active, 0);
});

test('ArrowDown/ArrowUp/Home/End move while open and stop at the ends', () => {
  let s = { ...initialState(O, ''), open: true, active: 0 };
  s = step(s, key('ArrowDown')).state; assert.equal(s.active, 1);
  s = step(s, key('End')).state; assert.equal(s.active, 5);
  s = step(s, key('ArrowDown')).state; assert.equal(s.active, 5);
  s = step(s, key('ArrowUp')).state; assert.equal(s.active, 4);
  s = step(s, key('Home')).state; assert.equal(s.active, 0);
  s = step(s, key('ArrowUp')).state; assert.equal(s.active, 0);
  assert.equal(step(s, key('Home')).prevent, true);
});

test('ArrowUp opens on the last option; with nothing active it goes to the last', () => {
  assert.equal(step(initialState(O, ''), key('ArrowUp')).state.active, 5);
  assert.equal(step({ ...initialState(O, ''), open: true }, key('ArrowUp')).state.active, 5);
});

test('Home and End are left to the text cursor while closed', () => {
  for (const k of ['Home', 'End']) {
    const r = step(initialState(O, ''), key(k));
    assert.equal(r.prevent, undefined);
    assert.equal(r.state.open, false);
  }
});

test('typing opens the list, filters, and highlights the first match', () => {
  const r = step(initialState(O, ''), { type: 'input', text: 'crit' });
  assert.deepEqual([r.state.open, r.state.typed, r.state.active], [true, true, 0]);
  assert.deepEqual(visible(r.state, O).map(o => o.value), ['critChance', 'critDamage']);
  assert.equal(step(r.state, { type: 'input', text: 'zzz' }).state.active, -1);
});

test('Enter picks the highlighted option, closes, and is not passed on', () => {
  let s = step(initialState(O, ''), { type: 'input', text: 'crit' }).state;
  s = step(s, key('ArrowDown')).state;
  const r = step(s, key('Enter'));
  assert.equal(r.commit, 'critDamage');
  assert.equal(r.prevent, true);
  assert.deepEqual(r.state, { open: false, text: 'Critical Damage', typed: false, active: -1, committed: 'critDamage' });
});

test('Enter with nothing highlighted takes a single match, else does nothing', () => {
  const one = { ...step(initialState(O, ''), { type: 'input', text: 'viral' }).state, active: -1 };
  assert.equal(step(one, key('Enter')).commit, 'viral');
  const many = { ...step(initialState(O, ''), { type: 'input', text: 'crit' }).state, active: -1 };
  const r = step(many, key('Enter'));
  assert.equal(r.commit, undefined);
  assert.equal(r.state.open, true);
});

test('Enter while closed is not handled', () => {
  const r = step(initialState(O, ''), key('Enter'));
  assert.deepEqual([r.commit, r.prevent, r.state.open], [undefined, undefined, false]);
});

test('Escape reverts the text and closes; closed, it does nothing', () => {
  let s = step(initialState(O, 'impact'), { type: 'input', text: 'crit' }).state;
  const r = step(s, key('Escape'));
  assert.deepEqual(r.state, initialState(O, 'impact'));
  assert.equal(r.commit, undefined);
  assert.equal(r.prevent, true);
  assert.equal(step(initialState(O, 'impact'), key('Escape')).prevent, undefined);
});

test('Tab and other keys are not handled', () => {
  const s = step(initialState(O, ''), { type: 'input', text: 'cr' }).state;
  for (const k of ['Tab', 'a', 'Shift', 'ArrowLeft', ' ']) {
    const r = step(s, key(k));
    assert.deepEqual(r.state, s);
    assert.equal(r.prevent, undefined);
  }
});

test('blur takes a single match', () => {
  const s = step(initialState(O, ''), { type: 'input', text: 'viral' }).state;
  const r = step(s, { type: 'blur' });
  assert.equal(r.commit, 'viral');
  assert.equal(r.state.text, 'Viral (spliced)');
  assert.equal(r.state.open, false);
});

test('blur reverts on several matches, no match, or empty text', () => {
  for (const text of ['crit', 'zzz', '', '  ']) {
    const s = step(initialState(O, 'impact'), { type: 'input', text }).state;
    const r = step(s, { type: 'blur' });
    assert.equal(r.commit, undefined, text);
    assert.deepEqual(r.state, initialState(O, 'impact'), text);
  }
});

test('blur with the list opened but nothing typed just closes', () => {
  const s = step(initialState(O, 'impact'), { type: 'open' }).state;
  assert.equal(s.open, true);
  assert.equal(s.active, 3);
  const r = step(s, { type: 'blur' });
  assert.deepEqual(r.state, initialState(O, 'impact'));
  assert.equal(r.commit, undefined);
  assert.equal(step(initialState(O, ''), { type: 'blur' }).state.open, false);
});

test('picking by index (a click) commits that visible option', () => {
  const s = step(initialState(O, ''), { type: 'input', text: 'crit' }).state;
  const r = step(s, { type: 'pick', index: 1 });
  assert.equal(r.commit, 'critDamage');
  assert.equal(r.state.open, false);
  assert.equal(step(s, { type: 'pick', index: 9 }).commit, undefined);
});

test('blank choices are options: picking one commits the empty value', () => {
  const s = step(initialState(O, 'impact'), { type: 'open' }).state;
  const r = step(s, { type: 'pick', index: 0 });
  assert.equal(r.commit, '');
  assert.equal(r.state.text, "Don't care");
});

test('blur: an exact label wins over the single-match rule', () => {
  const opts = [...O, { value: 'damage', label: 'Damage' }, { value: 'meleeDamage', label: 'Melee Damage' }];
  const s = { ...initialState(opts, ''), open: true, typed: true, text: 'damage' };
  const r = reduce(s, { type: 'blur' }, opts);
  assert.equal(r.commit, 'damage');
  const r2 = reduce({ ...s, text: 'Critical Chance' }, { type: 'blur' }, opts);
  assert.equal(r2.commit, 'critChance');
  assert.equal(reduce({ ...s, text: 'crit' }, { type: 'blur' }, opts).commit, undefined);
});

test('blur by click and blur by Tab are the same event: exact label, then a single partial match', () => {
  const opts = [...O, { value: 'parryAngle', label: 'Parry Angle' }];
  const typed = text => ({ ...initialState(opts, ''), open: true, typed: true, text });
  assert.equal(reduce(typed('parry'), { type: 'blur' }, opts).commit, 'parryAngle');   // one option showing, not the full name
  assert.equal(reduce(typed('parry angle'), { type: 'blur' }, opts).commit, 'parryAngle');
  assert.equal(reduce(typed('imp'), { type: 'blur' }, opts).commit, 'impact');
  assert.equal(reduce(typed('crit'), { type: 'blur' }, opts).commit, undefined);       // two showing: dropped
  assert.equal(reduce(typed('zzz'), { type: 'blur' }, opts).commit, undefined);
});

test('filter: typed words start label words, in order', () => {
  const W = [
    { value: 'cc', label: 'Critical Chance' },
    { value: 'wcc', label: 'Weakpoint Critical Chance' },
    { value: 'cd', label: 'Critical Damage' },
    { value: 'pt', label: 'Punch Through' },
    { value: 'p', label: 'Puncture' },
  ];
  const f = q => filterOptions(W, q).map(o => o.value);
  assert.deepEqual(f('crit ch'), ['cc', 'wcc']);
  assert.deepEqual(f('Crit  CH'), ['cc', 'wcc']);
  assert.deepEqual(f('ch crit'), []);              // out of order
  assert.deepEqual(f('pun'), ['pt', 'p']);
  assert.deepEqual(f('pun thr'), ['pt']);
  assert.deepEqual(f('crit dam'), ['cd']);
  assert.deepEqual(f('ical ch'), ['cc', 'wcc']);   // plain substring still works ("ical ch" is inside the label)
  assert.deepEqual(f('zzz'), []);
  // A blur on "crit ch" is two matches: dropped, not guessed. On "crit dam" it is one: taken.
  const s = { open: true, text: 'crit dam', typed: true, active: 0, committed: '' };
  assert.equal(reduce(s, { type: 'blur' }, W).commit, 'cd');
  assert.equal(reduce({ ...s, text: 'crit ch' }, { type: 'blur' }, W).commit, undefined);
});
