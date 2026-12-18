// @ts-check
// Range viewer: the spreadsheet replacement. Two views over the engine:
//   table   — every stat for one class + shape (what the spreadsheet showed)
//   compare — one stat across all four shapes

import { CLASSES, MAX_RANK, ORDINARY, SPLICED, STAT_BY_ID } from '../data/stats.js';
import { SHAPE_ORDER, canRoll, range, format, quirks, weaponCanRoll, gradeRoll, displayValue, rollScore, letterGrade, inferSign } from '../engine.js';
import { WEAPONS } from '../data/weapons.js';
import { CLASS_LABEL, shapeName, shapeHelp, helpTip, el, statName, segmented, select, statOptions, weaponPicker, copyLinkButton, rerender, blankState, focusSummary, ipsOf, isBow, recipeText, onlyHereToggle, overrideLine, tableWrap } from './dom.js';
import { loadFields, saveFields } from './hash.js';
import { store } from './store.js';
import { sectionBinding } from './binding.js';
import { fitUntouched } from '../choices.js';
import { statPicker } from './combobox.js';
import { LEAD, isBlankSplice } from '../blank.js';
import { decodeExample } from '../examples.js';
import { decodeRanges, encodeRanges } from '../url-v1.js';
import { partnersOf, splicedValue, splicesOf } from '../splice.js';
import { factionDisplay, parseShown, quirkLines } from '../ui-math.js';

/** @typedef {import('../data/stats.js').Stat} Stat */
/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('../data/stats.js').Shape} Shape */
/** @typedef {import('../engine.js').Sign} Sign */

// The weapon and class come from the store (shared, or this section's own with "Only here"); state keeps a copy for rendering.
const bind = sectionBinding(store, 'r');

const state = {
  view: /** @type {'table' | 'compare' | 'splice'} */ ('table'),
  weapon: '',
  cls: /** @type {WeaponClass} */ ('rifle'),
  shape: /** @type {Shape} */ ('++-'),
  rank: MAX_RANK,
  statId: 'critChance',
  spStat: 'ammoMax',
  spValue: '',
};

/**
 * One range cell: "+120.3% to +147.0%", or a dash when that sign can't roll.
 * Faction stats also show the equivalent percent, like the spreadsheet's "like Roar" row.
 * @param {Stat} stat @param {WeaponClass} cls @param {Shape} shape @param {Sign} sign
 */
function rangeCell(stat, cls, shape, sign) {
  if (!canRoll(stat, cls, shape, sign)) return el('td', { class: 'na' }, ['—']);
  const r = range(stat, cls, shape, sign, state.rank);
  const f = stat.unit === 'mult' ? factionDisplay(r.at0, r.at1) : null;
  const kids = [f ? f.main : `${format(stat, r.at0)} to ${format(stat, r.at1)}`];
  if (f) kids.push(el('span', { class: 'sub' }, [f.percent]));
  if (weaponCanRoll(stat, ipsOf(state.weapon)) === '?') {
    kids.push(el('span', { class: 'sub' }, [`May not roll on ${state.weapon}`]));
  }
  if (weaponCanRoll(stat, ipsOf(state.weapon)) === 'v') {
    kids.push(el('span', { class: 'sub vintage' }, [`Vintage on ${state.weapon}: older rivens only`]));
  }
  for (const line of quirkLines(stat, quirks(stat, cls, isBow(state.weapon)), r.at0, r.at1)) {
    kids.push(el('span', { class: 'sub' }, [line]));
  }
  return el('td', { class: sign === '+' ? 'pos' : 'neg' }, kids);
}

/** Stats the class can't roll, kept aside (src/choices.js), and the weapon and class the stats were last fitted to. */
const hidden = /** @type {{statId?: import('../choices.js').Hidden, spStat?: import('../choices.js').Hidden}} */ ({});
let fitKey = '';
/** The defaults, and whether the viewer has picked either stat. An untouched stat follows the class and is not written to the link. */
const DEFAULT_STAT = { statId: 'critChance', spStat: 'ammoMax' };
const touched = { statId: false, spStat: false };

