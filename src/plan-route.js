// @ts-check
// The plan's rule table as a short list of situations, and as a route. Pure: the planner page gives it the
// plan's `steps` (src/planner.js) and does the wording. Nothing here changes a probability or a Kuva figure.

/** @typedef {import('./planner.js').Step} Step */

/**
 * @typedef {object} Rule   one row of the rule list
 * @property {string[] | null} c       the traits the row asks for ([] = any, null = this one situation)
 * @property {Step[]} covered          the situations the row stands for
 * @property {boolean} first           it was the first row picked (so [] reads "Any of them", else "Anything else")
 */

/**
 * The plan's table as a short rule list, read top-down (the first row that matches is the one): each row is
 * the fewest traits that pick out situations sharing one move, so a dozen situations that all say "lock
 * Magazine Capacity" become one "Has Magazine Capacity" row.
 * @param {Step[]} steps one stage's situations
 * @param {(s: Step) => string} moveOf  the move as text (equal text = the same move)
 * @returns {Rule[]}
 */
export function ruleList(steps, moveOf) {
  /** Traits a situation has: each stat, its roll note, and "a parent rolled well". @param {Step} s */
  const traits = s => new Set([...s.have, ...s.have.flatMap(id => {
    const bare = id.replace(/^-/, '');
    return s.good.includes(bare) ? [`${id}:good`] : s.high.includes(bare) ? [`${id}:high`] : [];
  }), ...(s.good.length ? ['anygood'] : [])]);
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
  const fits = (/** @type {string[] | null} */ c, /** @type {Step} */ s) => c !== null && c.every(x => traits(s).has(x));
  let left = [...steps];
  /** @type {Rule[]} */
  const rules = [];
  while (left.length) {
    /** @type {{c: string[], hit: Step[]} | null} */
    let best = null;
    for (const c of usable) {
      const hit = left.filter(s => { const t = traits(s); return c.every(x => t.has(x)); });
      if (!hit.length || hit.some(s => moveOf(s) !== moveOf(hit[0]))) continue;
      if (!best || hit.length > best.hit.length || (hit.length === best.hit.length && c.length < best.c.length)) best = { c, hit };
    }
    // No short rule fits: the situation on its own.
    const pick = best ?? { c: null, hit: [left[0]] };
    rules.push({ c: pick.c, covered: pick.hit, first: rules.length === 0 });
    left = left.filter(s => !pick.hit.includes(s));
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
  return rules;
}

/** The stat id inside a trait ("-x:good" is x; "anygood" has none). @param {string} t */
const traitId = t => (t === 'anygood' ? null : t.replace(/:(good|high)$/, '').replace(/^-/, ''));

/**
 * What a rule is, with its stats made anonymous: which traits it asks for, which of them the move names,
 * and what it costs. Two rules with the same shape are mirror images (the same case with the stats swapped,
 * e.g. "has Cold, the curse is Toxin" and "has Toxin, the curse is Cold").
 * @param {Rule} rule @param {string} cost  the cost range as shown (equal text = equal cost)
 */
export function mirrorKey(rule, cost) {
  const first = rule.covered[0];
  const c = rule.c ?? [...first.have, ...(first.good.length ? ['anygood'] : [])];
  const ids = [...new Set(c.map(traitId).filter(/** @returns {x is string} */ x => x !== null))];
  if (ids.length > 4) return `${rule.covered.map(s => s.action).join()}|${cost}`;   // too many to compare: never merged
  const perms = /** @param {string[]} xs @returns {string[][]} */ xs => (xs.length < 2 ? [xs]
    : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map(p => [x, ...p])));
  const keys = perms(ids).map(order => {
    const at = (/** @type {string} */ id) => `#${order.indexOf(id)}`;
    const anon = (/** @type {string} */ t) => {
      const id = traitId(t);
      return id === null ? t : t.replace(id, at(id));
    };
    const move = (/** @type {string} */ a) => {
      const bare = a.replace(/^-/, '');
      return ids.includes(bare) ? a.replace(bare, at(bare)) : a;
    };
    const moves = [...new Set(rule.covered.map(s => move(s.action)))].sort().join('/');
    return `${rule.covered[0].stage}|${c.map(anon).sort().join(',')}|${moves}|${rule.c === null ? 'one' : 'rule'}|${cost}`;
  });
  return keys.sort()[0];
}

