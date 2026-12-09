// @ts-check
// Recommended rolls: pick a weapon and see what the community recommends on its riven (the Rolls &
// Resources sheet) and what Brozime does (his Top Rivens notes, for the weapons he covers), slot by
// slot, then plan any of them in the build planner. Below, for guns, what
// the damage model makes of each stat (src/ui/model.js).

import { STAT_BY_ID } from '../data/stats.js';
import { WEAPONS } from '../data/weapons.js';
import { LEAD, isBlankPicks } from '../blank.js';
import { PICKS_SOURCE, PICKS_UPDATED } from '../data/picks.js';
import { BROZIME_PICKS_SOURCE, BROZIME_PICKS_UPDATED } from '../data/brozime-picks.js';
import { pools } from '../cycle.js';
import { picksFor, pickFamily, brozimePick, plannable, forWeapon, topRoll, toTarget, noteText } from '../picks.js';
import { el, blankState, helpTip, rerender, statName, weaponPicker, copyLinkButton, ipsOf, recipeText, onlyHereToggle, overrideLine } from './dom.js';
import { loadFields, saveFields } from './hash.js';
import { store } from './store.js';
import { sectionBinding } from './binding.js';
import { openSection } from './sections.js';
import { loadTargetIntoPlanner } from './planner.js';
import { modelBlock, modelState, restoreModel } from './model.js';
import { decodeModel, encodeModel } from '../url-v1.js';
import { isOpen, setOpen } from './open-parts.js';

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('../picks.js').Pick} Pick */
/** @typedef {import('../picks.js').PickRow} PickRow */

// The weapon comes from the store (shared, or this section's own with "Only here"); state keeps a copy.
const bind = sectionBinding(store, 'a');

const state = {
  weapon: '',
  cls: /** @type {WeaponClass} */ ('rifle'),
  /** The stat chosen in each row: [positive 1, 2, 3, negative], null for none. */
  chosen: /** @type {(string | null)[][]} */ ([]),
};

/** @type {HTMLElement} */
let root;

/** Whether the damage analysis is open; kept as the section redraws and across reloads. The model is built only while it is. */
let analysisOpen = isOpen('analysis');

const ANALYSIS_LEAD = 'Community picks are what players recommend. The damage analysis is this site’s own calculation from a model, so the two can disagree.';
const ANALYSIS_ASSUMES = [
  'The model works out the best build it can find around each riven (eight mod slots, the riven in one, and an arcane), '
  + 'then judges it in fights against the target you set, at the gun’s sustained rate with reloads counted.',
  'Rolls are medians on the riven shape you set; spliced stats keep the better of two rolls, so theirs come out higher.',
  'The kind of fight (room clearing, single target, weak points, slam) decides what counts: on-kill stacks, weak point hits, how many enemies.',
  'It is a guide, not proof of a best riven. It cannot see ammo economy or your frame.',
  'Every setting and the full rules are under “How builds are judged” in the analysis.',
];

/** The collapsed damage analysis: what it is, what it assumes, then the model. @param {string} weapon @param {WeaponClass} cls */
function analysisBlock(weapon, cls) {
  const d = /** @type {HTMLDetailsElement} */ (el('details', { class: 'buffs analysis', ...(analysisOpen ? { open: '' } : {}) }, [
    el('summary', {}, ['Damage analysis (the site’s own calculation)']),
    ...(modelFor ? [
      el('p', { class: 'note' }, [
        'What this assumes ', helpTip('advisor-assumes', 'what the damage analysis assumes', ANALYSIS_ASSUMES.map(t => el('p', {}, [t]))),
        ' The Community column marks each stat against the picks above.']),
      ...modelBlock(weapon, cls, render),
    ] : []),
  ]));
  d.addEventListener('toggle', () => { if (d.open !== analysisOpen) { analysisOpen = d.open; setOpen('analysis', d.open); render(); } });
  return d;
}

/** @param {string} weapon */
const classOf = weapon => /** @type {WeaponClass} */ (WEAPONS.find(w => w[0] === weapon)?.[1]);

/** The weapon's rows (the sheet's, then Brozime's roll if he gives one) and stat pool. */
function current() {
  const sheet = picksFor(state.weapon, state.cls);
  const brozime = state.weapon ? brozimePick(state.weapon) : null;
  const { positive, negative } = pools(state.cls, ipsOf(state.weapon));
  return { rows: brozime ? [...sheet, brozime.row] : sheet, sheet, brozime, pool: { positive, negative } };
}

/** Sets the weapon and starts each row on its top roll. @param {string} weapon @param {WeaponClass} [cls] the class when there is no weapon */
function setWeapon(weapon, cls = classOf(weapon)) {
  state.weapon = weapon;
  state.cls = cls;
  const { rows, pool } = current();
  state.chosen = rows.map(row => {
    const top = topRoll(row, pool, state.cls, weapon);
    return [...top.positives, top.negative];
  });
}

/**
 * Picks a stat in one slot of a row (or clears it, picked again). A stat leaves any other slot that
 * has it, and a spliced stat leaves any other slot holding a spliced stat (one per riven).
 * @param {number} r @param {number} slot @param {string} id
 */
