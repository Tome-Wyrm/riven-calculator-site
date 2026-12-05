import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, STATS, statsFor } from '../src/data/stats.js';
import { GROUPS, aliasesOfId, groupOfId, groupOptions, orderedOptions, statGroup } from '../src/stat-groups.js';

test('every stat is in exactly one known group', () => {
  for (const s of STATS) {
    const g = statGroup(s);
    assert.ok(GROUPS.includes(g), `${s.id} has group ${g}`);
    assert.equal(groupOfId(s.id), g);
  }
  assert.equal(groupOfId(''), undefined);
  assert.equal(groupOfId('none'), undefined);
});

test('the doc decisions: physicals in Core, spliced factions in Spliced', () => {
  for (const id of ['impact', 'puncture', 'slash']) assert.equal(groupOfId(id), 'Core');
  for (const id of ['orokin', 'scaldra', 'techrot', 'viral']) assert.equal(groupOfId(id), 'Spliced');
});

test('per class: each stat appears once, groups follow GROUPS order, order is stable', () => {
  for (const cls of CLASSES) {
    const options = statsFor(cls).map(s => /** @type {[string, string]} */ ([s.id, s.name]));
    const blank = /** @type {[string, string]} */ (['', '—']);
    const groups = groupOptions([blank, ...options], groupOfId);
    assert.equal(groups[0].label, null);
    assert.deepEqual(groups[0].options, [blank]);
    const ids = groups.flatMap(g => g.options.map(o => o[0])).filter(Boolean);
    assert.deepEqual([...ids].sort(), options.map(o => o[0]).sort());
    assert.equal(new Set(ids).size, ids.length);
    const labels = groups.slice(1).map(g => g.label);
    assert.deepEqual(labels, GROUPS.filter(g => labels.includes(g)));
    assert.deepEqual(groupOptions([blank, ...options], groupOfId), groups);
    // within a group the table order is kept
    for (const g of groups.slice(1)) {
      const idx = g.options.map(o => statsFor(cls).findIndex(s => s.id === o[0]));
      assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
    }
  }
});

test('groupOptions leaves empty groups out and puts unknown labels last', () => {
  const g = groupOptions([['a', 'A'], ['b', 'B']], v => (v === 'a' ? 'Zed' : 'Melee'));
  assert.deepEqual(g.map(x => x.label), ['Melee', 'Zed']);
});

test('aliases: the usual short names', () => {
  assert.deepEqual(aliasesOfId('critChance'), ['CC']);
  assert.ok(aliasesOfId('impact').includes('IPS') && aliasesOfId('slash').includes('IPS'));
  assert.deepEqual(aliasesOfId(''), []);
  for (const id of ['critDamage', 'statusChance', 'multishot', 'fireRate']) assert.ok(aliasesOfId(id).length);
});

test('orderedOptions: blank first, and every heading is one run', () => {
  const mixed = [['', "Don't care"], ['ammoEfficiency', 'Viral'], ['critChance', 'Critical Chance'], ['heat', 'Heat'], ['impact', 'Impact'], ['damage', 'Damage']];
  const out = orderedOptions(mixed);
  assert.equal(out[0][0], '');
  const seq = out.map(o => groupOfId(o[0]) ?? null);
  const runs = seq.filter((g, i) => g !== seq[i - 1]);
  assert.equal(new Set(runs).size, runs.length, `a heading repeats: ${runs}`);
  assert.equal(out.length, mixed.length);
});
