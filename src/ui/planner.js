// @ts-check
// Build planner: pick the riven you want (positives, an optional spliced stat, a negative) and get
// the cheapest route to it: what to cycle for, what to lock at each point, when to splice, and
// the Kuva it's likely to cost.

import { CLASSES, SHAPES, SPLICED, STAT_BY_ID } from '../data/stats.js';
import { SHAPE_ORDER, format, range } from '../engine.js';
import { WEAPONS } from '../data/weapons.js';
import { pools } from '../cycle.js';
import { planBuild, lockOdds, OP_TEXT, splicedRollWindow } from '../planner.js';
import { CLASS_LABEL, shapeHelp, el, statName, segmented, select, weaponPicker, copyLinkButton, rerender, blankState, focusSummary, ipsOf, onlyHereToggle, overrideLine, tableWrap, shapeBanner, helpTip } from './dom.js';
import { loadFields, saveFields } from './hash.js';
import { store } from './store.js';
import { statPicker } from './combobox.js';
import { LEAD, isBlankPlanner } from '../blank.js';
import { decodeExample } from '../examples.js';
import { sectionBinding } from './binding.js';
import { openSection } from './sections.js';
import { fitPlanner, emptyPlannerStash } from '../choices.js';
import { decodePlanner, encodePlanner } from '../url-v1.js';
import { cheapestFirst, magnitude, meetsGoal, rollText, slotStats, valueGoalsOf } from '../ui-math.js';
import { maskTarget, shapeFits, shownBoxes } from '../planner-shape.js';
import { picksLink } from './picks.js';
import { mirrorGroups, planRoute, ruleList } from '../plan-route.js';
import { classifyParents, parentRoll, parentText, parentWindowText } from '../splice.js';

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {import('../data/stats.js').Shape} Shape */

const NONE = '';

/** @typedef {'gte' | 'lte' | 'eq'} Op */
const OPS = /** @type {Op[]} */ (['lte', 'eq', 'gte']);
const OP_TIP = { lte: 'at most', eq: 'exactly', gte: 'at least' };
/**
 * ≤ / = / ≥ as a compact radio group: each button has a plain name ("at most"), a touch-sized target, and the
 * arrow keys move between them. @param {string} label @param {Op} op @param {(op: Op) => void} onChange
 */
const opPicker = (label, op, onChange) => segmented(`${label} comparison`, OPS, op, v => onChange(/** @type {Op} */ (v)),
  v => OP_TEXT[/** @type {Op} */ (v)], v => OP_TIP[/** @type {Op} */ (v)], () => false,
  { roving: true, names: v => OP_TIP[/** @type {Op} */ (v)], className: 'op' });
// The weapon and class come from the store (shared, or this section's own with "Only here"); state keeps a copy for rendering.
const bind = sectionBinding(store, 'p');

const state = {
  weapon: '',
  cls: /** @type {WeaponClass} */ ('rifle'),
  spliced: NONE,
  recipe: NONE,                         // "a+b", or '' for the cheapest
  want: [NONE, NONE, NONE],
  alts: /** @type {string[][]} */ ([[], [], []]), // other stats that would do for each positive ("Cold or Toxin")
  mins: ['', '', ''],                   // value wanted for each positive, '' = any
  ops: /** @type {Op[]} */ (['gte', 'gte', 'gte']),
  negative: NONE,
  negAlts: /** @type {string[]} */ ([]),   // other curses that would do ("-Zoom or -Recoil")
  negOp: /** @type {Op} */ ('gte'),
  negMin: '',                           // value wanted for the curse (its size), '' = any
  shape: /** @type {Shape | 'any' | ''} */ (''),   // the finished riven's shape; '' = not chosen yet, 'any' = the cheapest
  from: /** @type {'fresh' | 'mine'} */ ('fresh'),
  // The riven you have now: its positives (spliced ones included) and its negative.
  myPos: [NONE, NONE, NONE],
  myNeg: NONE,
  myVals: ['', '', ''],                 // its positives' values, '' = not given
  myNegVal: '',                         // its curse's value (asked when the curse is a splice parent)
  splicedMin: '',                       // value wanted for the spliced stat, '' = any
  splicedOp: /** @type {Op} */ ('gte'),
  myLocks: /** @type {string[]} */ ([]), // stats locked on it now
};

/** The target shape being planned (state.shape, or with 'any' the shape being tried). */
let T = /** @type {Shape} */ ('+++-');

/** Choices the current class can't use, kept aside until a fitting class returns (src/choices.js). */
let stash = emptyPlannerStash();
/** The weapon and class the choices were last fitted to. */
let fitKey = '';

/** The value goals as the planner takes them. @returns {Record<string, import('../planner.js').ValueGoal>} */
function valueGoals() {
  return valueGoalsOf(state); // a slot's goal holds for whichever of its stats lands
}

/** A positive slot's stats: its pick and the alternatives that would do instead. @param {number} i */
/** The wanted curses: the pick and its alternatives. */
const negSlot = () => (state.negative ? [...new Set([state.negative, ...state.negAlts.filter(Boolean)])] : []);

const slot = i => slotStats(state.want[i], state.alts[i]);

/** The curse's value goal, if any. @returns {import('../planner.js').ValueGoal | undefined} */
function negGoal() {
  const m = magnitude(state.negMin);
  return state.negative && m !== null ? { op: state.negOp, value: m } : undefined;
}

/** The splice parents that matter for the spliced stat's goal: every recipe's, or the chosen one's. */
function goalParents() {
  if (!state.spliced || !valueGoals()[state.spliced]) return [];
  const recipes = state.recipe ? [state.recipe.split('+')] : /** @type {string[][]} */ (STAT_BY_ID[state.spliced].from);
  return [...new Set(recipes.flat())];
}

/**
 * Your riven's parents whose roll is inside the spliced stat's goal window, and those above it
 * (the spliced stat keeps the better parent roll). A parent with no value given counts as inside.
 * @param {Shape} shape @returns {{good: string[], high: string[]} | undefined}
 */
