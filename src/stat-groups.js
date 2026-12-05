// @ts-check
// Which group each stat belongs to in a stat list. Pure: used by select() to emit <optgroup>s.

import { STAT_BY_ID, STATS } from './data/stats.js';

/** Group labels in display order. */
export const GROUPS = ['Core', 'Elements', 'Faction damage', 'Gun', 'Melee', 'Spliced'];

/** @type {Record<string, string>} ordinary stat id -> group (spliced stats are all in "Spliced") */
const GROUP_OF = {
  damage: 'Core', critChance: 'Core', critDamage: 'Core', multishot: 'Core', fireRate: 'Core',
  statusChance: 'Core', statusDuration: 'Core', impact: 'Core', puncture: 'Core', slash: 'Core',
  cold: 'Elements', electricity: 'Elements', heat: 'Elements', toxin: 'Elements',
  corpus: 'Faction damage', grineer: 'Faction damage', infested: 'Faction damage',
  ammoMax: 'Gun', magazine: 'Gun', reloadSpeed: 'Gun', recoil: 'Gun', zoom: 'Gun', projectileSpeed: 'Gun', punchThrough: 'Gun',
  additionalCombo: 'Melee', chanceToGainCombo: 'Melee', comboDuration: 'Melee', slideCrit: 'Melee',
  finisher: 'Melee', heavyEfficiency: 'Melee', initialCombo: 'Melee', range: 'Melee',
};

/** The group a stat is listed under. @param {import('./data/stats.js').Stat} stat */
export const statGroup = stat => (stat.spliced ? 'Spliced' : GROUP_OF[stat.id]);

/** The group of a stat id, or undefined for a blank choice ("—", "Don't care", "None"). @param {string} id */
export const groupOfId = id => (STAT_BY_ID[id] ? statGroup(STAT_BY_ID[id]) : undefined);

/** @type {Record<string, string[]>} short names players use, so "CC" finds Critical Chance */
const ALIASES = {
  critChance: ['CC'], critDamage: ['CD'], statusChance: ['SC'], statusDuration: ['SD'], multishot: ['MS'],
  fireRate: ['FR', 'Attack Speed'], impact: ['IPS'], puncture: ['IPS'], slash: ['IPS'],
  damage: ['Dmg'], reloadSpeed: ['RS'], magazine: ['Mag'], ammoMax: ['Ammo'], recoil: ['Recoil'],
  corpus: ['Faction'], grineer: ['Faction'], infested: ['Faction'],
};

/** Aliases for a stat id (none for a blank choice). @param {string} id */
export const aliasesOfId = id => ALIASES[id] ?? [];

/** Every stat id the table lists, for tests. */
export const ALL_IDS = STATS.map(s => s.id);

/**
 * Splits options into groups. Options with no group (blank choices) come first, ungrouped (label null);
 * then the groups in GROUPS order, each keeping the options' own order. Empty groups are left out.
 * @param {[string, string][]} options  [value, text]
 * @param {(value: string) => string | undefined} groupOf
 * @returns {{label: string | null, options: [string, string][]}[]}
 */
export function groupOptions(options, groupOf) {
  /** @type {Map<string | null, [string, string][]>} */
  const by = new Map([[null, []]]);
  for (const o of options) {
    const g = groupOf(o[0]) ?? null;
    if (!by.has(g)) by.set(g, []);
    /** @type {[string, string][]} */ (by.get(g)).push(o);
  }
  const rank = (/** @type {string} */ g) => { const i = GROUPS.indexOf(g); return i < 0 ? GROUPS.length : i; };
  const labels = [...by.keys()].filter((g) => g !== null).sort((a, b) => rank(/** @type {string} */ (a)) - rank(/** @type {string} */ (b)));
  return [null, ...labels].map(label => ({ label, options: /** @type {[string, string][]} */ (by.get(label)) })).filter(g => g.options.length);
}

/**
 * The options in the order the groups list them, so each heading appears once (blank choices first).
 * @param {[string, string][]} options @param {(value: string) => string | undefined} [groupOf]
 */
export function orderedOptions(options, groupOf = groupOfId) {
  return groupOptions(options, groupOf).flatMap(g => g.options);
}