function choose(r, slot, id) {
  const row = state.chosen[r];
  if (row[slot] === id) { row[slot] = null; return; }
  if (slot < 3) {
    for (let i = 0; i < 3; i++) {
      const other = row[i];
      if (i !== slot && other && (other === id || (STAT_BY_ID[id].spliced && STAT_BY_ID[other].spliced))) row[i] = null;
    }
    if (row[3] === id) row[3] = null;
  } else if (row.slice(0, 3).includes(id)) {
    row[row.indexOf(id)] = null;
  }
  row[slot] = id;
}

/** The text on a chip: "Viral", "Electricity (for Melee Influence)", with stars. @param {Pick} p */
function chipLabel(p) {
  const name = p.stat === 'bane' ? 'Any faction damage' : STAT_BY_ID[p.stat ?? '']
    ? statName(STAT_BY_ID[/** @type {string} */ (p.stat)], state.cls) : p.code;
  return `${name}${p.mark}${p.note ? ` (${noteText(p.note)})` : ''}`;
}

/**
 * One slot's picks, in priority order: chips you can choose, "›" between tiers.
 * @param {PickRow['negatives']} tiers @param {number} r @param {number} slot @param {{positive: string[], negative: string[]}} pool
 */
function slotCell(tiers, r, slot, pool) {
  const negative = slot === 3;
  const kids = tiers.flatMap((tier, t) => [
    ...(t ? [el('span', { class: 'tier-sep', title: 'then', 'aria-label': 'then' }, ['›'])] : []),
    ...tier.map(p => {
      // ANY / NONE: any stat, or an empty slot.
      if (p.stat === 'any' || p.stat === 'none') {
        return el('span', { class: 'pick-chip open', title: p.stat === 'any' ? 'Any stat' : 'No stat: fewer positives is fine' },
          [`${p.stat === 'any' ? 'Any' : 'None'}${p.note ? ` (${p.note})` : ''}${p.mark}`]);
      }
      const ok = plannable(p, pool, state.cls, negative) && forWeapon(p, state.weapon);
      const stat = p.stat && p.stat !== 'bane' ? STAT_BY_ID[p.stat] : null;
      const why = !forWeapon(p, state.weapon) ? `For the ${p.note} variant only`
        : !ok ? (p.stat === 'bane' ? 'Any of the faction damage stats' : `Our data says ${state.weapon} can't roll this${negative ? ' as a negative' : ''}`)
          : stat?.spliced ? `Spliced, from ${recipeText(stat, state.cls, STAT_BY_ID)}` : '';
      const on = !!p.stat && state.chosen[r][slot] === p.stat;
      const b = el('button', {
        type: 'button', class: `pick-chip${negative ? ' neg' : ''}${stat?.spliced ? ' spliced' : ''}`,
        'aria-pressed': String(on), ...(why ? { title: why } : {}), ...(ok ? {} : { disabled: '' }),
      }, [chipLabel(p)]);
      b.addEventListener('click', () => { choose(r, slot, /** @type {string} */ (p.stat)); render(); });
      return b;
    }),
  ]);
  return el('td', {}, kids.length ? kids : [el('span', { class: 'pick-chip open' }, ['—'])]);
}

/**
 * One recommended row: its slots, its note, and a button to plan the chosen roll.
 * @param {PickRow} row @param {number} r @param {{positive: string[], negative: string[]}} pool
 * @param {string} title @param {(string | HTMLElement)[][]} [more]  further lines under the notes
 */
function rowCard(row, r, pool, title, more = []) {
  const chosen = state.chosen[r];
  const target = toTarget(chosen.slice(0, 3), chosen[3]);
  const plan = el('button', { type: 'button', class: 'copy-link plan-roll', ...(target.positives.length || target.spliced ? {} : { disabled: '' }) }, ['Plan this roll']);
  plan.addEventListener('click', () => loadTargetIntoPlanner({ weapon: state.weapon, cls: state.cls, ...target }));
  const lines = [
    ...row.positives.map((slot, i) => /** @type {const} */ ([`Positive ${i + 1}`, slot, i])),
    /** @type {const} */ (['Negative', row.negatives, 3]),
  ].filter(([, slot], i) => slot.length || i < 2);
  return el('div', { class: 'pick-row' }, [
    el('div', { class: 'pick-head' }, [el('h3', {}, [title]), plan]),
    el('table', { class: 'picks' }, [el('tbody', {}, lines.map(([label, slot, i]) =>
      el('tr', {}, [el('th', { scope: 'row' }, [label]), slotCell(slot, r, i, pool)])))]),
    ...row.notes.map(n => el('p', { class: 'note' }, [n])),
    ...more.map(line => el('p', { class: 'note' }, line)),
  ]);
}

/** Where a numbered roll comes from, on its own card (as Brozime's card says where his is from). */
const sheetCredit = () => ['From the ', el('a', { href: PICKS_SOURCE, target: '_blank', rel: 'noopener' }, ['Rolls & Resources sheet']),
  ` by Megrim, Valkyrial and Lia (based on the original by 44Bananas), copied ${PICKS_UPDATED}.`];