function parentRolls(shape) {
  const win = splicedRollWindow({ cls: state.cls, positives: [], spliced: state.spliced || null, negative: null, shape: T, goals: valueGoals() });
  if (win === null) return undefined;
  const rollOf = (/** @type {string} */ id, /** @type {'+' | '-'} */ sign, /** @type {string} */ v) => {
    const m = magnitude(v);
    if (m === null) return 1;
    return parentRoll(STAT_BY_ID[id], state.cls, shape, sign, m);
  };
  const on = goalParents().flatMap(id => {
    const i = state.myPos.indexOf(id);
    if (i >= 0) return [[id, magnitude(state.myVals[i]) === null ? null : rollOf(id, '+', state.myVals[i])]];
    return id === state.myNeg ? [[id, magnitude(state.myNegVal) === null ? null : rollOf(id, '-', state.myNegVal)]] : [];
  });
  return classifyParents(/** @type {[string, number | null][]} */ (on), win);
}

/** A padlock toggle for one of your riven's stats. @param {string} id */
function lockToggle(id) {
  const on = state.myLocks.includes(id);
  const b = el('button', { type: 'button', class: 'icon-button lock', 'data-key': `lock-${id}`, 'aria-pressed': String(on), 'aria-label': `${name(id)} locked`, title: 'Locked now' }, ['🔒']);
  b.addEventListener('click', () => {
    state.myLocks = on ? state.myLocks.filter(x => x !== id) : [...state.myLocks, id];
    render();
  });
  return b;
}

/**
 * The next move from your riven, given what's locked on it now: "Unlock Cold, lock Toxin and cycle".
 * @param {string} action @param {string[]} parents @param {boolean} spliced  after the splice
 */
function nextMove(action, parents, spliced) {
  if (action === 'splice' || action === '-?' || action === '+?') return actionText(action, parents, current().have, spliced);
  // (A plan's "any of these curses" is your riven's own curse.)
  const want = action === 'cycle' ? null : action.startsWith('-') ? (action.includes('|') ? state.myNeg : action.slice(1)) : action;
  // (The spliced stat's lock is a slot of its own: it stays.)
  const unlock = state.myLocks.filter(id => id !== want && !(spliced && id === state.spliced));
  const keep = want !== null && state.myLocks.includes(want);
  const text = want === null ? 'cycle' : `${keep ? 'keep' : 'lock'} ${name(action.startsWith('-') ? `-${want}` : action)} ${keep ? 'locked ' : ''}and cycle`;
  const rest = spliced ? `, with ${name(state.spliced)} locked` : want === null && !unlock.length ? ', nothing locked' : '';
  return (unlock.length ? `Unlock ${unlock.map(name).join(', ')}, ${text}` : text[0].toUpperCase() + text.slice(1)) + rest;
}

/**
 * A number box that updates on change (not every keystroke, so re-rendering doesn't steal focus).
 * @param {string} labelText @param {string} value @param {string} placeholder @param {(v: string) => void} onChange
 * @param {string} [shown]  the visible label, if different ('' for none: labelText stays as the accessible name)
 * @param {string} [key]  data-key, unique in the section (default: labelText)
 */
function numberBox(labelText, value, placeholder, onChange, shown = labelText, key = labelText) {
  const input = /** @type {HTMLInputElement} */ (el('input', { type: 'text', inputmode: 'decimal', value, placeholder, 'aria-label': labelText, 'data-key': key }));
  // After the focus has moved on: with Tab, `change` comes before the next control has focus, and the re-render must not take it back.
  input.addEventListener('change', () => { const v = input.value.trim(); setTimeout(() => onChange(v), 0); });
  return el('label', { class: 'field target' }, [...(shown ? [el('span', {}, [shown])] : []), input]);
}

/**
 * The riven you have, as the planner needs it: its shape (null if it isn't a real riven), whether
 * the target's spliced stat is already on it, and every stat on it ("-id" for the negative).
 * @returns {{shape: Shape | null, stage: 'pre' | 'post', have: string[], goodParents?: string[], highParents?: string[]}}
 */
function current() {
  const pos = state.myPos.filter(Boolean);
  const shape = pos.length >= 2 && new Set(pos).size === pos.length
    ? /** @type {Shape} */ ('+'.repeat(pos.length) + (state.myNeg ? '-' : '')) : null;
  // A stat whose value is given and below the goal doesn't count yet.
  const goals = valueGoals();
  const good = state.myPos.filter((id, i) => {
    const v = magnitude(state.myVals[i]);
    return id && !(goals[id] && v !== null && !meetsGoal(v, goals[id]));
  });
  // Likewise the wanted curse, if its value misses its goal.
  const ng = negGoal(), nv = magnitude(state.myNegVal);
  const curseOk = !(negSlot().includes(state.myNeg) && ng && nv !== null && !meetsGoal(nv, ng));
  const rolls = shape ? parentRolls(shape) : undefined;
  return {
    shape,
    stage: state.spliced && pos.includes(state.spliced) ? 'post' : 'pre',
    have: [...good, ...(state.myNeg && curseOk ? [`-${state.myNeg}`] : [])],
    goodParents: rolls?.good,
    highParents: rolls?.high,
  };
}

/** Splices the riven you have could do right now: "Cold + Toxin → Viral". @param {string[]} positive */
function splicesNow(positive) {
  const pos = state.myPos.filter(Boolean);
  if (pos.some(id => STAT_BY_ID[id].spliced)) return [];     // one splice per riven
  return SPLICED.filter(s => s.b[state.cls] !== undefined).flatMap(s => /** @type {string[][]} */ (s.from)
    // Both parents as positives, or one of them as the curse.
    .filter(r => r.every(id => pos.includes(id) || id === state.myNeg) && r.some(id => pos.includes(id)))
    .map(r => `${r.map(id => (id === state.myNeg ? name(`-${id}`) : name(id))).join(' + ')} → ${name(s.id)}`));
}

