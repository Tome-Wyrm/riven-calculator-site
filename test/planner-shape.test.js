import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shownBoxes, maskTarget, shapeFits } from '../src/planner-shape.js';

const target = (o = {}) => ({
  want: ['cold', 'toxin', 'range'], alts: [['heat'], [], ['zoom']], mins: ['10', '', '5'], ops: ['gte', 'gte', 'lte'],
  negative: 'critChance', negAlts: ['zoom'], negOp: 'lte', negMin: '30', spliced: '', ...o,
});

test('shownBoxes: each shape shows the boxes it has', () => {
  assert.deepEqual(shownBoxes('++'), { positives: 2, negative: false });
  assert.deepEqual(shownBoxes('++-'), { positives: 2, negative: true });
  assert.deepEqual(shownBoxes('+++'), { positives: 3, negative: false });
  assert.deepEqual(shownBoxes('+++-'), { positives: 3, negative: true });
  assert.deepEqual(shownBoxes('any'), { positives: 3, negative: true });
  // A spliced stat takes a positive box.
  assert.deepEqual(shownBoxes('+++-', true), { positives: 2, negative: true });
  assert.deepEqual(shownBoxes('++', true), { positives: 1, negative: false });
  assert.deepEqual(shownBoxes('any', true), { positives: 2, negative: true });
  assert.deepEqual(shownBoxes('', true), { positives: 0, negative: false });
});

test('maskTarget: hidden boxes are emptied, shown ones kept, the input untouched', () => {
  const t = target();
  const m = maskTarget(t, '++');
  assert.deepEqual(m.want, ['cold', 'toxin', '']);
  assert.deepEqual(m.alts, [['heat'], [], []]);
  assert.deepEqual(m.mins, ['10', '', '']);
  assert.equal(m.negative, '');
  assert.deepEqual(m.negAlts, []);
  assert.equal(m.negMin, '');
  assert.deepEqual(t, target());   // switching back restores
  assert.deepEqual(maskTarget(t, '+++-'), t);
  assert.deepEqual(maskTarget(t, 'any'), t);
  assert.equal(maskTarget(t, '+++').negative, '');
  assert.equal(maskTarget(t, '++-').negative, 'critChance');
  assert.deepEqual(maskTarget(t, '++-').want, ['cold', 'toxin', '']);
});

test('shapeFits: shown positives plus the spliced stat must fit', () => {
  const two = target({ want: ['cold', 'toxin', ''] });
  assert.equal(shapeFits('++', two), true);
  assert.equal(shapeFits('++', { ...two, spliced: 'viral' }), false);
  assert.equal(shapeFits('+++', { ...two, spliced: 'viral' }), true);
  assert.equal(shapeFits('++', target()), true);   // the third is hidden, so it doesn't count
  assert.equal(shapeFits('+++', target({ spliced: 'viral' })), false);
  assert.equal(shapeFits('+++-', target({ spliced: 'viral' })), false);
});

test('no shape chosen yet shows no boxes at all', () => {
  assert.deepEqual(shownBoxes(''), { positives: 0, negative: false });
  const m = maskTarget(target(), '');
  assert.deepEqual(m.want, ['', '', '']);
  assert.equal(m.negative, '');
});
