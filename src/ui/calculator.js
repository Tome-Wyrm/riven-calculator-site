// @ts-check
// Goal calculator: "can a <class> riven roll <op> <target> <stat>, and how likely is it?"

import { CLASSES, MAX_RANK, ORDINARY, SHAPES, SPLICED, STAT_BY_ID } from '../data/stats.js';
import { SHAPE_ORDER, canRoll, evaluateGoal, format, quirks, rollScore, weaponCanRoll } from '../engine.js';
import { WEAPONS } from '../data/weapons.js';
import { CLASS_LABEL, helpTip, SHAPE_NOTATION, el, statName, segmented, select, statOptions, weaponPicker, copyLinkButton, rerender, blankState, focusSummary, ipsOf, isBow, recipeText, onlyHereToggle, overrideLine, tableWrap, shapeBanner } from './dom.js';
import { loadFields, saveFields } from './hash.js';
import { store } from './store.js';
import { statPicker } from './combobox.js';
import { LEAD, isBlankCalc } from '../blank.js';
import { decodeExample } from '../examples.js';
import { sectionBinding } from './binding.js';
import { fitUntouched } from '../choices.js';
import { decodeCalc, encodeCalc } from '../url-v1.js';
import { parentText, roundedSpread } from '../splice.js';
import { factionDisplay, rollOfValue, valueOfScore, rollText, rollNeededText, targetGradeText } from '../ui-math.js';

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('../engine.js').Goal} Goal */
/** @typedef {import('../engine.js').ShapeResult} ShapeResult */

const OP_LABEL = { gte: 'At least', lte: 'At most', near: 'Closest to' };
const UNIT_SUFFIX = { pct: '%', pctNeg: '%', mult: '×', sec: 's', m: 'm', flat: '' };

// The weapon and class come from the store (shared, or this section's own with "Only here"); state keeps a copy for rendering.
const bind = sectionBinding(store, 'g');

const state = {
  weapon: '',
  cls: /** @type {WeaponClass} */ ('rifle'),
  statId: '',
  op: /** @type {Goal['op']} */ ('gte'),
  target: /** @type {number | null} */ (null),
  rank: MAX_RANK,
  // The shape the Value and Roll boxes convert on (a roll shows a different value on each shape).
  shape: /** @type {import('../data/stats.js').Shape} */ ('++'),
};

/** The roll (u) a value is on the conversion shape, or null when no roll shows it. @param {import('../data/stats.js').Stat} stat @param {number} v */
const rollOf = (stat, v) => rollOfValue(stat, v, state);

/** The value a roll on the ±10% scale shows on the conversion shape (as a buff, or as a curse
 * if the current target reads as one). @param {import('../data/stats.js').Stat} stat @param {number} score */
const valueOf = (stat, score) => valueOfScore(stat, score, state);

const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(x > 0 && x < 0.01 ? 2 : 1)}%`;

const roll = rollText;

/** A value as the calculator shows it (engine `format`). */
const shown = format;

/** "Roll ≥ 74%" style description of the u-interval that meets the goal. @param {ShapeResult} r */
const rollNeeded = r => rollNeededText(r, state.op);

/** The closest value, then muted lines under it: the percent it acts like (a faction stat) and "Off by 0.02". @param {import('../data/stats.js').Stat} stat @param {ShapeResult} r */
function closestText(stat, r) {
  const off = el('span', { class: 'sub' }, [`Off by ${(r.delta ?? 0).toFixed(stat.unit === 'mult' ? 2 : 1)}`]);
  if (stat.unit !== 'mult') return [format(stat, r.closest ?? 0), off];
  const f = factionDisplay(r.closest ?? 0);
  return [f.main, el('span', { class: 'sub' }, [f.percent]), off];
}

/** @param {ShapeResult} r @param {import('../data/stats.js').Stat} stat */
function resultCell(r, stat) {
  if (!r.possible) return el('td', { class: 'na' }, ["Can't roll"]);
  if (state.op === 'near') {
    const hit = (r.delta ?? Infinity) < 0.05;
    return el('td', { class: hit ? 'ok' : 'miss' },
      hit ? ['Exact'] : closestText(stat, r));
  }
  return el('td', { class: r.feasible ? 'ok' : 'miss' }, [r.feasible ? 'Yes' : 'No']);
}

/** @param {ReturnType<typeof evaluateGoal>} res @param {import('../data/stats.js').Stat} stat */
function summary(res, stat) {
  const best = res.results.find(r => r.best);
  const name = statName(stat, state.cls);
  if (!best) return `${CLASS_LABEL[state.cls]} rivens can't roll that ${name} goal on any shape.`;
  if (state.op === 'near') {
    return (best.delta ?? 0) < 0.05
      ? `Best: ${best.shape}, which can hit ${shown(stat, state.target)} exactly with a ${roll(best.closestU ?? 0)} roll.`
      : `Nothing reaches ${shown(stat, state.target)} exactly. Closest: ${best.shape} at ${shown(stat, best.closest ?? 0)}.`;
  }
  const feasible = res.results.filter(r => r.feasible).map(r => r.shape);
  return `Best: ${best.shape} (${pct(best.probability)} of rolls). Possible on ${feasible.join(', ')}.`;
}