const kuva = (/** @type {number} */ n) => `${Math.round(n).toLocaleString('en-US')} Kuva`;
const cyc = (/** @type {number} */ n) => `${n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US')} cycles`;
const name = (/** @type {string} */ id) => (id.startsWith('-')
  ? id.slice(1).split('|').map(x => `−${statName(STAT_BY_ID[x], state.cls)}`).join(' or ')
  : statName(STAT_BY_ID[id], state.cls));

/** Shapes that can hold the target. */
function validShapes(/** @type {{want: string[], negative: string, spliced: string}} */ s = state) {
  const pos = s.want.filter(Boolean).length + (s.spliced ? 1 : 0);
  return SHAPE_ORDER.filter(sh => SHAPES[sh].positives >= Math.max(2, pos) && (!s.negative || SHAPES[sh].negatives > 0));
}

/** "Not sure? Find the cheapest shape": Any mode, every box shown; pressing it again goes back to no shape. @param {(patch: {shape: Shape | 'any' | ''}) => void} set */
function anyShapeButton(set) {
  const on = state.shape === 'any';
  const b = el('button', { type: 'button', 'data-key': 'Shape|any', 'aria-pressed': String(on) }, [on ? 'Finding the cheapest shape (choose one above to fix it)' : 'Not sure? Find the cheapest shape']);
  b.addEventListener('click', () => set({ shape: on ? '' : 'any' }));
  return b;
}

/** A light stage heading with an optional "?" beside it. @param {string} title @param {HTMLElement} [tip] */
const stageHead = (title, tip) => el('div', { class: 'stage-head' }, [el('h3', { class: 'plan-stage' }, [title]), ...(tip ? [tip] : [])]);

/** How to bring a riven in from the grader (screenshot or inventory): it already carries stats, values and locks. */
function importHint() {
  const b = el('button', { type: 'button', class: 'link-button', 'data-key': 'open-grader' }, ['Open the Riven grader']);
  b.addEventListener('click', () => openSection('v'));
  return el('p', { class: 'note' }, ['Have it in a screenshot or your inventory? ', b, ', then press "Plan from this riven".']);
}