/** What each view is for: one muted line under the controls. */
const VIEW_NOTE = {
  table: 'Every stat’s possible positive and negative values for a weapon class.',
  compare: 'One stat’s range on each of the four shapes, side by side.',
  splice: 'Enter a stat and value from one parent riven to see what it can splice into.',
};

/** The technical part of the Splice lookup, behind its "?". */
const SPLICE_HELP = 'Enter the value the game shows on that parent riven, not a ±10% roll percentage. Type a curse with its minus sign, like -58.5. Pick that riven’s shape and rank, because the same value is a different roll on each. The table lists the stats it can splice into and the least value each one inherits. The other parent may give a better roll, so a result can be higher.';

function controls() {
  const set = (/** @type {Partial<typeof state>} */ patch) => { Object.assign(state, patch); render(); };
  const ranks = Array.from({ length: MAX_RANK + 1 }, (_, r) => /** @type {[string, string]} */ ([String(r), String(r)]));
  // A stat the class can't roll is hidden, not deleted, in every view, and comes back with a fitting class.
  const key = `${state.cls}|${state.weapon}`, restore = fitKey !== '' && key !== fitKey;
  fitKey = key;
  const spOpts = statOptions(ORDINARY, state.cls, ipsOf(state.weapon));
  const statOpts = statOptions([...ORDINARY, ...SPLICED], state.cls, ipsOf(state.weapon));
  [state.spStat, hidden.spStat] = fitUntouched(state.spStat, hidden.spStat, spOpts.map(o => o[0]), DEFAULT_STAT.spStat, touched.spStat, restore);
  [state.statId, hidden.statId] = fitUntouched(state.statId, hidden.statId, statOpts.map(o => o[0]), DEFAULT_STAT.statId, touched.statId, restore);
  const items = [
    segmented('View', ['table', 'compare', 'splice'], state.view, v => set({ view: /** @type {any} */ (v) }),
      v => ({ table: 'All stats', compare: 'Compare shapes', splice: 'Splice lookup' }[v] ?? v)),
    weaponPicker(WEAPONS, state.weapon, (weapon, cls) => bind.pick(weapon, cls)),
    segmented('Weapon class', CLASSES, state.cls, v => bind.pick('', /** @type {WeaponClass} */ (v)),
      v => CLASS_LABEL[/** @type {WeaponClass} */ (v)]),
    onlyHereToggle(bind),
  ];
  if (state.view === 'splice') {
    const opts = spOpts;
    items.push(el('span', { class: 'shape-field' }, [segmented('Shape', SHAPE_ORDER, state.shape, v => set({ shape: /** @type {Shape} */ (v) }), undefined, undefined, undefined, { names: shapeName }), shapeHelp('shape-ranges')]));
    items.push(statPicker('Stat', opts, state.spStat, v => { touched.spStat = true; set({ spStat: v }); }));
    const input = /** @type {HTMLInputElement} */ (el('input', { type: 'text', value: state.spValue, placeholder: 'e.g. -58.5', inputmode: 'decimal', 'aria-label': 'Value shown', 'data-key': 'sp-value',
      ...(spProblem() ? { 'aria-invalid': 'true', 'aria-describedby': SP_PROBLEM } : {}) }));
    // After the focus has moved on (with Tab, `change` comes first, and the re-render must not take the focus back).
    input.addEventListener('change', () => { const v = input.value; setTimeout(() => set({ spValue: v }), 0); });
    items.push(el('label', { class: 'field target' }, [el('span', {}, ['Value shown']), input]));
  } else if (state.view === 'table') {
    items.push(el('span', { class: 'shape-field' }, [segmented('Shape', SHAPE_ORDER, state.shape, v => set({ shape: /** @type {Shape} */ (v) }), undefined, undefined, undefined, { names: shapeName }), shapeHelp('shape-ranges')]));
  } else {
    const opts = statOpts;
    items.push(statPicker('Stat', opts, state.statId, v => { touched.statId = true; set({ statId: v }); }));
  }
  items.push(select('Rank', ranks, String(state.rank), v => set({ rank: Number(v) })));
  return el('div', { class: 'controls' }, items);
}