/**
 * Groups rules that are mirror images of one another (see mirrorKey). Order is kept: a group sits where its
 * first rule was. Rules with a different cost are never grouped.
 * @param {Rule[]} rules @param {(r: Rule) => string} costOf
 * @returns {Rule[][]}
 */
export function mirrorGroups(rules, costOf) {
  /** @type {Map<string, Rule[]>} */
  const byKey = new Map();
  for (const r of rules) {
    const k = mirrorKey(r, costOf(r));
    byKey.set(k, [...(byKey.get(k) ?? []), r]);
  }
  return [...byKey.values()];
}

/**
 * @typedef {object} RouteStep   one step of the route
 * @property {'cycle' | 'lock' | 'splice'} kind
 * @property {string} action     the plan's action for the situation the step starts in
 * @property {Step} from         that situation
 * @property {string[]} gain     what the step waits for: the traits that come on (empty at the end: the target itself)
 * @property {boolean} roll      the step also waits for a splice parent's roll to be good enough (a goal on the
 *                               spliced stat): the situation it leads to has a good parent roll it didn't have
 * @property {number} kuva       this step's share of the average cost (the drop in expected Kuva it brings about)
 * @property {number} running    the average cost so far, up to and including this step
 */

/**
 * The plan as a route: start in one situation and follow the plan's own move, step by step, to the finish.
 *
 * The engine returns, for each situation, the move and the expected Kuva still to pay from there. It does
 * not return the order situations come in, so the route is read off those figures: from a situation the next
 * one is the one with one more wanted trait (same stage) and the least Kuva still to pay, and the step's share
 * is the Kuva that drops. A splice costs nothing; the small gap between the situations either side of it
 * belongs to the step after. The last step ends at 0 Kuva, so the shares add up to the average cost exactly.
 * A route is the usual order (each step waits for the next wanted stat), not a promise: the table lists every
 * other case.
 * @param {Step[]} steps the plan's situations @param {string[]} parents  the splice's parents ([] = no splice)
 * @param {Step | null} start  the situation you are in; null = a fresh riven (the situation with nothing wanted on it)
 * @param {{stage: 'pre' | 'post', total: number}} fresh  where a fresh riven starts, and the plan's average Kuva
 * @returns {RouteStep[] | null} null when no start is found
 */
export function planRoute(steps, parents, start, fresh) {
  let cur = start ?? steps.find(s => s.stage === fresh.stage && !s.have.length) ?? null;
  if (!cur) return null;
  let before = start ? start.kuva : fresh.total;   // the expected Kuva to pay before this step
  const total = before;
  /** @type {RouteStep[]} */
  const route = [];
  const seen = new Set();
  while (cur && route.length < 12) {
    const here = cur;
    const id = `${here.stage}|${[...here.have].sort().join()}|${here.good}|${here.high}`;
    if (seen.has(id)) break;
    seen.add(id);
    const kind = here.action === 'splice' ? 'splice' : here.action === 'cycle' ? 'cycle' : 'lock';
    /** @type {Step | null} */
    let next = null;
    /** @type {string[]} */
    let gain = [];
    if (kind === 'splice') {
      const keep = here.have.filter(h => h.startsWith('-') || !parents.includes(h)).sort().join();
      next = steps.find(s => s.stage === 'post' && [...s.have].sort().join() === keep) ?? null;
    } else {
      const eps = here.kuva * 1e-9;
      const ahead = steps.filter(s => s.stage === here.stage && s.have.length === here.have.length + 1
        && here.have.every(h => s.have.includes(h)) && s.kuva < here.kuva - eps);
      if (ahead.length) {
        const least = Math.min(...ahead.map(s => s.kuva));
        const tied = ahead.filter(s => s.kuva <= least + here.kuva * 1e-9);
        next = tied[0];
        gain = [...new Set(tied.map(s => s.have.find(h => !here.have.includes(h)) ?? ''))].filter(Boolean);
      }
    }
    // The route ends where no further situation is listed: the target (nothing is left to pay).
    const after = next ? (kind === 'splice' ? here.kuva : next.kuva) : 0;
    const roll = kind !== 'splice' && !!next && next.good.some(g => !here.good.includes(g));
    route.push({ kind, action: here.action, from: here, gain, roll, kuva: before - after, running: total - after });
    before = after;
    cur = next;
  }
  return route;
}