function controls() {
  const set = (/** @type {Partial<typeof state>} */ patch) => { Object.assign(state, patch); render(); };
  const { positive, negative } = pools(state.cls, ipsOf(state.weapon));
  const posOptions = /** @type {[string, string][]} */ ([[NONE, '—'], ...positive.map(id => [id, name(id)])]);
  const negOptions = /** @type {[string, string][]} */ ([[NONE, "Don't care"], ...negative.map(id => [id, name(id)])]);
  const splicedList = SPLICED.filter(s => s.b[state.cls] !== undefined);
  const splicedOptions = /** @type {[string, string][]} */ ([[NONE, 'None'], ...splicedList.map(s => [s.id, name(s.id)])]);
  // Choices the class can't use are hidden (stashed), not deleted; they come back with a fitting class.
  const key = `${state.cls}|${state.weapon}`;
  const restore = fitKey !== '' && key !== fitKey;
  fitKey = key;
  const fit = fitPlanner(state, stash, {
    positive, negative, spliced: splicedList.map(s => s.id), myPos: [...positive, ...splicedList.map(s => s.id)],
    recipes: (sp, pos) => (sp ? /** @type {string[][]} */ (STAT_BY_ID[sp].from).filter(r => r.every(id => pos.includes(id))).map(r => r.join('+')) : []),
    shapes: fitted => ['', 'any', ...SHAPE_ORDER.filter(sh => shapeFits(sh, { ...state, ...fitted }))],
  }, restore);
  Object.assign(state, fit.fields);
  stash = fit.stash;
  const shown = shownBoxes(state.shape);
  const picked = state.shape !== '';

  const recipes = state.spliced ? /** @type {string[][]} */ (STAT_BY_ID[state.spliced].from).filter(r => r.every(id => positive.includes(id))) : [];
  const recipeOptions = /** @type {[string, string][]} */ ([[NONE, 'Cheapest'], ...recipes.map(r => [r.join('+'), r.map(name).join(' + ')])]);

  const rows = [
    el('div', { class: 'controls' }, [
      weaponPicker(WEAPONS, state.weapon, (weapon, cls) => bind.pick(weapon, cls)),
      segmented('Weapon class', CLASSES, state.cls, v => bind.pick('', /** @type {WeaponClass} */ (v)),
        v => CLASS_LABEL[/** @type {WeaponClass} */ (v)]),
      onlyHereToggle(bind),
      ...picksLink(state.weapon),
    ]),
    ...[overrideLine(bind)].filter(x => x !== null),
    stageHead('Target riven', helpTip('plan-target', 'the target riven',
      'The target is the riven you want to end up with: the stats you want, the curse you want (if any), and its shape. '
      + 'Leave a box empty if you do not care about that stat. The plan finds the cheapest way to get all of it.')),
    el('p', { class: 'note' }, ['The stats you want, the curse (if any) and the shape.']),
    shapeBanner('plan-shape', SHAPE_ORDER, state.shape, v => set({ shape: /** @type {Shape} */ (v) }),
      v => v !== state.shape && !shapeFits(/** @type {Shape} */ (v), state), { help: shapeHelp('shape-plan') }),
    // The cheapest-shape search: plans every shape that can hold the target and keeps the cheapest.
    el('p', { class: 'shape-alt' }, [anyShapeButton(set), helpTip('plan-shape-req', 'shape requirements',
      "The shape is the finished riven's. Pick one and the plan only counts rivens of that shape, and only shows the boxes it has. "
      + 'A shape too small for your stats and spliced stat is greyed out. '
      + 'The shape can only change while nothing is locked, so "Not sure?" plans every shape that fits and keeps the cheapest.')]),
    ...(picked ? [el('div', { class: 'controls' }, [
      statPicker('Spliced', splicedOptions, state.spliced, v => set({ spliced: v })),
      helpTip('plan-spliced', 'spliced stats', 'A spliced stat (like Viral) cannot roll on its own. You make it by splicing its parent stats '
        + '(Viral comes from Cold and Toxin). Pick one and the plan first gets the parents, then splices. '
        + `"From" picks which parents; Cheapest lets the planner choose. The spliced stat keeps the better of its parents' rolls.`),
      ...(state.spliced ? [
        opPicker('Spliced value', state.splicedOp, v => set({ splicedOp: v })),
        numberBox('Spliced value', state.splicedMin, 'any value', v => set({ splicedMin: v }), ''),
      ] : []),
      ...(recipes.length > 1 ? [select('From', recipeOptions, state.recipe, v => set({ recipe: v }))] : []),
    ]),
    ...state.want.slice(0, shown.positives).map((id, i) => el('div', { class: 'controls' }, [
      statPicker(`Positive ${i + 1}`, posOptions, id, v => {
        const want = [...state.want];
        want[i] = v;
        set({ want });
      }),
      // Other stats that would do for this slot ("Cold or Toxin"): any one of them counts.
      ...(id ? state.alts[i].map((alt, j) => statPicker(`Positive ${i + 1} alternative ${j + 1}`, [[NONE, '(none)'], ...posOptions.slice(1)], alt, v => {
        const alts = state.alts.map(a => [...a]);
        if (v) alts[i][j] = v; else alts[i].splice(j, 1);
        set({ alts });
      })) : []),
      ...(id && state.alts[i].length < 3 ? [orButton(i, positive, set)] : []),
      ...(id ? [orHelp(`plan-or-${i}`)] : []),
      ...(id ? [
        opPicker(`Positive ${i + 1} value`, state.ops[i], v => {
          const ops = [...state.ops];
          ops[i] = v;
          set({ ops });
        }),
        numberBox(`Positive ${i + 1} value`, state.mins[i], 'any value', v => {
          const mins = [...state.mins];
          mins[i] = v;
          set({ mins });
        }, ''),
      ] : []),
    ])),
    ...(shown.negative ? [el('div', { class: 'controls' }, [
      statPicker('Negative', negOptions, state.negative, v => set({ negative: v })),
      // Other curses that would do: any one of them counts.
      ...(state.negative ? state.negAlts.map((alt, j) => statPicker(`Negative alternative ${j + 1}`, [[NONE, '(none)'], ...negOptions.slice(1)], alt, v => {
        const negAlts = [...state.negAlts];
        if (v) negAlts[j] = v; else negAlts.splice(j, 1);
        set({ negAlts });
      })) : []),
      ...(state.negative && state.negAlts.length < 5 ? [orButton(-1, negative, set)] : []),
      ...(state.negative ? [orHelp('plan-or-neg')] : []),
      // The curse's size: "≤ 30" = no worse than -30%.
      ...(state.negative ? [
        opPicker('Negative value', state.negOp, v => set({ negOp: v })),
        numberBox('Negative value (its size)', state.negMin, 'any value', v => set({ negMin: v }), ''),
      ] : []),
    ])] : []),
    stageHead('Starting point', helpTip('plan-start', 'the starting point',
      'The starting point is the riven the plan begins with. The target is the riven you want; your riven is the one you have now. '
      + 'From a fresh riven the plan includes the first cycle. From yours it reads what yours already has, and its locks, '
      + 'and works out the next move and what is left to pay. The target and the results are the same either way.')),
    el('p', { class: 'note' }, ['Optional. Leave it on a fresh riven to plan from scratch, or enter the riven you have.']),
    el('div', { class: 'controls' }, [
      segmented('Start from', ['fresh', 'mine'], state.from, v => set({ from: /** @type {any} */ (v) }),
        v => (v === 'fresh' ? 'A fresh riven' : 'The riven I have (optional)')),
    ]),
    ...(state.from === 'fresh' ? [importHint()] : [])] : []),
  ];

  if (picked && state.from === 'mine') {
    // The riven you have now, stat by stat (spliced stats included, for a riven that already has one).
    const myPosOptions = /** @type {[string, string][]} */ ([...posOptions, ...splicedList.map(s => [s.id, name(s.id)])]);
    rows.push(stageHead('Your riven'));
    rows.push(el('p', { class: 'note' }, ['What it has now. The plan starts from here. Tick the padlock on any stat that is locked.']));
    rows.push(importHint());
    const goals = valueGoals();
    rows.push(...state.myPos.map((id, i) => el('div', { class: 'controls' }, [
      statPicker(`Its positive ${i + 1}`, myPosOptions, id, v => {
        const myPos = [...state.myPos];
        myPos[i] = v;
        set({ myPos });
      }),
      // Only asked when there's a value goal for that stat, or it's a parent of a spliced stat with one.
      ...(id ? [lockToggle(id)] : []),
      ...(id && (goals[id] || goalParents().includes(id)) ? [numberBox('value', state.myVals[i], 'meets it', v => {
        const myVals = [...state.myVals];
        myVals[i] = v;
        set({ myVals });
      }, 'value', `my-value-${i}`)] : []),
    ])));
    rows.push(el('div', { class: 'controls' }, [
      statPicker('Its negative', [[NONE, 'None'], ...negOptions.slice(1)], state.myNeg, v => set({ myNeg: v })),
      ...(state.myNeg ? [lockToggle(state.myNeg)] : []),
      ...(state.myNeg && (goalParents().includes(state.myNeg) || (negSlot().includes(state.myNeg) && negGoal()))
        ? [numberBox('value', state.myNegVal, 'meets it', v => set({ myNegVal: v }), 'value', 'my-neg-value')] : []),
    ]));
    const now = splicesNow(positive);
    if (now.length) rows.push(el('p', { class: 'note next' }, [`It can splice now: ${now.join('; ')}.`]));
    // ...but for a spliced goal, only with a parent that rolled well enough.
    const cur = current();
    const stuck = cur.goodParents && (cur.highParents?.length || !cur.goodParents.length);
    if (now.length && cur.shape && stuck && state.spliced && now.some(t => t.endsWith(name(state.spliced)))) {
      const g = valueGoals()[state.spliced];
      rows.push(el('p', { class: 'note warn' }, [`Its parents' rolls don't give ${name(state.spliced)} ${OP_TEXT[g.op]} ${g.value} yet `
        + `(${cur.highParents?.length ? `${cur.highParents.map(name).join(' and ')} rolled too high: ` : ''}the spliced stat keeps the better parent roll).`]));
    }
  }
  return el('div', {}, rows);
}

