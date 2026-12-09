// @ts-check
// Riven grader: enter a riven's stats as the game shows them → each stat's roll on the community
// ±10% scale, with a letter grade.

import { CLASSES, IPS_U45, MAX_RANK, ORDINARY, SPLICED, STAT_BY_ID } from '../data/stats.js';
import { canRoll, weaponCanRoll, format, gradeRoll, letterGrade, range, rollScore } from '../engine.js';
import { betterRoll, partnersOf, splicedValue, splicesOf } from '../splice.js';
import { averageScore, chooseShape, parseShown, readRows, statScore } from '../ui-math.js';
import { WEAPONS } from '../data/weapons.js';
import { CLASS_LABEL, el, helpTip, statName, segmented, select, statOptions, weaponPicker, copyLinkButton, rerender, blankState, focusSummary, ipsOf, onlyHereToggle, overrideLine, tableWrap } from './dom.js';
import { loadFields, saveFields } from './hash.js';
import { store } from './store.js';
import { statPicker } from './combobox.js';
import { LEAD, isBlankGrader } from '../blank.js';
import { decodeExample } from '../examples.js';
import { sectionBinding } from './binding.js';
import { inputs } from './inputs.js';
import { openSection } from './sections.js';
import { fitRows } from '../choices.js';
import { MAX_ROWS, decodeGrader, encodeGrader } from '../url-v1.js';
import { loadIntoPlanner } from './planner.js';
import { picksLink } from './picks.js';
import { picksFor, brozimePick, communityFit, noteText } from '../picks.js';

/** @typedef {import('../data/stats.js').Stat} Stat */
/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */

// The weapon and class come from the store (shared, or this section's own with "Only here"); state keeps a copy for rendering.
const bind = sectionBinding(store, 'v');

const state = {
  weapon: '',
  cls: /** @type {WeaponClass} */ ('rifle'),
  rank: MAX_RANK,
  rows: /** @type {{statId: string, value: string, locked?: boolean}[]} */ ([]),
  // How the curse is scored: by size (a big curse splices into a big stat) or by mildness (a
  // small curse hurts less).
  curse: /** @type {'size' | 'mild'} */ ('size'),
};

const CURSE_LABEL = { size: 'Bigger is better', mild: 'Smaller is better' };
const CURSE_TIP = {
  size: 'A bigger curse scores higher: it splices into a bigger stat',
  mild: 'A smaller curse scores higher: it hurts the weapon less',
};

const signed = (/** @type {number} */ x) => `${x < 0 ? '-' : '+'}${Math.abs(x).toFixed(4)}`;

/** Score interval → "+9.1%" or "+8.9 to +9.2%" when the game's rounding leaves real doubt. */
function scoreText(/** @type {number} */ lo, /** @type {number} */ hi) {
  return hi - lo < 0.1 ? `${signed((lo + hi) / 2)}%` : `${signed(lo)} to ${signed(hi)}%`;
}

/** The letter for a score interval; both letters when it straddles a boundary. */
function gradeText(/** @type {number} */ lo, /** @type {number} */ hi) {
  const [a, b] = [letterGrade(lo), letterGrade(hi)];
  return a === b ? a : `${a} / ${b}`;
}

/** How a score looks at a glance: S and A are high, B middling, C and F low (the letter is always shown too). @param {number} score */
const tier = score => ({ S: 'high', A: 'high', B: 'mid' }[/** @type {'S'} */ (letterGrade(score)[0])] ?? 'low');

/** The "?" for the results: what the roll and the letters mean, as the code works them out. */
function gradeHelp() {
  return helpTip('grade-results', 'how the grades work', [
    el('p', {}, ['A stat’s roll is where it landed between the worst and best value it could have on this shape and rank. −10% is the worst, 0% is average and +10% is the best.']),
    el('p', {}, ['The game rounds the values it shows, so the site works back from the shown value. When rounding leaves real doubt, you see a span (+8.9 to +9.2%) and both letters (A / A+).']),
    el('p', {}, ['The letter comes from the roll: S from +9.5%, A+ from +7.5, A from +5.5, A- from +3.5, B+ from +1.5, B from −1.5, B- from −3.5, C+ from −5.5, C from −7.5, C- from −9.5, and F below that.']),
    el('p', {}, ['The overall grade is the average roll of every stat, the curse included, turned into a letter the same way. ',
      state.curse === 'size'
        ? 'The curse is scored by its size, like the positives, because a big curse splices into a big stat. '
        : 'The curse is scored by how mild it is, because a small curse hurts less. ',
      'You can change this under Curse grading.']),
    el('p', {}, ['A grade says how good the roll is, not whether the stat is worth having. The Community columns (where there are picks for the weapon) show that.']),
    el('p', {}, ['"Splices into" rows show what a stat could become. They use the better of the two parents’ rolls.']),
  ]);
}