const BASE_ICONS = ['heat', 'cold', 'electricity', 'toxin'];

/**
 * A spliced stat's recipe: the game's element icons for a combined element (Heat + Cold for
 * Blast), text otherwise.
 * @param {Stat} s @param {WeaponClass} cls
 */
function recipe(s, cls) {
  const pair = s.from?.[0];
  if (pair && s.from?.length === 1 && pair.every(id => BASE_ICONS.includes(id))) {
    return el('span', { class: 'sub recipe' }, pair.flatMap((id, i) => [
      ...(i ? [' + '] : []),
      el('img', { src: `img/dmg/${id}.png`, alt: statName(STAT_BY_ID[id], cls), title: statName(STAT_BY_ID[id], cls), class: 'dmg-icon' }),
    ]));
  }
  return el('span', { class: 'sub' }, [recipeText(s, cls, STAT_BY_ID)]);
}

/** "Damage to Corpus", "Damage to Grineer" → "Damage to Corpus / Grineer". @param {string[]} names */
function joinNames(names) {
  const prefix = 'Damage to ';
  return names.length > 1 && names.every(n => n.startsWith(prefix))
    ? prefix + names.map(n => n.slice(prefix.length)).join(' / ')
    : names.join(' / ');
}

/** @param {string} title @param {Stat[]} stats */
function section(title, stats) {
  const { cls, shape } = state;
  // Stats whose ranges show exactly the same (Heat / Cold / Electricity / Toxin, the faction stats…)
  // share one row. Of the spliced stats only faction damage merges (each recipe listed under the
  // row): the others keep their own rows, so their recipes stay clear.
  /** @type {{stats: Stat[], cells: HTMLElement[], key: string}[]} */
  const groups = [];
  for (const s of stats.filter(s => s.b[cls] !== undefined && weaponCanRoll(s, ipsOf(state.weapon)) !== 'n')) {
    const cells = [rangeCell(s, cls, shape, '+'), rangeCell(s, cls, shape, '-')];
    const own = s.spliced && s.unit !== 'mult';   // only spliced faction damage merges
    const key = own ? s.id : `${s.spliced}|` + cells.map(c => `${c.className}|${c.textContent}`).join('/');
    const same = groups.find(g => g.key === key);
    if (same) { same.stats.push(s); continue; }
    groups.push({ stats: [s], cells, key });
  }
  const rows = groups.map(g => {
    const names = g.stats.map(s => statName(s, cls));
    const head = [joinNames(names)];
    if (g.stats[0].spliced) {
      head.push(...(g.stats.length === 1 ? [recipe(g.stats[0], cls)]
        : g.stats.map(s => el('span', { class: 'sub' }, [`${statName(s, cls).replace(/^Damage to /, '')}: ${recipeText(s, cls, STAT_BY_ID).replace(/Damage to /g, '')}`]))));
    }
    return el('tr', {}, [el('th', { scope: 'row' }, head), ...g.cells]);
  });
  if (rows.length === 0) return null;
  return el('tbody', {}, [el('tr', { class: 'group' }, [el('th', { colspan: '3', scope: 'colgroup' }, [title])]), ...rows]);
}