/**
 * @param {string} action @param {string[]} parents
 * @param {string[]} [have] the riven's stats at that point ('-x' = x is its curse, which can be a parent)
 * @param {boolean} [spliced] after the splice (the spliced stat stays locked, in a slot of its own)
 */
function actionText(action, parents, have = [], spliced = false) {
  const also = spliced ? ` (with ${name(state.spliced)})` : '';
  if (action === 'cycle') return spliced ? `Cycle with only ${name(state.spliced)} locked` : 'Cycle, nothing locked';
  if (action === 'splice') return `Splice ${parents.map(id => name(have.includes(`-${id}`) ? `-${id}` : id)).join(' + ')} → ${name(state.spliced)}`;
  // Any curse (its lock holds the shape), or whichever of the wanted ones it has: worded apart, so
  // the table keeps "has a wanted curse" as a row of its own (far closer to done).
  if (action === '-?') return `Lock the curse${also} and cycle`;
  // A positive the target has no use for: it holds the shape and leaves the curse rolling.
  if (action === '+?') return `Lock a positive you don't need${also} and cycle`;
  if (action.includes('|')) return `Lock the wanted curse${also} and cycle`;
  return `Lock ${name(action)}${also} and cycle`;
}

/** The "?" for "or" alternatives. @param {string} key */
const orHelp = key => helpTip(key, 'alternative stats', '"+ or" adds another stat that would do for the same box. '
  + 'Any one of them counts and the plan takes whichever comes first, which is cheaper than naming just one.');

/**
 * "+ or": adds another stat that would do for positive slot i, or for the curse (i = -1): the first
 * one of `pool` not already wanted.
 * @param {number} i @param {string[]} pool @param {(patch: Partial<typeof state>) => void} set
 */
function orButton(i, pool, set) {
  const b = el('button', { type: 'button', class: 'copy-link', 'data-key': `or-${i}`, title: 'Another stat that would do just as well here: the plan takes whichever comes first' }, ['+ or']);
  b.addEventListener('click', () => {
    const taken = new Set([...state.want.flatMap((_, k) => slot(k)), ...negSlot()]);
    const next = pool.find(id => !taken.has(id));
    if (!next) return;
    if (i < 0) { set({ negAlts: [...state.negAlts, next] }); return; }
    const alts = state.alts.map(a => [...a]);
    alts[i].push(next);
    set({ alts });
  });
  return b;
}

/** A slot's stats as text: "Cold or Toxin". @param {number} i */
const slotText = i => slot(i).map(name).join(' or ');

/** Whether the lock comparison is open (kept across re-renders). */
let oddsOpen = false;

/**
 * "Lock a positive or the curse?": a collapsed table under the plan, the chance one locked cycle
 * finishes the riven either way, by how many curses would do. Nothing when there's no such choice.
 * @param {Parameters<typeof lockOdds>[0]} target
 */
function lockOddsBox(target) {
  const rows = lockOdds(target);
  if (!rows) return [];
  const oneIn = (/** @type {number} */ p) => (p > 0 ? `1 in ${(1 / p).toLocaleString('en-US', { maximumFractionDigits: 1 })}` : 'never');
  const first = rows.find(r => r.positive > r.negative);
  const verdict = !first ? `For this target the curse's lock stays better, even with ${rows.length} curses that would do.`
    : first.count === 1 ? 'For this target a positive\'s lock is better, even with one curse that would do.'
      : `For this target a positive's lock is better from ${first.count} curses that would do; with fewer, the curse's.`;
  const details = /** @type {HTMLDetailsElement} */ (el('details', { class: 'buffs', ...(oddsOpen ? { open: '' } : {}) }, [
    el('summary', {}, ['Lock a positive or the curse?']),
    el('p', { class: 'note' }, [
      `A ${T} riven with one wanted positive and a curse you'd take${state.spliced ? ` (and ${name(state.spliced)} in place)` : ''}: `
      + `the chance one locked cycle finishes it. Both locks cost the same. ${verdict}`
      + (rows.some(r => !r.own && r.count > negSlot().length) ? ' Rows past yours add other curses this weapon can roll.' : '')]),
    tableWrap([el('table', { class: 'ranges goals plan' }, [
      el('thead', {}, [el('tr', {}, ['Curses that would do', 'Lock a positive', 'Lock the curse', 'Better lock'].map(h => el('th', { scope: 'col' }, [h])))]),
      el('tbody', {}, rows.map(r => el('tr', r.own ? { class: 'best' } : {}, [
        el('th', { scope: 'row' }, [r.own ? `${r.count} (yours)` : String(r.count)]),
        el('td', {}, [oneIn(r.positive)]),
        el('td', {}, [oneIn(r.negative)]),
        el('td', {}, [r.positive > r.negative ? 'A positive' : r.positive < r.negative ? 'The curse' : 'Either']),
      ])))])]),
  ]));
  details.addEventListener('toggle', () => { oddsOpen = details.open; });
  return [details];
}

