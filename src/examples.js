// @ts-check
// The "Load example" riven for each empty section: its fields as they would sit in the page's link
// (the url-v1 field names), run through the same decoders as a link, so a bad name is dropped the way a
// bad link is and a test can catch it. The weapon in an example is only that section's (see `bind.carry`).

import { WEAPONS } from './data/weapons.js';
import { STAT_BY_ID, SHAPES } from './data/stats.js';
import { range } from './engine.js';
import { decodeCalc, decodePlanner, decodeRanges, decodeGrader } from './url-v1.js';

/** @typedef {Record<string, string>} Fields */

/** @type {{g: Fields, v: Fields, p: Fields, rSplice: Fields}} */
export const EXAMPLES = {
  // Tenet Agendus: Parry Angle at least 100% is only reachable on a ++- riven, which always gets there.
  g: { weapon: 'Tenet Agendus', stat: 'parryAngle', op: 'gte', t: '100' },
  // A Soma riven as the game shows it.
  v: { weapon: 'Soma', rows: 'damage:+267.2;electricity:+138.7;ammoMax:-31.7' },
  // Felarx: a Viral riven with Cold and Toxin as the positives and a Critical Chance curse. The shape is the
  // viewer's: the stats shown are trimmed to what that shape holds (see plannerStats).
  p: { weapon: 'Felarx', spliced: 'viral', want: 'cold,toxin', neg: 'critChance' },
  // Ammo Maximum, as a curse where the shape has one. The value comes from the viewer's shape and rank (spliceValue).
  rSplice: { view: 'splice', weapon: 'Felarx', sstat: 'ammoMax' },
};

/**
 * The planner example's stats for a shape: the spliced stat counts as a positive, so a 2-positive shape
 * keeps Viral and one stat, and a shape without a curse has none.
 * @param {string} shape  '++', '++-', '+++', '+++-', 'any', or '' (none chosen yet: the full example)
 * @returns {{want: string, neg: string}}
 */
export function plannerStats(shape) {
  const three = shape === '+++' || shape === '+++-' || shape === 'any' || shape === '';
  const curse = shape === '++-' || shape === '+++-' || shape === 'any' || shape === '';
  return { want: three ? 'cold,toxin' : 'cold', neg: curse ? 'critChance' : '' };
}

/**
 * A Splice lookup value that is in range for the stat on this class, shape and rank: the old example
 * value (-58.5) when it fits, else the nearest value that does. Shapes without a curse use the middle of
 * the positive range. Rounded to the one decimal the game shows.
 * @param {string} statId @param {import('./data/stats.js').WeaponClass} cls @param {string} shape @param {number} rank
 * @returns {string}
 */
export function spliceValue(statId, cls, shape, rank) {
  const sh = /** @type {import('./data/stats.js').Shape} */ (shape);
  const sign = SHAPES[sh].malus !== null ? '-' : '+';
  const { lo, hi } = range(STAT_BY_ID[statId], cls, sh, sign, rank);
  const inLo = Math.ceil(lo * 10) / 10;
  const inHi = Math.floor(hi * 10) / 10;
  const v = sign === '-' ? Math.min(Math.max(-58.5, inLo), inHi) : Math.round(((lo + hi) / 2) * 10) / 10;
  return String(v);
}

/**
 * An example as a section's state: the decoder's result over `defaults`. The caller applies the weapon
 * and class through the section's binding, not through the shared weapon.
 * @template T
 * @param {'g' | 'v' | 'p' | 'rSplice'} key @param {T} defaults the section's current state
 * @returns {T}
 */
export function decodeExample(key, defaults) {
  const decode = /** @type {(f: Fields, d: any) => any} */ ({ g: decodeCalc, v: decodeGrader, p: decodePlanner, rSplice: decodeRanges }[key]);
  const d = /** @type {any} */ (defaults);
  /** @type {Fields} */
  let fields = EXAMPLES[key];
  // The viewer's shape stays; from a planner with none chosen yet the example picks +++- (all four boxes).
  if (key === 'p') fields = { ...fields, ...plannerStats(d.shape), shape: d.shape || '+++-' };
  if (key === 'v') fields = { ...fields, rank: '8' };   // its values are a max-rank riven's
  if (key === 'rSplice') {
    const cls = WEAPONS.find(w => w[0] === fields.weapon)?.[1];
    fields = { ...fields, sval: spliceValue(fields.sstat, /** @type {any} */ (cls), d.shape, d.rank) };
  }
  return decode(fields, defaults);
}