function controls() {
  const set = (/** @type {Partial<typeof state>} */ patch) => { Object.assign(state, patch); render(); };
  const ranks = Array.from({ length: MAX_RANK + 1 }, (_, r) => /** @type {[string, string]} */ ([String(r), String(r)]));
  return el('div', { class: 'controls' }, [
    weaponPicker(WEAPONS, state.weapon, (weapon, cls) => bind.pick(weapon, cls)),
    segmented('Weapon class', CLASSES, state.cls, v => bind.pick('', /** @type {WeaponClass} */ (v)),
      v => CLASS_LABEL[/** @type {WeaponClass} */ (v)]),
    onlyHereToggle(bind),
    select('Rank', ranks, String(state.rank), v => set({ rank: Number(v) })),
    el('div', { class: 'field' }, [el('span', {}, ['Curse grading']),
      segmented('Curse grading', ['size', 'mild'], state.curse, v => set({ curse: /** @type {'size' | 'mild'} */ (v) }),
        v => CURSE_LABEL[/** @type {'size' | 'mild'} */ (v)], v => CURSE_TIP[/** @type {'size' | 'mild'} */ (v)])]),
    ...picksLink(state.weapon),
  ]);
}

/** Rows hidden because the class can't roll their stat (src/choices.js), and the weapon and class the rows were last fitted to. */
let hiddenRows = /** @type {{at: number, row: import('../url-v1.js').GraderRow}[]} */ ([]);
let fitKey = '';

function statRows() {
  const options = statOptions([...ORDINARY, ...SPLICED], state.cls, ipsOf(state.weapon));
  // A row whose stat the class can't roll is hidden, not deleted: it comes back with a fitting class.
  const key = `${state.cls}|${state.weapon}`;
  [state.rows, hiddenRows] = fitRows(state.rows, hiddenRows, id => STAT_BY_ID[id]?.b[state.cls] !== undefined, fitKey !== '' && key !== fitKey, MAX_ROWS);
  fitKey = key;
  const rows = state.rows.map((row, i) => {
    if (!options.some(([id]) => id === row.statId)) {
      // A stat the class can roll but our IPS data says this weapon can't: keep it (the riven is
      // better evidence than the data) and say so, rather than silently swapping it out.
      const stat = STAT_BY_ID[row.statId];
      options.push([row.statId, `${statName(stat, state.cls)} (not expected on ${state.weapon})`]);
    }
    const input = /** @type {HTMLInputElement} */ (el('input', {
      type: 'text', inputmode: 'decimal', value: row.value, placeholder: 'e.g. +267.2', 'aria-label': `Stat ${i + 1} value`, 'data-key': `value-${i}`,
    }));
    // Results update as you type without rebuilding the inputs, so focus stays put.
    input.addEventListener('input', () => { row.value = input.value; renderResults(); });
    const remove = el('button', { type: 'button', class: 'icon-button', 'aria-label': `Remove stat ${i + 1}`, 'data-key': `remove-${i}` }, ['×']);
    // Locked (padlock in game): doesn't change the grade, but the Build planner uses it.
    const lock = el('button', {
      type: 'button', class: 'icon-button lock', 'data-key': `lock-${i}`, 'aria-label': `Stat ${i + 1} locked`, 'aria-pressed': String(!!row.locked),
      title: 'Locked in game',
    }, ['🔒']);
    lock.addEventListener('click', () => { row.locked = !row.locked; render(); });
    remove.addEventListener('click', () => { state.rows.splice(i, 1); render(); });
    return el('div', { class: 'grade-row' }, [
      statPicker(`Stat ${i + 1}`, options, row.statId, v => { row.statId = v; render(); }, { key: `stat-${i}` }),
      el('label', { class: 'field target' }, [input]),
      lock,
      remove,
    ]);
  });
  const add = el('button', { type: 'button', class: 'copy-link', 'data-key': 'add-stat' }, ['Add stat']);
  add.addEventListener('click', () => { state.rows.push({ statId: options[0][0], value: '' }); render(); });
  return el('div', { class: 'grade-rows' }, [...rows, ...(state.rows.length < MAX_ROWS ? [add] : [])]);
}

