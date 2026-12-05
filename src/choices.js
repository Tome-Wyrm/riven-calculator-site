// @ts-check
// Choices that don't fit the current class. Switching weapon or class must not delete what a section
// holds, so a choice the class can't use is taken out of the working state (it is hidden, ignored
// when computing, and left out of the URL) and kept aside in a "stash". When a fitting class comes
// back the stash gives it back. Pure functions: each takes the working value and its stash entry
// and returns the new pair; nothing is mutated. `restore` is true only on the render where the
// weapon / class changed, so an explicit clear by the user is not undone on the next render.

/** @typedef {{value: string, auto: string}} Hidden a hidden pick, and the value that stands in for it */

/**
 * One pick (a stat, a spliced stat, a shape). A pick the class can't use is stashed and replaced
 * by `fallback`; on `restore` the stashed pick returns if it fits now and the stand-in is still there.
 * @param {string} current @param {Hidden | undefined} hidden @param {readonly string[]} valid @param {string} fallback @param {boolean} restore
 * @returns {[string, Hidden | undefined]}
 */
export function fitPick(current, hidden, valid, fallback, restore) {
  const ok = (/** @type {string} */ v) => v === fallback || valid.includes(v);
  if (restore && hidden && valid.includes(hidden.value) && current === hidden.auto) return [hidden.value, undefined];
  if (ok(current)) return [current, hidden];
  return [fallback, { value: current, auto: fallback }];
}

/**
 * A pick the viewer may never have made (a stat select that starts on its default). While untouched it
 * follows the default (or the first valid option when the class can't use it) and nothing is stashed:
 * it is not the viewer's choice. Once touched it behaves like `fitPick`.
 * @param {string} current @param {Hidden | undefined} hidden @param {readonly string[]} valid @param {string} def the default ('' if none)
 * @param {boolean} touched @param {boolean} restore
 * @returns {[string, Hidden | undefined]}
 */
export function fitUntouched(current, hidden, valid, def, touched, restore) {
  if (!touched) return [valid.includes(def) ? def : valid[0], undefined];
  return fitPick(current, hidden, valid, valid[0], restore);
}

/**
 * Several picks side by side (the planner's three positive slots), each fitted on its own.
 * @param {string[]} values @param {(Hidden | undefined)[]} hidden @param {readonly string[]} valid @param {string} fallback @param {boolean} restore
 * @returns {[string[], (Hidden | undefined)[]]}
 */
export function fitSlots(values, hidden, valid, fallback, restore) {
  const out = values.map((v, i) => fitPick(v, hidden[i], valid, fallback, restore));
  return [out.map(o => o[0]), out.map(o => o[1])];
}

/**
 * A list of stats (alternatives, locks). Stats the class can't use, or all of them when the list's
 * owner is `enabled` false, are stashed; on `restore` stashed ones that fit come back, up to `max`.
 * @param {string[]} list @param {string[]} hidden @param {readonly string[]} valid @param {boolean} restore @param {number} max
 * @param {boolean} [keepAll] stash everything (the owner is hidden) instead of dropping nothing
 * @returns {[string[], string[]]}
 */
export function fitList(list, hidden, valid, restore, max, keepAll = false) {
  const kept = keepAll ? [] : list.filter(id => valid.includes(id));
  const gone = keepAll ? list : list.filter(id => !valid.includes(id));
  let stash = [...new Set([...hidden, ...gone])];
  if (restore && !keepAll) {
    const back = stash.filter(id => valid.includes(id) && !kept.includes(id)).slice(0, Math.max(0, max - kept.length));
    kept.push(...back);
    stash = stash.filter(id => !back.includes(id));
  }
  return [kept, stash];
}

/** @typedef {{want: (Hidden | undefined)[], alts: string[][], negative?: Hidden, negAlts: string[], spliced?: Hidden, recipe?: Hidden, shape?: Hidden, myPos: (Hidden | undefined)[], myNeg?: Hidden, myLocks: string[],
 *   mins: string[], ops: string[], splicedMin: string, splicedOp: string, negMin: string, negOp: string}} PlannerStash */

/** An empty planner stash. @returns {PlannerStash} */
export const emptyPlannerStash = () => ({ want: [], alts: [[], [], []], negAlts: [], myPos: [], myLocks: [],
  mins: [], ops: [], splicedMin: '', splicedOp: 'gte', negMin: '', negOp: 'gte' });

/**
 * The choice fields of the planner's working state, fitted to what the class can roll. Returns the
 * fields to assign back and the new stash. `recipes(spliced, want)` and `shapes(fitted)` are asked
 * once the choices they depend on are fitted.
 * @param {{want: string[], alts: string[][], negative: string, negAlts: string[], spliced: string, recipe: string, shape: string, myPos: string[], myNeg: string, myLocks: string[],
 *   mins: string[], ops: string[], splicedMin: string, splicedOp: string, negMin: string, negOp: string}} s
 * @param {PlannerStash} stash
 * @param {{positive: readonly string[], negative: readonly string[], spliced: readonly string[], myPos: readonly string[],
 *   recipes: (spliced: string, positive: readonly string[]) => readonly string[], shapes: (fitted: {want: string[], negative: string, spliced: string}) => readonly string[]}} valid
 * @param {boolean} restore
 */
