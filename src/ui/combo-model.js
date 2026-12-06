// @ts-check
// The logic of the stat search box (an editable combobox with list autocomplete), with no DOM: what the
// list shows for the typed text, and a pure reducer from key presses to the next state.
// WAI-ARIA pattern: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/ (editable, list autocomplete).

/**
 * @typedef {object} ComboOption
 * @property {string} value
 * @property {string} label
 * @property {string[]} [aliases]  short names that also find it ("CC"): matched exactly or as a prefix
 * @property {string} [group]  group label; blank choices have none
 */

/**
 * @typedef {object} ComboState
 * @property {boolean} open  list shown
 * @property {string} text  what the box shows
 * @property {boolean} typed  the text is a filter the viewer typed (false: it is the chosen option's label)
 * @property {number} active  index in the visible list of the highlighted option, -1 for none
 * @property {string} committed  the chosen option's value
 */

/**
 * @typedef {{type: 'key', key: string, altKey?: boolean}
 *   | {type: 'input', text: string}
 *   | {type: 'open'}
 *   | {type: 'blur'}
 *   | {type: 'pick', index: number}} ComboEvent
 */

/**
 * Whether every typed word starts a word of the label, in the order typed ("crit ch" is Critical Chance
 * and Weakpoint Critical Chance, not Chance Critical).
 * @param {string} label @param {string[]} words  lower case
 */
export function wordPrefixes(label, words) {
  const have = label.toLowerCase().split(/[\s\-/()]+/).filter(Boolean);
  let at = 0;
  for (const w of words) {
    const i = have.findIndex((h, k) => k >= at && h.startsWith(w));
    if (i < 0) return false;
    at = i + 1;
  }
  return true;
}

/**
 * Options that match the text: the typed words start words of the label in order, or the text is a
 * case-insensitive substring of the label, or an alias equals it or starts with it. Empty text matches
 * everything. The list's own order is kept (so groups stay together).
 * @param {ComboOption[]} options @param {string} query
 */
export function filterOptions(options, query) {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  const words = q.split(/\s+/);
  return options.filter(o => wordPrefixes(o.label, words) || o.label.toLowerCase().includes(q) || (o.aliases ?? []).some(a => a.toLowerCase().startsWith(q)));
}

/** The label of a value, or '' when no option has it. @param {ComboOption[]} options @param {string} value */
export const labelOf = (options, value) => options.find(o => o.value === value)?.label ?? '';

/** The options the list shows now. @param {ComboState} state @param {ComboOption[]} options */
export const visible = (state, options) => (state.typed ? filterOptions(options, state.text) : options);

/** A closed box showing the chosen option. @param {ComboOption[]} options @param {string} value @returns {ComboState} */
export const initialState = (options, value) => ({ open: false, text: labelOf(options, value), typed: false, active: -1, committed: value });

/** @param {ComboState} s @param {ComboOption[]} options @returns {ComboState} */
const reverted = (s, options) => ({ ...s, open: false, typed: false, active: -1, text: labelOf(options, s.committed) });

/** @param {ComboState} s @param {ComboOption} o @returns {ComboState} */
const chosen = (s, o) => ({ open: false, typed: false, active: -1, text: o.label, committed: o.value });

/**
 * One step. `prevent` says the key's default action (moving the text cursor, submitting) must be stopped;
 * `commit` is set when an option was chosen. Tab is never handled: the box loses focus and `blur` decides.
 * @param {ComboState} s @param {ComboEvent} ev @param {ComboOption[]} options
 * @returns {{state: ComboState, commit?: string, prevent?: boolean}}
 */
export function reduce(s, ev, options) {
  const list = visible(s, options);
  const last = list.length - 1;
  switch (ev.type) {
    case 'input': {
      const next = { ...s, open: true, typed: true, text: ev.text };
      return { state: { ...next, active: filterOptions(options, ev.text).length ? 0 : -1 } };
    }
    case 'open':
      return { state: s.open ? s : { ...s, open: true, active: list.findIndex(o => o.value === s.committed) } };
    case 'pick': {
      const o = list[ev.index];
      return o ? { state: chosen(s, o), commit: o.value } : { state: s };
    }
    case 'blur': {
      if (!s.typed) return { state: s.open ? reverted(s, options) : s };
      // Only a single match is taken for the viewer; anything else is a half-typed search and is dropped.
      const typed = s.text.trim().toLowerCase();
      const exact = typed ? options.find(o => o.label.toLowerCase() === typed) : undefined;   // "Damage" also matches "Melee Damage"
      if (exact) return { state: chosen(s, exact), commit: exact.value };
      const matches = typed ? filterOptions(options, s.text) : [];
      return matches.length === 1 ? { state: chosen(s, matches[0]), commit: matches[0].value } : { state: reverted(s, options) };
    }
    case 'key':
      break;
    default:
      return { state: s };
  }
  switch (ev.key) {
    case 'ArrowDown':
      if (!s.open) {
        // Alt+Down only opens; plain Down also moves to the chosen option.
        return { state: { ...s, open: true, active: ev.altKey ? -1 : Math.max(list.findIndex(o => o.value === s.committed), 0) }, prevent: true };
      }
      return { state: { ...s, active: Math.min(s.active + 1, last) }, prevent: true };
    case 'ArrowUp':
      if (!s.open) return { state: { ...s, open: true, active: last }, prevent: true };
      return { state: { ...s, active: s.active < 0 ? last : Math.max(s.active - 1, 0) }, prevent: true };
    case 'Home':
      return s.open ? { state: { ...s, active: last < 0 ? -1 : 0 }, prevent: true } : { state: s };
    case 'End':
      return s.open ? { state: { ...s, active: last }, prevent: true } : { state: s };
    case 'Enter': {
      if (!s.open) return { state: s };
      const o = list[s.active] ?? (list.length === 1 ? list[0] : undefined);
      return o ? { state: chosen(s, o), commit: o.value, prevent: true } : { state: s, prevent: true };
    }
    case 'Escape':
      return s.open || s.typed ? { state: reverted(s, options), prevent: true } : { state: s };
    default:
      return { state: s };
  }
}