function tableView() {
  const isFaction = (/** @type {Stat} */ s) => s.unit === 'mult';
  // A combined element is spliced from two base elements.
  const BASE_ELEMENTS = ['heat', 'cold', 'electricity', 'toxin'];
  const PHYSICAL = ['impact', 'puncture', 'slash'];
  const isElement = (/** @type {Stat} */ s) => !!s.from?.[0].every(id => BASE_ELEMENTS.includes(id));
  const COMBO = ['comboDuration', 'additionalCombo', 'initialCombo', 'chanceToGainCombo'];
  /** Combo stats last, in COMBO order; everything else alphabetical by the name shown. */
  const byOtherOrder = (/** @type {Stat} */ a, /** @type {Stat} */ b) => {
    const ca = COMBO.indexOf(a.id), cb = COMBO.indexOf(b.id);   // -1 for non-combo stats
    if (ca !== cb) return ca - cb;
    return statName(a, state.cls).localeCompare(statName(b, state.cls));
  };
  const isDamage = (/** @type {Stat} */ s) =>
    s.id === 'damage' || BASE_ELEMENTS.includes(s.id) || PHYSICAL.includes(s.id);
  const sections = [
    // Damage, base elements and physical types, in data order; then faction damage.
    section('Damage', ORDINARY.filter(isDamage)),
    section('Faction Damage', ORDINARY.filter(isFaction)),
    section('Other Stats', ORDINARY.filter(s => !isDamage(s) && !isFaction(s))
      // Alphabetical by the name shown, so melee's "Attack Speed" sorts under A. The melee combo
      // stats go last as one block.
      .sort(byOtherOrder)),
    section('Spliced (Always Positive)', SPLICED.filter(s => !isFaction(s) && !isElement(s))),
    section('Spliced Elements', SPLICED.filter(isElement)),
    section('Spliced Faction Damage', SPLICED.filter(isFaction)),
  ].filter(x => x !== null);
  const head = el('thead', {}, [el('tr', {}, [el('th', { scope: 'col' }, ['Stat']), el('th', { scope: 'col' }, ['Positive']), el('th', { scope: 'col' }, ['Negative'])])]);
  return tableWrap([el('table', { class: 'ranges compact' }, [head, ...sections])]);
}

function compareView() {
  const stat = STAT_BY_ID[state.statId];
  const recipe = stat.spliced ? [el('p', { class: 'note' }, [`Spliced from ${recipeText(stat, state.cls, STAT_BY_ID)}.`])] : [];
  const rows = SHAPE_ORDER.map(shape =>
    el('tr', {}, [el('th', { scope: 'row' }, [shape]), rangeCell(stat, state.cls, shape, '+'), rangeCell(stat, state.cls, shape, '-')]));
  const head = el('thead', {}, [el('tr', {}, [el('th', { scope: 'col' }, ['Shape ', shapeHelp('shape-compare')]), el('th', { scope: 'col' }, ['Positive']), el('th', { scope: 'col' }, ['Negative'])])]);
  return el('div', {}, [...recipe, tableWrap([el('table', { class: 'ranges compact' }, [head, el('tbody', {}, rows)])])]);
}

/**
 * Splice lookup: given a stat's shown value (its sign is the value's), what it splices into. The
 * spliced stat takes the better of its two parents' rolls, so with the other parent unknown it
 * is at least this roll's value, up to the best roll.
 */
/** The id of the lookup's warning, which the value box points to (aria-describedby) while the value is wrong. */
const SP_PROBLEM = 'sp-problem';

/** Whether the value typed in the lookup is wrong for the stat and shape (the view then shows a warning). */
function spProblem() {
  const shown = parseShown(state.spValue);
  if (shown === null) return false;
  const stat = STAT_BY_ID[state.spStat];
  const sign = /** @type {Sign} */ (inferSign(stat, state.cls, shown));
  return !canRoll(stat, state.cls, state.shape, sign) || !gradeRoll(stat, state.cls, state.shape, sign, shown, state.rank).possible;
}