export function fitPlanner(s, stash, valid, restore) {
  const [want, wantHidden] = fitSlots(s.want, stash.want, valid.positive, '', restore);
  const alts = s.alts.map((a, i) => {
    // A slot hidden just now (or still hidden) takes its alternatives with it; a slot the user cleared drops them.
    if (!want[i]) return wantHidden[i] ? fitList(a, stash.alts[i] ?? [], valid.positive, false, 3, true) : /** @type {[string[], string[]]} */ ([[], stash.alts[i] ?? []]);
    return fitList(a, stash.alts[i] ?? [], valid.positive, restore, 3);
  });
  const [negative, negHidden] = fitPick(s.negative, stash.negative, valid.negative, '', restore);
  const [negAlts, negAltsHidden] = negative
    ? fitList(s.negAlts, stash.negAlts, valid.negative, restore, 5)
    : (negHidden ? fitList(s.negAlts, stash.negAlts, valid.negative, false, 5, true) : /** @type {[string[], string[]]} */ ([[], stash.negAlts]));
  const [spliced, splicedHidden] = fitPick(s.spliced, stash.spliced, valid.spliced, '', restore);
  // A hidden stat takes its value goal with it, and gets it back when it returns.
  const mins = [...s.mins], ops = [...s.ops], minsStash = [...stash.mins], opsStash = [...stash.ops];
  for (let i = 0; i < mins.length; i++) {
    if (s.want[i] && !want[i] && wantHidden[i]) { minsStash[i] = mins[i]; opsStash[i] = ops[i]; mins[i] = ''; ops[i] = 'gte'; }
    else if (!s.want[i] && want[i] && stash.want[i]) { mins[i] = minsStash[i] ?? ''; ops[i] = opsStash[i] ?? 'gte'; }
  }
  let { splicedMin, splicedOp, negMin, negOp } = s;
  let stashSplicedMin = stash.splicedMin, stashSplicedOp = stash.splicedOp, stashNegMin = stash.negMin, stashNegOp = stash.negOp;
  if (s.spliced && !spliced && splicedHidden) { stashSplicedMin = splicedMin; stashSplicedOp = splicedOp; splicedMin = ''; splicedOp = 'gte'; }
  else if (!s.spliced && spliced && stash.spliced) { splicedMin = stash.splicedMin; splicedOp = stash.splicedOp; }
  if (s.negative && !negative && negHidden) { stashNegMin = negMin; stashNegOp = negOp; negMin = ''; negOp = 'gte'; }
  else if (!s.negative && negative && stash.negative) { negMin = stash.negMin; negOp = stash.negOp; }
  const [recipe, recipeHidden] = fitPick(s.recipe, stash.recipe, valid.recipes(spliced, valid.positive), '', restore);
  const [shape, shapeHidden] = fitPick(s.shape, stash.shape, valid.shapes({ want, negative, spliced }), 'any', restore);
  const [myPos, myPosHidden] = fitSlots(s.myPos, stash.myPos, valid.myPos, '', restore);
  const [myNeg, myNegHidden] = fitPick(s.myNeg, stash.myNeg, valid.negative, '', restore);
  const present = [...myPos, myNeg].filter(Boolean);
  const [myLocks, myLocksHidden] = fitList(s.myLocks, stash.myLocks, present, restore, 4);
  return {
    fields: { want, alts: alts.map(a => a[0]), negative, negAlts, spliced, recipe, shape, myPos, myNeg, myLocks, mins, ops, splicedMin, splicedOp, negMin, negOp },
    stash: /** @type {PlannerStash} */ ({
      want: wantHidden, alts: alts.map(a => a[1]), negative: negHidden, negAlts: negAltsHidden, spliced: splicedHidden,
      recipe: recipeHidden, shape: shapeHidden, myPos: myPosHidden, myNeg: myNegHidden, myLocks: myLocksHidden,
      mins: minsStash, ops: opsStash, splicedMin: stashSplicedMin, splicedOp: stashSplicedOp, negMin: stashNegMin, negOp: stashNegOp,
    }),
  };
}

/**
 * The grader's rows fitted to the class: a row whose stat the class can't roll is stashed with its
 * position, and put back on `restore` if it fits again and there is room.
 * @template {{statId: string}} R
 * @param {R[]} rows @param {{at: number, row: R}[]} hidden @param {(statId: string) => boolean} fits @param {boolean} restore @param {number} max
 * @returns {[R[], {at: number, row: R}[]]}
 */
export function fitRows(rows, hidden, fits, restore, max) {
  /** @type {{at: number, row: R}[]} */ const gone = [...hidden];
  const kept = [];
  rows.forEach((row, at) => { if (fits(row.statId)) kept.push(row); else gone.push({ at, row }); });
  if (!restore) return [kept, gone];
  const left = [];
  for (const h of gone.sort((a, b) => a.at - b.at)) {
    if (fits(h.row.statId) && kept.length < max) kept.splice(Math.min(h.at, kept.length), 0, h.row);
    else left.push(h);
  }
  return [kept, left];
}
