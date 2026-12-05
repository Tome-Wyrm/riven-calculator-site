// @ts-check
// The "Load example" riven for each empty section: its fields as they would sit in the page's link
// (the url-v1 field names), run through the same decoders as a link, so a bad name is dropped the way a
// bad link is and a test can catch it. The weapon in an example is only that section's (see `bind.carry`).

import { decodeCalc, decodePlanner, decodeRanges, decodeGrader } from './url-v1.js';

/** @typedef {Record<string, string>} Fields */

/** @type {{g: Fields, v: Fields, p: Fields, rSplice: Fields}} */
export const EXAMPLES = {
  // Tenet Agendus: Parry Angle at least 100% is only reachable on a ++- riven, which always gets there.
  g: { weapon: 'Tenet Agendus', stat: 'parryAngle', op: 'gte', t: '100' },
  // A Soma riven as the game shows it.
  v: { weapon: 'Soma', rows: 'damage:+267.2;electricity:+138.7;ammoMax:-31.7' },
  // Felarx: a Viral riven with Cold and Toxin as the positives and a Critical Chance curse, any shape.
  p: { weapon: 'Felarx', spliced: 'viral', want: 'cold,toxin', neg: 'critChance', shape: 'any' },
  // Ammo Maximum -58.5 on a ++- riven is in range for a shotgun, but not for a rifle.
  rSplice: { view: 'splice', weapon: 'Felarx', shape: '++-', sstat: 'ammoMax', sval: '-58.5' },
};

/**
 * An example as a section's state: the decoder's result over `defaults`. The caller applies the weapon
 * and class through the section's binding, not through the shared weapon.
 * @template T
 * @param {'g' | 'v' | 'p' | 'rSplice'} key @param {T} defaults the section's current state
 * @returns {T}
 */
export function decodeExample(key, defaults) {
  const decode = /** @type {(f: Fields, d: any) => any} */ ({ g: decodeCalc, v: decodeGrader, p: decodePlanner, rSplice: decodeRanges }[key]);
  return decode(EXAMPLES[key], defaults);
}