function results() {
  const want = state.want.filter(Boolean);
  // One entry per slot: a stat, or the list of stats that would do.
  const slots = state.want.flatMap((id, i) => (!id ? [] : slot(i).length > 1 ? [slot(i)] : [id]));
  if (!state.shape || isBlankPlanner(state)) return el('div');
  const problems = [];
  const single = slots.filter(x => typeof x === 'string');
  if (new Set(single).size !== single.length) problems.push('The same positive is picked twice.');
  if (!want.length && !state.spliced) problems.push('Pick at least one stat you want.');
  if (!validShapes().length) problems.push('No riven shape can hold all of that.');
  if (state.from === 'mine' && !current().shape) problems.push('Enter your riven: at least 2 different positives.');
  if (problems.length) return el('div', {}, problems.map(p => el('p', { class: 'note warn' }, [p])));

  // Plan each candidate shape (just the chosen one, or with 'any' every shape that can hold the
  // target) and keep the cheapest.
  const candidates = state.shape === 'any' ? validShapes() : [state.shape];
  const targetFor = (/** @type {Shape} */ shape) => ({
    cls: state.cls, ipsCode: ipsOf(state.weapon), positives: slots, spliced: state.spliced || null,
    parents: state.recipe ? state.recipe.split('+') : undefined, negative: negSlot().length > 1 ? negSlot() : state.negative || null, shape,
    goals: valueGoals(), negGoal: negGoal(),
  });
  /** @type {{shape: Shape, plan: ReturnType<typeof planBuild>, mineNow: ReturnType<typeof current> | null}[]} */
  const tried = [];
  const errors = [];
  for (const shape of candidates) {
    T = shape;
    const mineNow = state.from === 'mine' ? current() : null;
    try {
      const plan = planBuild(targetFor(shape), mineNow && mineNow.shape
        ? { stage: state.spliced ? mineNow.stage : 'post', have: mineNow.have, shape: mineNow.shape, goodParents: mineNow.goodParents, highParents: mineNow.highParents }
        : null);
      tried.push({ shape, plan, mineNow });
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }
  if (!tried.length) return el('p', { class: 'note warn' }, [errors[0] ?? "That target can't be reached."]);
  cheapestFirst(tried);
  const { plan, mineNow } = tried[0];
  T = tried[0].shape;

  const parents = plan.parents ?? [];
  // The table row your riven is on: the stats it has among those the plan tracks at its stage.
  let mine = null;
  if (mineNow?.shape) {
    const stage = state.spliced ? mineNow.stage : 'post';
    const steps = plan.steps.filter(s => s.stage === stage && s.shape === mineNow.shape);
    const tracked = new Set(steps.flatMap(s => s.have));
    // (A plan row's curse can be a group, "-slash|impact": your riven's curse is one of them.)
    const asRow = (/** @type {string} */ id) => (id.startsWith('-')
      ? [...tracked].find(x => x.startsWith('-') && x.slice(1).split('|').includes(id.slice(1))) ?? id : id);
    const key = mineNow.have.map(asRow).filter(id => tracked.has(id)).sort().join();
    // With a spliced goal, rows also differ by which parents rolled well enough.
    const onIt = (/** @type {string[] | undefined} */ ids) => (ids ?? []).filter(id => mineNow.have.some(h => h === id || h === `-${id}`)).sort().join();
    const rolled = plan.steps.some(x => x.good.length || x.high.length);
    mine = steps.find(s => [...s.have].sort().join() === key
      && (!rolled || ([...s.good].sort().join() === onIt(mineNow.goodParents) && [...s.high].sort().join() === onIt(mineNow.highParents)))) ?? null;
  }
  // Goals every roll meets ("≥ 1") aren't wrong, just pointless: say so, and plan anyway.
  const ng = negGoal();
  const trivial = [...Object.entries(valueGoals()).map(([id, g]) => /** @type {const} */ ([id, g, '+'])), ...(ng ? [/** @type {const} */ ([state.negative, ng, '-'])] : [])].flatMap(([id, g, pm]) => {
    if (pm === '-' && !SHAPES[T].negatives) return [];
    const r = range(STAT_BY_ID[id], state.cls, T, pm);
    const [lo, hi] = [Math.abs(r.at0), Math.abs(r.at1)].sort((a, b) => a - b).map(v => Math.round(v * 100) / 100);
    const always = g.op === 'gte' ? g.value <= lo : g.op === 'lte' ? g.value >= hi : false;
    return always ? [`${name(pm === '-' ? `-${id}` : id)} ${OP_TEXT[g.op]} ${g.value} is met by every roll (it rolls ${lo} to ${hi} on a ${T} riven), so it doesn't change the plan.`] : [];
  });
  const shapeNote = state.shape === 'any' && tried.length > 1
    ? [el('p', { class: 'note' }, [`Cheapest shape: ${T}. `
      + tried.slice(1).map(x => `${x.shape} would average ${kuva(x.plan.expectedKuva)}`).join('; ') + '.'])]
    : [];
  const out = [
    ...trivial.map(t => el('p', { class: 'note warn' }, [t])),
    el('p', { class: 'summary', 'data-summary': '' }, [
      plan.expectedCycles < 0.005
        ? 'From your riven: no Kuva needed.'
        : `${state.from === 'mine' ? 'From your riven' : 'From a fresh riven'}: about ${kuva(plan.expectedKuva)} (${cyc(plan.expectedCycles)}) on average.`]),
    el('p', { class: 'note' }, [
      `Half of runs finish within ${cyc(plan.median.cycles)} (about ${kuva(plan.median.kuva)}); `
      + `9 in 10 within ${cyc(plan.likely.cycles)} (about ${kuva(plan.likely.kuva)}).`
      + (plan.alternatives.length ? ` Splicing from ${plan.alternatives.map(a => `${a.parents.map(name).join(' + ')} would average ${kuva(a.kuva)}`).join('; ')}.` : '')]),
    ...shapeNote,
  ];
  if (state.from === 'mine') {
    out.push(el('p', { class: 'note next' }, [mine
      ? `Your next move: ${nextMove(mine.action, parents, mine.stage === 'post' && !!state.spliced)}.`
      : `Your riven isn't the ${T} shape the target needs${state.spliced && mineNow?.stage === 'post' ? ', and a spliced riven\'s shape can\'t change' : ''}: cycle it unlocked until it is.`
        + (state.shape !== 'any' && mineNow?.shape ? ` (Or use "Not sure? Find the cheapest shape" to also plan for its own ${mineNow.shape} shape.)` : '')]));
  }

  /** @param {'pre' | 'post'} stage @param {string} title */
  const table = (stage, title) => {
    const steps = plan.steps.filter(s => s.stage === stage);
    if (!steps.length) return [];
    // The table as a short rule list, read top-down (the first row that matches is the one): each
    // row is the fewest traits that pick out situations sharing one move, so a dozen situations
    // that all say "lock Magazine Capacity" become one "Has Magazine Capacity" row.
    const situation = (/** @type {typeof steps[number]} */ s) => (s.have.length
      ? s.have.map(id => name(id) + (s.good.includes(id.replace(/^-/, '')) ? ' (good roll)' : s.high.includes(id.replace(/^-/, '')) ? ' (rolled too high)' : '')).join(', ')
      : 'None of them');
    /** Traits a situation has: each stat, its roll note, and "a parent rolled well". @param {typeof steps[number]} s */
    const traits = s => new Set([...s.have, ...s.have.flatMap(id => {
      const bare = id.replace(/^-/, '');
      return s.good.includes(bare) ? [`${id}:good`] : s.high.includes(bare) ? [`${id}:high`] : [];
    }), ...(s.good.length ? ['anygood'] : [])]);
    const traitText = (/** @type {string} */ t) => (t === 'anygood' ? 'a good roll on a parent'
      : t.endsWith(':good') ? `${name(t.slice(0, -5))} (good roll)` : t.endsWith(':high') ? `${name(t.slice(0, -5))} (rolled too high)` : name(t));
    const moveOf = (/** @type {typeof steps[number]} */ s) => actionText(s.action, parents, s.have, s.stage === 'post' && !!state.spliced);
    const all = [...new Set(steps.flatMap(s => [...traits(s)]))];
    /** @type {string[][]} */
    const conditions = [[]];
    for (let i = 0; i < all.length; i++) {
      conditions.push([all[i]]);
      for (let j = i + 1; j < all.length; j++) {
        conditions.push([all[i], all[j]]);
        for (let k = j + 1; k < all.length; k++) conditions.push([all[i], all[j], all[k]]);
      }
    }
    // Skip "X and X (good roll)": the second says it all.
    const base = (/** @type {string} */ t) => t.replace(/:(good|high)$/, '');
    // ("A good roll on a parent" only alongside a stat, or it reads as a riddle.)
    const usable = conditions.filter(c => new Set(c.map(base)).size === c.length && !(c.length === 1 && c[0] === 'anygood'));
    const fits = (/** @type {string[] | null} */ c, /** @type {typeof steps[number]} */ s) => c !== null && c.every(x => traits(s).has(x));
    let left = [...steps];
    /** @type {{label: string, c: string[] | null, covered: typeof steps}[]} */
    const rules = [];
    while (left.length) {
      let best = null;
      for (const c of usable) {
        const hit = left.filter(s => { const t = traits(s); return c.every(x => t.has(x)); });
        if (!hit.length || hit.some(s => moveOf(s) !== moveOf(hit[0]))) continue;
        if (!best || hit.length > best.hit.length || (hit.length === best.hit.length && c.length < best.c.length)) best = { c, hit };
      }
      // No short rule fits: the situation on its own.
      if (!best) best = { c: null, hit: [left[0]] };
      const label = best.c === null ? situation(left[0])
        : best.c.length === 0 ? (rules.length ? 'Anything else' : 'Any of them')
          : `Has ${best.c.map(traitText).join(' and ')}`;
      rules.push({ label, c: best.c, covered: best.hit });
      left = left.filter(s => !best.hit.includes(s));
    }
    // Drop a row when the rows after it would give every situation it covers the same move.
    for (let i = rules.length - 2; i >= 0; i--) {
      const later = rules.slice(i + 1);
      const moves = rules[i].covered.map(s => later.find(r => fits(r.c, s)));
      if (moves.every(r => r && moveOf(r.covered[0]) === moveOf(rules[i].covered[0]))) {
        rules[i].covered.forEach((s, j) => /** @type {any} */ (moves[j]).covered.push(s));
        rules.splice(i, 1);
      }
    }
    const span = (/** @type {number[]} */ xs, /** @type {(n: number) => string} */ f) => {
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
      return f(lo) === f(hi) ? f(lo) : `${f(lo).replace(/ \D+$/, '')}–${f(hi)}`;
    };
    const rows = rules.map(({ label, covered }) => el('tr', mine && covered.includes(mine) ? { class: 'best' } : {}, [
      el('th', { scope: 'row' }, [el('div', {}, [label]),
        ...(mine && covered.includes(mine) && covered.length > 1 ? [el('div', { class: 'sub mine' }, [`Yours: ${situation(mine)}`])] : [])]),
      el('td', {}, [moveOf(covered[0])]),
      el('td', {}, [`${span(covered.map(s => s.kuva), kuva)} · ${span(covered.map(s => s.cycles), cyc)}`]),
    ]));
    return [
      el('h3', { class: 'plan-stage' }, [title]),
      tableWrap([el('table', { class: 'ranges goals plan' }, [
        el('thead', {}, [el('tr', {}, ['If the riven has (first row that fits)', 'Do this', 'Expected to finish'].map(h => el('th', { scope: 'col' }, [h])))]),
        el('tbody', {}, rows)])]),
    ];
  };
  const goals = valueGoals();
  const goalList = [...state.want.flatMap((id, i) => (!id ? [] : [goals[id] ? `${slotText(i)} ${OP_TEXT[goals[id].op]} ${goals[id].value}` : slotText(i)])),
    ...(state.negative ? [name(`-${negSlot().join('|')}`) + (ng ? ` ${OP_TEXT[ng.op]} ${ng.value}` : '')] : [])].join(', ');
  if (state.spliced) {
    const curseOk = SHAPES[T].negatives > 0 && parents.some(id => pools(state.cls, ipsOf(state.weapon)).negative.includes(id));
    // The spliced stat keeps the better parent roll: with a goal, say what the parents need.
    const win = splicedRollWindow({ cls: state.cls, positives: [], spliced: state.spliced, negative: null, shape: T, goals });
    const g = goals[state.spliced];
    // In the parents' own numbers on this shape ("Attack Speed +9.7% or Range +1.2 m"), the
    // roll after it.
    const at = (/** @type {number} */ u, join = ' or ') => parents.map(id => parentText(STAT_BY_ID[id], state.cls, T, '+', u) + ` ${name(id)}`).join(join);
    /** Each parent's values for a roll window: "+67.7% to +67.8% Attack Speed", or one number when they round the same. @param {number} lo @param {number} hi */
    const between = (lo, hi) => parents.map(id => `${parentWindowText(STAT_BY_ID[id], state.cls, T, lo, hi)} ${name(id)}`).join(' or ');
    const needText = win === null ? ''
      : `, with ${g.op === 'gte' ? `one of them at least ${at(win.lo)} (roll ${rollText(win.lo)})`
        : g.op === 'lte' ? `both at most ${at(win.hi, ' and ')} (roll ${rollText(win.hi)})`
          : `one of them at ${between(win.lo, win.hi)} (roll ${rollText(win.lo)} to ${rollText(win.hi)}) and the other no higher`}`
        + ` (for ${name(state.spliced)} ${OP_TEXT[g.op]} ${g.value}; it keeps the better roll)`;
    out.push(...table('pre', `1. Get ${parents.map(name).join(' and ')}${curseOk ? ' (one of them can be the curse)' : ''}${needText} on a ${T} riven, then splice ${name(state.spliced)}`));
    out.push(...table('post', `2. With ${name(state.spliced)} in place, cycle for ${goalList}`));
  } else {
    out.push(...table('post', `Cycle for ${goalList} on a ${T} riven`));
  }
  out.push(...lockOddsBox(targetFor(T)));
  out.push(el('p', { class: 'note' }, [
    `Rows are for a ${T} riven; on any other shape, cycle unlocked until it changes. `
    + 'Costs assume the riven is past its 10th cycle (3,500 Kuva, 7,000 with a lock). Odds use the community model: '
    + 'each shape equally likely when unlocked, stats drawn evenly with no repeats. Values are at rank 8, with every roll equally likely.']));
  return el('div', {}, out);
}

/** @type {HTMLElement} */
let root;
/** @type {HTMLElement} */
let resultsBox;
/** The blank state, at the top of the section. @type {HTMLElement} */
let blankBox;

function renderResults() {
  // The plan and the link see only the boxes the shape shows; the others keep their values in `state`.
  const real = { ...state };
  Object.assign(state, maskTarget(state, state.shape));
  try {
    resultsBox.replaceChildren(results());
    blankBox.replaceChildren(...(isBlankPlanner(state) ? [blankState({ lead: real.shape ? LEAD.p : LEAD.pShape, example: loadExample })] : []));
    saveFields('p', encodePlanner(state));
  } finally {
    Object.assign(state, real);
  }
}

function render() {
  ({ weapon: state.weapon, cls: state.cls } = bind.effective());
  resultsBox = el('div', { 'aria-live': 'polite' });
  blankBox = el('div');
  rerender(root, () => [blankBox, controls(), resultsBox, copyLinkButton('p')]);
  renderResults();
}

/** "Load example": fills the empty section; the weapon is this section's own (`carry`), and focus goes to the result. */
function loadExample() {
  stash = emptyPlannerStash();
  Object.assign(state, decodeExample('p', state));
  if (!bind.carry(state.weapon, state.cls)) render();
  focusSummary(root);
}

function restore() {
  Object.assign(state, decodePlanner(loadFields('p'), state));
}

/** @param {HTMLElement} container */
export function mountPlanner(container) {
  root = container;
  restore();
  render();
  store.subscribe(render);
}

/**
 * Sets the target (from the recommended rolls): the weapon, positives, spliced stat and negative,
 * with no value goals and the cheapest shape. The riven you have is kept if it's the same weapon.
 * The weapon becomes the planner's own only if it differs from the shared one.
 * @param {{weapon: string, cls: WeaponClass, positives: string[], spliced: string | null, negative: string | null}} target
 */
export function loadTargetIntoPlanner(target) {
  if (target.weapon !== bind.effective().weapon) state.from = 'fresh';
  stash = emptyPlannerStash();       // a loaded target replaces whatever was set aside
  Object.assign(state, {
    want: [...target.positives, NONE, NONE, NONE].slice(0, 3),
    alts: [[], [], []],
    mins: ['', '', ''],
    ops: ['gte', 'gte', 'gte'],
    spliced: target.spliced ?? NONE,
    splicedMin: '',
    recipe: NONE,
    negative: target.negative ?? NONE,
    negAlts: [],
    negMin: '',
    shape: 'any',
  });
  if (!bind.carry(target.weapon, target.cls)) render();
  openSection('p');
}

/**
 * Starts the plan from a riven the user has (from the grader): its weapon and stats. The target
 * itself is kept. The riven's weapon (or, with none, its class) becomes the planner's own unless it is
 * the shared one; a riven with no weapon never keeps the planner's old weapon.
 * @param {{weapon: string, cls: WeaponClass, positives: string[], values?: string[], negative: string | null, negValue?: string, shape: Shape, locked?: string[]}} riven
 */
export function loadIntoPlanner(riven) {
  stash = { ...stash, myPos: [], myNeg: undefined, myLocks: [] };   // the loaded riven replaces the one set aside
  Object.assign(state, {
    from: 'mine',
    myPos: [...riven.positives, NONE, NONE, NONE].slice(0, 3),
    myVals: [...(riven.values ?? []), '', '', ''].slice(0, 3),
    myNeg: riven.negative ?? NONE,
    myNegVal: riven.negValue ?? '',
    myLocks: riven.locked ?? [],
  });
  if (!bind.carry(riven.weapon, riven.cls)) render();
  openSection('p');
}