/** Brozime's roll, with what his table says around it. @param {NonNullable<ReturnType<typeof brozimePick>>} b @param {number} r @param {{positive: string[], negative: string[]}} pool */
function brozimeCard(b, r, pool) {
  const link = (/** @type {string} */ path, /** @type {string} */ text) => el('a', { href: `${BROZIME_PICKS_SOURCE}/${path}`, target: '_blank', rel: 'noopener' }, [text]);
  return rowCard(b.row, r, pool, "Brozime's roll", [[
    `${b.weapon !== state.weapon ? `He gives it for ${b.weapon}. ` : ''}`
    + (b.splice ? 'The first positive is spliced on, the rest in his order of priority. ' : 'Not spliced, so harder to roll; in his order of priority. ')
    + (b.row.positives.length < 3 ? 'Two positives on purpose. ' : ''),
    ...(b.harmless ? ['Negative: any ', link('Harmless+Riven+Negatives', 'harmless one'), '. '] : []),
    'From his ', link(`Top+Rivens/${b.page}`, 'Top Rivens'), ` notes, copied ${BROZIME_PICKS_UPDATED}.`,
  ]]);
}

/** Follows the store: a new weapon starts its rows over. */
function sync() {
  const { weapon, cls } = bind.effective();
  if (weapon !== state.weapon) setWeapon(weapon, cls);
  state.cls = weapon ? classOf(weapon) : cls;
}

/** The weapon the model block was built for, or null while it is not built. @type {{weapon: string, cls: WeaponClass} | null} */
let modelFor = null;

function render() {
  sync();
  const { rows, sheet, brozime, pool } = current();
  const family = state.weapon ? pickFamily(state.weapon) : undefined;
  const body = isBlankPicks(state.weapon) ? []
    : !rows.length ? [el('p', { class: 'note' }, [`No recommendations for ${state.weapon} yet.`])]
      : [
        el('p', { class: 'note' }, [
          `${family && family !== state.weapon ? `${state.weapon} shares the ${family} riven. ` : ''}`
          + 'Each slot lists its picks best first (› = then); picks in the same group are about as good. '
          + 'Dashed picks are spliced stats (hover for what splices into them). Click a pick to choose it, then plan that roll.']),
        ...(sheet.length ? [] : [el('p', { class: 'note' }, [`No recommendations for ${state.weapon} in the sheet yet.`])]),
        ...sheet.map((row, r) => rowCard(row, r, pool, r === 0 ? 'Roll 1 (best)' : `Roll ${r + 1}`, [sheetCredit()])),
        ...(brozime ? [brozimeCard(brozime, sheet.length, pool)] : []),
      ];
  const warning = el('p', { class: 'note warn picks-warning' }, [
    'This section is unfinished. Its numbers may be wrong and their accuracy is not guaranteed: use it at your own risk.']);
  // The damage model is the costly part: build it only while the section is open (see mountPicks).
  const details = root.closest('details');
  modelFor = state.weapon && analysisOpen && (!details || details.open) ? { weapon: state.weapon, cls: state.cls } : null;
  rerender(root, () => [
    warning,
    ...(isBlankPicks(state.weapon) ? [blankState({ lead: LEAD.a })] : []),
    el('div', { class: 'controls' }, [weaponPicker(WEAPONS, state.weapon, (weapon, cls) => bind.pick(weapon, cls)), onlyHereToggle(bind)]),
    ...[overrideLine(bind)].filter(x => x !== null),
    ...body,
    ...(state.weapon && !isBlankPicks(state.weapon) ? [el('p', { class: 'note' }, [ANALYSIS_LEAD]), analysisBlock(state.weapon, state.cls)] : []),
    copyLinkButton('a')]);
  saveFields('a', state.weapon ? encodeModel(modelState) : {});
}

/** @param {HTMLElement} container */
export function mountPicks(container) {
  root = container;
  restoreModel(decodeModel(loadFields('a'), modelState));
  render();
  store.subscribe(render);
  // Opening the section builds the model block if the weapon changed while it was closed.
  root.closest('details')?.addEventListener('toggle', () => {
    const details = /** @type {HTMLDetailsElement} */ (root.closest('details'));
    if (details.open && analysisOpen && !modelFor && state.weapon) render();
  });
}

/**
 * Shows a weapon's recommended rolls: the section takes that weapon (its own only if it differs from the
 * shared one), then opens like any section. @param {string} weapon
 */
export function showPicks(weapon) {
  bind.carry(weapon, classOf(weapon));
  openSection('a');
}

/** A "Recommended rolls for X" link, for a weapon that has some. @param {string} weapon @returns {HTMLElement[]} */
export function picksLink(weapon) {
  if (!weapon || !pickFamily(weapon)) return [];
  const b = el('button', { type: 'button', class: 'link-button picks-link' }, [`Recommended rolls for ${weapon}`]);
  b.addEventListener('click', () => showPicks(weapon));
  return [b];
}