function spliceView() {
  const stat = STAT_BY_ID[state.spStat];
  const { cls, shape, rank } = state;
  const shown = parseShown(state.spValue);
  if (shown === null) return isBlankSplice({ spValue: state.spValue, spStatTouched: touched.spStat }) ? el('div') : el('p', { class: 'note' }, [LEAD.rSplice]);
  const sign = /** @type {Sign} */ (inferSign(stat, cls, shown));
  if (!canRoll(stat, cls, shape, sign)) return el('p', { class: 'note warn', id: SP_PROBLEM }, [`${statName(stat, cls)} can't be ${sign === '+' ? 'positive' : 'negative'} on a ${shape} riven.`]);
  const g = gradeRoll(stat, cls, shape, sign, shown, rank);
  if (!g.possible) {
    const r = range(stat, cls, shape, sign, rank);
    return el('p', { class: 'note warn', id: SP_PROBLEM }, [`${format(stat, shown)} is outside ${format(stat, r.at0)} to ${format(stat, r.at1)} (${shape}, rank ${rank}).`]);
  }
  const rows = splicesOf(stat.id, cls).map(s => {
    const partners = partnersOf(s, stat.id).map(id => statName(STAT_BY_ID[id], cls));
    const min = splicedValue(s, cls, shape, g, rank).text;
    return el('tr', {}, [
      el('th', { scope: 'row' }, [statName(s, cls), el('span', { class: 'sub' }, [`${statName(stat, cls)} + ${partners.join(' or ')}`])]),
      el('td', { class: 'pos' }, [`At least ${min}`]),
      el('td', { class: 'pos' }, [format(s, displayValue(s, cls, shape, '+', 1, rank))]),
      el('td', { class: 'grade' }, [letterGrade(rollScore((g.lo + g.hi) / 2))]),
    ]);
  });
  if (!rows.length) return el('p', { class: 'note' }, [`${statName(stat, cls)} doesn't splice into anything.`]);
  const head = el('thead', {}, [el('tr', {}, ['Splices into', 'If nothing better is on the riven', 'Best case', 'Grade of this roll'].map(h => el('th', { scope: 'col' }, [h])))]);
  return el('div', {}, [
    el('p', { class: 'note', 'data-summary': '' }, [`${format(stat, shown)} ${statName(stat, cls)} on a ${shape} riven is a ${letterGrade(rollScore((g.lo + g.hi) / 2))} roll. A curse counts by its size: a big curse splices into a big stat. The other parent could roll higher, so these are minimums.`]),
    tableWrap([el('table', { class: 'ranges compact' }, [head, el('tbody', {}, rows)])]),
  ]);
}

/** @type {HTMLElement} */
let root;

function render() {
  ({ weapon: state.weapon, cls: state.cls } = bind.effective());
  const body = state.view === 'table' ? tableView() : state.view === 'splice' ? spliceView() : compareView();
  const blank = state.view === 'splice' && parseShown(state.spValue) === null && isBlankSplice({ spValue: state.spValue, spStatTouched: touched.spStat });
  rerender(root, () => [...(blank ? [blankState({ lead: LEAD.rSplice, example: loadExample })] : []), controls(), ...[overrideLine(bind)].filter(x => x !== null), el('div', { class: 'note view-note' }, [VIEW_NOTE[state.view], ...(state.view === 'splice' ? [' ', helpTip('splice-lookup', 'the splice lookup', SPLICE_HELP)] : [])]), body, copyLinkButton('r')]);
  saveFields('r', encodeRanges({ ...state, ...(touched.statId ? {} : { statId: DEFAULT_STAT.statId }), ...(touched.spStat ? {} : { spStat: DEFAULT_STAT.spStat }) }));
}

/** "Load example" in the Splice lookup: fills the empty lookup; the weapon is this section's own (`carry`), and focus goes to the result. */
function loadExample() {
  Object.assign(state, decodeExample('rSplice', state));
  hidden.spStat = undefined;
  if (!bind.carry(state.weapon, state.cls)) render();
  focusSummary(root);
}

/** Applies the section's fields from the decoded URL. */
function restore() {
  Object.assign(state, decodeRanges(loadFields('r'), state));
  touched.statId = state.statId !== DEFAULT_STAT.statId;
  touched.spStat = state.spStat !== DEFAULT_STAT.spStat;
}

/** @param {HTMLElement} container */
export function mountRanges(container) {
  root = container;
  restore();
  render();
  store.subscribe(render);
}