function results() {
  const { cls, rank } = state;
  const { parsed, blanks } = readRows(state.rows, cls);

  const problems = [];
  const ids = parsed.map(r => r.stat.id);
  if (new Set(ids).size !== ids.length) problems.push('The same stat is listed twice.');
  // A stat with no value yet (e.g. a faction stat the companion app shows as "+0") still takes a
  // slot, but its sign is unknown: use whichever shape makes every entered value possible.
  const { shape, positives, negatives } = chooseShape(parsed, blanks, cls, rank);
  if (!shape && parsed.length) {
    problems.push(`${positives} positive and ${negatives} negative: a riven has 2 or 3 positives and at most 1 negative.`);
  }
  if (!shape || problems.length) {
    return el('div', {}, problems.length
      ? problems.map(p => el('p', { class: 'note warn' }, [p]))
      : [isBlankGrader(state.rows) ? el('div') : el('p', { class: 'note' }, ['Enter the values shown on the riven.'])]);
  }

  /** @type {number[]} */
  const scores = [];
  /** @type {string[]} things worth reporting: impossible values, IPS stats the data rules out */
  const oddities = [];
  /** An Impact, Puncture or Slash value too low now that would fit x1.5: what Update 45 did to rivens. */
  let preTau = false;
  const rows = parsed.map(({ stat, shown, sign }) => {
    const can = state.weapon ? weaponCanRoll(stat, ipsOf(state.weapon)) : 'y';
    if (can === 'n' || can === '?') {
      oddities.push(`${statName(stat, cls)} on ${state.weapon}: the data says it ${weaponCanRoll(stat, ipsOf(state.weapon)) === 'n' ? "can't" : 'may not'} roll`);
    }
    // Vintage: fine to have, but a cycle won't give it back.
    const name = el('th', { scope: 'row', ...(can === 'v' ? { class: 'vintage', title: 'Vintage: no longer rolls on this weapon' } : {}) },
      [statName(stat, cls), ...(can === 'v' ? [el('span', { class: 'sub' }, ['Vintage: cycling won\u2019t bring it back'])] : [])]);
    const shownCell = el('td', {}, [format(stat, /** @type {number} */ (shown))]);
    const comm = communityCell(stat, sign === '-');
    if (!canRoll(stat, cls, shape, sign)) {
      oddities.push(`${format(stat, /** @type {number} */ (shown))} ${statName(stat, cls)} can't be ${sign === '+' ? 'positive' : 'negative'} on a ${shape} riven`);
      return el('tr', {}, [name, shownCell, el('td', { class: 'miss', colspan: '3' }, [`Can't be ${sign === '+' ? 'positive' : 'negative'} on a ${shape} riven`]), ...comm]);
    }
    const r = range(stat, cls, shape, sign, rank);
    const g = gradeRoll(stat, cls, shape, sign, /** @type {number} */ (shown), rank);
    const rangeCell = el('td', {}, [`${format(stat, r.at0)} to ${format(stat, r.at1)}`]);
    if (!g.possible) {
      if (['impact', 'puncture', 'slash'].includes(stat.id)
        && gradeRoll(stat, cls, shape, sign, /** @type {number} */ (shown) * IPS_U45, rank).possible) preTau = true;
      oddities.push(`${format(stat, /** @type {number} */ (shown))} ${statName(stat, cls)} is outside the range ${format(stat, r.at0)} to ${format(stat, r.at1)} (${shape}, rank ${rank})`);
      return el('tr', {}, [name, shownCell, rangeCell, el('td', { class: 'miss', colspan: '2' }, ['Outside the range: check the value or the rank']), ...comm]);
    }
    // By default the curse is scored by size, like the positives: a curse can be a splice parent,
    // and a big one makes a big spliced stat. Flipped, a mild curse scores high. Either way it
    // counts in the average.
    const curse = sign === '-';
    const { lo: sLo, hi: sHi, mid } = statScore(g, sign, state.curse);
    scores.push(mid);
    const into = splicesInto(stat, g, parsed, shape);
    if (into.length) name.prepend(spliceToggle(stat.id), ' ');
    return [el('tr', {}, [name, shownCell, rangeCell,
      el('td', { class: curse ? 'neg' : 'pos' }, [scoreText(sLo, sHi)]),
      el('td', { class: `grade ${tier(mid)}` }, [gradeText(sLo, sHi)]), ...comm]),
    ...(open.has(stat.id) ? into : [])];
  }).flat();

  const head = el('thead', {}, [el('tr', {}, ['Stat', 'Shown', `Range (${shape}, rank ${rank})`, 'Roll', 'Grade',
    ...(picksFor(state.weapon, cls).length ? ['Community'] : []), ...(brozimePick(state.weapon) ? ['Brozime'] : [])]
    .map(h => el('th', { scope: 'col' }, [h])))]);
  const avg = averageScore(scores);
  return el('div', {}, [
    el('div', { class: 'grade-overall summary', 'data-summary': '' }, [
      ...(avg === null ? [] : [el('span', { class: `grade-letter ${tier(avg)}`, 'aria-hidden': 'true' }, [letterGrade(avg)])]),
      el('div', { class: 'grade-overall-text' }, [
        el('strong', {}, [avg === null ? 'No grade yet' : `Overall grade ${letterGrade(avg)}`]),
        el('span', { class: 'sub' }, [(avg === null ? '' : `Average roll ${signed(avg)}% · `) + `Shape ${shape} · rank ${rank}`]),
      ]),
      gradeHelp(),
    ]),
    planButton(parsed, shape),
    ...(blanks ? [el('p', { class: 'note' }, [`${blanks} stat${blanks > 1 ? "s have" : " has"} no value yet: it still counts toward the shape (as whichever sign fits the other values), but isn't graded.`])] : []),
    el('p', { class: 'note' }, ['Roll: from −10% (worst) to +10% (best). The ? above has the grade scale.']),
    tableWrap([el('table', { class: 'ranges goals' }, [head, el('tbody', {}, rows)])]),
    ...(oddities.length ? [reportLink(oddities, preTau)] : []),
  ]);
}