/** A stat the class can't roll is hidden, not deleted: it comes back with a fitting class (src/choices.js). */
let hiddenStat = /** @type {import('../choices.js').Hidden | undefined} */ (undefined);
let fitKey = '';
/** Whether the viewer has picked the stat. Until then it follows the class (the first stat) and is not written to the link. */
let statTouched = false;

/** The "?" on the calculator's shape banner. */
const CONVERT_HELP = 'The same roll shows a different value on each shape. This only changes how the value you type converts to the ±10% roll, and back. It does not choose which shapes are checked: the results list every shape.';

function controls() {
  const set = (/** @type {Partial<typeof state>} */ patch) => { Object.assign(state, patch); render(); };
  const stats = statOptions([...ORDINARY, ...SPLICED], state.cls, ipsOf(state.weapon), false);
  const key = `${state.cls}|${state.weapon}`;
  [state.statId, hiddenStat] = fitUntouched(state.statId, hiddenStat, stats.map(s => s[0]), '', statTouched, fitKey !== '' && key !== fitKey);
  fitKey = key;
  const stat = STAT_BY_ID[state.statId];

  const input = /** @type {HTMLInputElement} */ (el('input', {
    type: 'number', step: 'any', inputmode: 'decimal', value: state.target === null ? '' : String(state.target), 'aria-label': 'Target value', 'data-key': 'target',
  }));
  // The same target as a roll on the ±10% scale: type in either box and the other fills in.
  const u0 = state.target === null ? null : rollOf(stat, state.target);
  const rollInput = /** @type {HTMLInputElement} */ (el('input', {
    type: 'number', step: 'any', inputmode: 'decimal', min: '-10', max: '10', 'aria-label': 'Target roll (±10%)', 'data-key': 'roll',
    value: u0 === null ? '' : rollScore(u0).toFixed(2), placeholder: '−10 to +10',
  }));
  // Update results without re-rendering the controls, so the input keeps focus while typing.
  input.addEventListener('input', () => {
    const n = Number(input.value);
    if (input.value === '') { state.target = null; rollInput.value = ''; renderResults(); } else if (Number.isFinite(n)) {
      state.target = n;
      const u = rollOf(stat, n);
      rollInput.value = u === null ? '' : rollScore(u).toFixed(2);
      renderResults();
    }
  });
  rollInput.addEventListener('input', () => {
    const n = Number(rollInput.value);
    if (rollInput.value === '' || !Number.isFinite(n)) return;
    const v = valueOf(stat, n);
    if (v === null) return;
    state.target = v;
    input.value = String(v);
    renderResults();
  });
  const ranks = Array.from({ length: MAX_RANK + 1 }, (_, r) => /** @type {[string, string]} */ ([String(r), String(r)]));

  const row = el('div', { class: 'controls' }, [
    weaponPicker(WEAPONS, state.weapon, (weapon, cls) => bind.pick(weapon, cls)),
    segmented('Weapon class', CLASSES, state.cls, v => bind.pick('', /** @type {WeaponClass} */ (v)),
      v => CLASS_LABEL[/** @type {WeaponClass} */ (v)]),
    onlyHereToggle(bind),
    statPicker('Stat', stats, state.statId, v => { statTouched = true; set({ statId: v }); }),
    segmented('Comparison', ['gte', 'lte', 'near'], state.op, v => set({ op: /** @type {Goal['op']} */ (v) }),
      v => OP_LABEL[/** @type {Goal['op']} */ (v)]),
    el('label', { class: 'field target' }, [input, el('span', {}, [UNIT_SUFFIX[stat.unit]])]),
    el('label', { class: 'field target', title: 'The same target as a roll: −10% is the worst roll, +10% the best' }, [el('span', {}, ['or roll']), rollInput, el('span', {}, ['%'])]),
    select('Rank', ranks, String(state.rank), v => set({ rank: Number(v) })),
  ]);
  // The shape the Value and Roll boxes convert on, on a line of its own.
  return el('div', {}, [row, shapeBanner('calc-shape', SHAPE_ORDER, state.shape, v => set({ shape: /** @type {any} */ (v) }), undefined, { title: 'Shape for roll conversion', help: helpTip('shape-calc', 'the roll conversion shape', [el('p', {}, [CONVERT_HELP]), el('p', {}, [SHAPE_NOTATION])]) })]);
}