/**
 * How the community rates a stat on this weapon (the recommended rolls), then whether it's on
 * Brozime's roll: a cell each, or none where the weapon has no recommendations of that kind.
 * @param {Stat} stat @param {boolean} negative
 */
function communityCell(stat, negative) {
  return [...sheetCell(stat, negative), ...brozimeCell(stat, negative)];
}

/**
 * Whether a stat is on Brozime's roll for this weapon. He gives one roll, so a stat is his pick or
 * it isn't (or splices into his pick); where he takes any harmless negative, a curse isn't judged.
 * @param {Stat} stat @param {boolean} negative
 */
function brozimeCell(stat, negative) {
  const b = brozimePick(state.weapon);
  if (!b) return [];
  const open = negative && b.harmless;
  const fit = open ? null : communityFit([b.row], stat.id, negative, state.weapon);
  const text = open ? 'Any harmless' : !fit ? (negative ? 'Not his curse' : 'Not his pick')
    : fit.fit === 'parent' ? `Splices into ${statName(STAT_BY_ID[/** @type {string} */ (fit.pick.stat)], state.cls)}`
      : negative ? 'His curse' : 'His pick';
  return [el('td', {
    class: `community ${fit ? (fit.fit === 'parent' ? 'parent' : 'top') : 'none'}`,
    title: open ? 'Brozime takes any harmless negative here: his rules are linked from Recommended rolls'
      : `Whether this ${negative ? 'curse' : 'stat'} is on Brozime's roll for ${b.weapon} (see Recommended rolls)`,
  }, [text])];
}

/** The sheet's cell of communityCell. @param {Stat} stat @param {boolean} negative */
function sheetCell(stat, negative) {
  const rows = picksFor(state.weapon, state.cls);
  if (!rows.length) return [];
  const fit = communityFit(rows, stat.id, negative, state.weapon);
  const text = !fit ? 'Not listed' : fit.fit === 'top' ? (negative ? 'Top curse' : 'Top pick') : fit.fit === 'listed' ? 'Listed'
    : `Splices into ${statName(STAT_BY_ID[/** @type {string} */ (fit.pick.stat)], state.cls)}`;
  const note = fit && fit.fit !== 'parent' && fit.pick.note ? noteText(fit.pick.note) : '';
  return [el('td', {
    class: `community ${fit?.fit ?? 'none'}`,
    title: `Whether the community recommends this ${negative ? 'curse' : 'stat'} for ${state.weapon} (see Recommended rolls)`,
  }, [text, ...(note ? [el('span', { class: 'sub' }, [note])] : [])])];
}