/** The Range cell: a faction stat shows its multiplier, then the percent it acts like, muted. @param {import('../data/stats.js').Stat} stat @param {ShapeResult} r */
function rangeCell(stat, r) {
  if (!r.range) return el('td', {}, ['—']);
  if (stat.unit !== 'mult') return el('td', {}, [`${format(stat, r.range.at0)} to ${format(stat, r.range.at1)}`]);
  const f = factionDisplay(r.range.at0, r.range.at1);
  return el('td', {}, [f.main, el('span', { class: 'sub' }, [f.percent])]);
}

function results() {
  if (state.target === null) return isBlankCalc({ target: state.target, statTouched }) ? el('div') : el('p', { class: 'note' }, ['Enter a target value.']);
  const stat = STAT_BY_ID[state.statId];
  const res = evaluateGoal({ stat, cls: state.cls, op: state.op, target: state.target, rank: state.rank });
  const rows = res.results.map(r => el('tr', r.best ? { class: 'best' } : {}, [
    el('th', { scope: 'row' }, [r.shape + (r.best ? ' ★' : '')]),
    rangeCell(stat, r),
    resultCell(r, stat),
    el('td', {}, [rollNeeded(r)]),
    el('td', {}, [r.possible ? pct(r.probability) : '—']),
    el('td', {}, [targetGrade(stat, r.shape, res.sign)]),
  ]));
  const chanceHead = state.op === 'near' ? 'Chance (±1)' : 'Chance';
  const head = el('thead', {}, [el('tr', {}, ['Shape', 'Range', 'Meets goal', 'Roll needed (±10%)', chanceHead, `${shown(stat, state.target)} grades as`]
    .map(h => el('th', { scope: 'col' }, [h])))]);

  const notes = [el('p', { class: 'summary', 'data-summary': '' }, [summary(res, stat)])];
  if (stat.spliced) {
    notes.push(el('p', { class: 'note' }, [
      `Spliced from ${recipeText(stat, state.cls, STAT_BY_ID)}. It keeps the better roll of its two parents, so the chances assume max-of-two rolls.`]));
  }
  if (weaponCanRoll(stat, ipsOf(state.weapon)) === '?') {
    notes.push(el('p', { class: 'note' }, [
      `${state.weapon} may not be able to roll ${statName(stat, state.cls)}: its damage data is unclear for this type.`]));
  }
  for (const q of quirks(stat, state.cls, isBow(state.weapon))) {
    notes.push(el('p', { class: 'note' }, [
      `${q.label}: this stat counts ×${q.factor}, so ${shown(stat, state.target)} on the riven acts as ${shown(stat, state.target * q.factor)}.`]));
  }
  if (res.sign === '-') {
    notes.push(el('p', { class: 'note' }, ['That target reads as a negative (curse) roll.']));
  }
  return el('div', {}, [
    ...notes,
    tableWrap([el('table', { class: 'ranges goals' }, [head, el('tbody', {}, rows)])]),
    ...(stat.spliced && res.sign === '+' ? spliceTables(stat, res) : []),
  ]);
}

/** What the target value grades as on a shape: "+4.20% (A-)", or why it can't. @param {import('../data/stats.js').Stat} stat @param {import('../data/stats.js').Shape} shape @param {'+' | '-'} sign */
const targetGrade = (stat, shape, sign) => targetGradeText(stat, shape, sign, /** @type {number} */ (state.target), state.cls, state.rank);

/**
 * "Splice to this": the values each parent needs on each shape. The spliced stat keeps the better
 * of its parents' rolls, so it's the same roll window, shown in the parents' own numbers.
 * @param {import('../data/stats.js').Stat} stat @param {ReturnType<typeof evaluateGoal>} res
 */
function spliceTables(stat, res) {
  const cls = state.cls;
  const recipes = /** @type {string[][]} */ (stat.from ?? []).filter(r => r.every(id => STAT_BY_ID[id].b[cls] !== undefined));
  const rule = state.op === 'gte' ? 'One parent at least this, as a positive or as the curse (the better roll is kept):'
    : state.op === 'lte' ? 'Both parents at most this, as positives or the curse (the better roll is kept):'
      : 'One parent at this, the other no higher:';
  return recipes.flatMap(pair => {
    const parents = pair.map(id => STAT_BY_ID[id]);
    let spread = false;   // set when a cell shows a bracket, so the note explains it
    const rows = res.results.filter(r => r.possible && r.uInterval).map(r => {
      const show = (/** @type {import('../data/stats.js').Stat} */ p, /** @type {'+' | '-'} */ sign, /** @type {number} */ u) =>
        parentText(p, cls, r.shape, sign, u, state.rank);
      const [a, b] = /** @type {[number, number]} */ (r.uInterval);
      // Bounds by size ("or more"), not ≥ / ≤: a recoil buff and every curse show as negative numbers.
      // A curse's roll counts by its size too, so the same window applies to it.
      const need = (/** @type {import('../data/stats.js').Stat} */ p, /** @type {'+' | '-'} */ sign) =>
        state.op === 'near' ? show(p, sign, r.closestU ?? 0)
          : state.op === 'gte' ? (a <= 0 ? 'Any' : `${show(p, sign, a)} or more`)
            : (b >= 1 ? 'Any' : `${show(p, sign, b)} or less`);
      const cell = (/** @type {import('../data/stats.js').Stat} */ p) => {
        if (state.op === 'near' ? (r.delta ?? 1) >= 0.05 : !r.feasible) return el('td', { class: 'na' }, ['—']);
        const curse = SHAPES[r.shape].negatives > 0 && canRoll(p, cls, r.shape, '-');
        // A rounded number like -1.2m covers many rolls: what it can really give goes in brackets.
        const cellText = (/** @type {'+' | '-'} */ sign) => {
          const text = need(p, sign) === 'Any' ? null
            : roundedSpread(stat, p, cls, r.shape, sign, state.op === 'near' ? r.closestU ?? 0 : state.op === 'gte' ? a : b, state.rank);
          if (text) spread = true;
          return need(p, sign) + (text ? ` (${text})` : '');
        };
        return el('td', {}, [cellText('+'), ...(curse ? [el('span', { class: 'sub' }, [`as the curse: ${cellText('-')}`])] : [])]);
      };
      return el('tr', {}, [el('th', { scope: 'row' }, [r.shape]), ...parents.map(cell)]);
    });
    return [
      el('h3', { class: 'plan-stage' }, [`Splice from ${parents.map(p => statName(p, cls)).join(' + ')}`]),
      el('p', { class: 'note' }, [spread ? `${rule.slice(0, -1)}. In brackets: the ${statName(stat, cls)} that rounded number can give.` : rule]),
      tableWrap([el('table', { class: 'ranges goals compact' }, [
        el('thead', {}, [el('tr', {}, ['Shape', ...parents.map(p => statName(p, cls))].map(h => el('th', { scope: 'col' }, [h])))]),
        el('tbody', {}, rows)])]),
    ];
  });
}

/** @type {HTMLElement} */
let root;
/** @type {HTMLElement} */
let resultsBox;
/** The blank state, at the top of the section. @type {HTMLElement} */
let blankBox;

function renderResults() {
  resultsBox.replaceChildren(results());
  blankBox.replaceChildren(...(isBlankCalc({ target: state.target, statTouched }) ? [blankState({ lead: LEAD.g, example: loadExample })] : []));
  saveFields('g', encodeCalc(statTouched ? state : { ...state, statId: '' }));
}

function render() {
  ({ weapon: state.weapon, cls: state.cls } = bind.effective());
  resultsBox = el('div', { 'aria-live': 'polite' });
  blankBox = el('div');
  rerender(root, () => [blankBox, controls(), ...[overrideLine(bind)].filter(x => x !== null), resultsBox, copyLinkButton('g')]);
  renderResults();
}

/** "Load example": fills the empty section; the weapon is this section's own (`carry`), and focus goes to the result. */
function loadExample() {
  Object.assign(state, decodeExample('g', state));
  statTouched = true;
  hiddenStat = undefined;
  if (!bind.carry(state.weapon, state.cls)) render();
  focusSummary(root);
}

/** Applies the section's fields from the decoded URL. */
function restore() {
  Object.assign(state, decodeCalc(loadFields('g'), state));
  statTouched = state.statId !== '';
}

/** @param {HTMLElement} container */
export function mountCalculator(container) {
  root = container;
  restore();
  render();
  store.subscribe(render);
}