/** Stats whose "Splices into" rows are open (not saved: a view toggle). */
const open = new Set();

/** @param {string} id */
function spliceToggle(id) {
  const b = el('button', { type: 'button', class: 'splice-toggle', 'data-key': `splice-${id}`, 'aria-expanded': String(open.has(id)) },
    [`${open.has(id) ? '▾' : '▸'} Splices into`]);
  b.addEventListener('click', () => { open.has(id) ? open.delete(id) : open.add(id); renderResults(); });
  return b;
}

/**
 * Rows for what `stat` splices into on this riven: the spliced stat keeps its parents' better roll
 * (a curse ranked by its size) and lands at that roll in its own positive range, on the same shape
 * (splicing keeps it). When the riven has no other parent for it, the other could still roll
 * better, so the value is a minimum.
 * @param {Stat} stat @param {{lo: number, hi: number}} g this stat's roll
 * @param {{stat: Stat, sign: string, shown: number | null}[]} parsed @param {import('../data/stats.js').Shape} shape
 */
function splicesInto(stat, g, parsed, shape) {
  const { cls, rank } = state;
  return splicesOf(stat.id, cls).filter(s => !parsed.some(p => p.stat.id === s.id)).map(s => {
    const others = partnersOf(s, stat.id);
    // A partner already on the riven: the better of the two rolls decides, and the value is exact.
    const partners = [];
    for (const p of parsed) {
      if (!others.includes(p.stat.id) || !canRoll(p.stat, cls, shape, p.sign)) continue;
      const o = gradeRoll(p.stat, cls, shape, p.sign, /** @type {number} */ (p.shown), rank);
      if (o.possible) partners.push({ ...o, from: p.stat });
    }
    const exact = partners.length > 0;
    const best = betterRoll({ ...g, from: stat }, partners);
    const { text: value } = splicedValue(s, cls, shape, best, rank);
    return el('tr', { class: 'splice-row' }, [
      el('th', { scope: 'row' }, [statName(s, cls)]),
      el('td', {}, [exact ? value : `At least ${value}`,
        ...(exact && best.from !== stat ? [el('span', { class: 'sub' }, [`${statName(best.from, cls)}'s roll is better`])] : [])]),
      el('td', { colspan: '2' }, [`${statName(stat, cls)} + ${others.map(id => statName(STAT_BY_ID[id], cls)).join(' or ')}`]),
      el('td', { class: `grade ${tier(rollScore((best.lo + best.hi) / 2))}` }, [gradeText(rollScore(best.lo), rollScore(best.hi))]),
      ...communityCell(s, false),
    ]);
  });
}
/**
 * Sends this riven to the Build planner as the riven to start from.
 * @param {{stat: Stat, sign: string, shown: number | null}[]} parsed @param {import('../data/stats.js').Shape} shape
 */
function planButton(parsed, shape) {
  const b = el('button', { type: 'button', class: 'copy-link' }, ['Plan from this riven']);
  b.addEventListener('click', () => loadIntoPlanner({
    weapon: state.weapon, cls: state.cls, shape,
    positives: parsed.filter(r => r.sign === '+').map(r => r.stat.id),
    values: parsed.filter(r => r.sign === '+').map(r => String(Math.abs(/** @type {number} */ (r.shown)))),
    negative: parsed.find(r => r.sign === '-')?.stat.id ?? null,
    negValue: (n => (n ? String(Math.abs(/** @type {number} */ (n.shown))) : ''))(parsed.find(r => r.sign === '-')),
    locked: state.rows.filter(r => r.locked).map(r => r.statId),
  }));
  return b;
}

const ISSUES_URL = 'https://github.com/Tome-Wyrm/riven-calculator-site/issues/new';

/**
 * "Is this riven real?" A link to a pre-filled GitHub issue (form: .github/ISSUE_TEMPLATE/riven-report.yml).
 * A real riven the site can't explain is the best way to correct its data.
 * @param {string[]} oddities
 * @param {boolean} [preTau]  an IPS value fits the ranges from before Update 45
 */
function reportLink(oddities, preTau = false) {
  // In the game's own format ("+267.2%", "x0.58"), whatever was typed.
  const stats = state.rows.filter(r => parseShown(r.value) !== null).map(r => {
    const stat = STAT_BY_ID[r.statId];
    return `${format(stat, /** @type {number} */ (parseShown(r.value)))} ${statName(stat, state.cls)}`;
  }).join('\n');
  const params = new URLSearchParams({
    template: 'riven-report.yml',
    title: `[Riven] ${state.weapon || CLASS_LABEL[state.cls]}: ${oddities[0]}`.slice(0, 120),
    weapon: state.weapon || CLASS_LABEL[state.cls],
    rank: String(state.rank),
    stats,
    problem: oddities.join('\n'),
  });
  const a = el('a', { href: `${ISSUES_URL}?${params}`, target: '_blank', rel: 'noopener' }, ['report it on GitHub']);
  return el('div', { class: 'note warn big' }, [
    el('p', {}, [el('strong', {}, ['Currently invalid riven. Please check the shape and stat values.'])]),
    ...(preTau ? [el('p', {}, [el('strong', {}, ['Your riven looks like it was rolled before Update 45: Tau (December 9th, 2026).']),
      ' That update raised Impact, Puncture and Slash on rivens x1.5, and these values fit the old ranges.'])] : []),
    el('p', {}, ['Any riven rolled before October 22nd, 2026 (The Icebind Hotfix in the Iceblade of Narin patch) will have frozen at the old disposition values, and cannot be accurately graded by this tool. Nor can Impact, Puncture or Slash values from before Update 45: Tau (December 9th, 2026), which raised them x1.5.']),
    el('p', {}, ["If these are the real values from a riven rolled since then, the site's data may be wrong: please ", a, ' with a screenshot of the riven.'])]);
}

/** @type {HTMLElement} */
let root;
/** @type {HTMLElement} */
let resultsBox;
/** The blank state, at the top of the section. @type {HTMLElement} */
let blankBox;

function renderResults() {
  rerender(resultsBox, () => [results()]);
  blankBox.replaceChildren(...(isBlankGrader(state.rows) ? [blankState({ lead: LEAD.v, example: loadExample })] : []));
  saveFields('v', encodeGrader(state));
}

function render() {
  ({ weapon: state.weapon, cls: state.cls } = bind.effective());
  resultsBox = el('div', { 'aria-live': 'polite' });
  // The blank state sits above the screenshot drop zone, outside this section's own body.
  blankBox = document.getElementById('grader-blank') ?? el('div');
  rerender(root, () => [controls(), ...[overrideLine(bind)].filter(x => x !== null),
    el('p', { class: 'note manual-hint' }, ['Pick each stat and type its value as the game shows it, for example +267.2 or x1.6. Tick the padlock on a stat you locked in the game.']),
    statRows(), resultsBox, copyLinkButton('v')]);
  renderResults();
}

/** "Load example": fills the empty section; the weapon is this section's own (`carry`), and focus goes to the result. */
function loadExample() {
  Object.assign(state, decodeExample('v', state));
  hiddenRows = [];
  inputs.openedInGrader();   // the grader's rows must be showing, whichever input was
  if (!bind.carry(state.weapon, state.cls)) render();
  focusSummary(root);
}

/** Applies the section's fields from the decoded URL. */
function restore() {
  Object.assign(state, decodeGrader(loadFields('v'), state));
}

/**
 * Fills the grader with a riven (used by OCR and the inventory importer). The riven's weapon (or, with
 * none, its class) becomes the grader's own, with "Make shared", unless it is the shared weapon already.
 * @param {{weapon: string, cls: WeaponClass, rank: number, rows: {statId: string, value: string, locked?: boolean}[]}} riven
 */
export function loadIntoGrader(riven) {
  Object.assign(state, { rank: riven.rank, rows: riven.rows });
  hiddenRows = [];                 // the loaded riven replaces whatever was set aside
  if (!bind.carry(riven.weapon, riven.cls)) render();   // (a changed weapon already rendered it)
  openSection('v');                 // the viewer asked for this: open the grader if it is closed, and show it
}

/** What the grader shows now (after any corrections), for test data. */
export function graderSnapshot() {
  return { weapon: state.weapon, cls: state.cls, rank: state.rank, rows: state.rows.map(r => ({ ...r })) };
}

/** @param {HTMLElement} container */
export function mountGrader(container) {
  root = container;
  restore();
  render();
  store.subscribe(render);
}
