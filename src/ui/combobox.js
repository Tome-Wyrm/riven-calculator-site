// @ts-check
// The stat search box: an editable combobox with list autocomplete (WAI-ARIA APG). Type to filter, the
// list is grouped, arrows move, Enter picks, Esc reverts. The logic is in combo-model.js.

import { el } from './dom.js';
import { aliasesOfId, groupOfId, orderedOptions } from '../stat-groups.js';
import { initialState, reduce, visible } from './combo-model.js';

/** @typedef {import('./combo-model.js').ComboOption} ComboOption */
/** @typedef {import('./combo-model.js').ComboState} ComboState */

let comboId = 0;

// A blur commit re-renders the section; done while the pointer is still down it would replace the control
// under it and swallow the click. So while a button is held, commits wait for its release.
let pointerDown = false;
/** @type {(() => void)[]} */
let afterRelease = [];
if (typeof document !== 'undefined') {
  document.addEventListener('mousedown', () => { pointerDown = true; }, true);
  const released = () => {
    pointerDown = false;
    const run = afterRelease;
    afterRelease = [];
    if (run.length) setTimeout(() => run.forEach(f => f()), 0);   // (after the click that follows the release)
  };
  for (const t of ['mouseup', 'dragend', 'touchend', 'touchcancel']) document.addEventListener(t, released, true);
  window.addEventListener('blur', released);
}

/**
 * @param {string} labelText
 * @param {[string, string][]} options  [stat id or blank value, text]; blank choices come first
 * @param {string} value
 * @param {(v: string) => void} onChange  called when the viewer picks a different value
 * @param {{key?: string}} [opts]  `key`: data-key of the input, so `rerender` can put focus back (default: the label)
 */
export function statPicker(labelText, options, value, onChange, opts = {}) {
  const id = `combo-${++comboId}`;
  /** @type {ComboOption[]} */
  const items = orderedOptions(options).map(([v, text]) => {
    const group = groupOfId(v);
    const aliases = aliasesOfId(v);
    return { value: v, label: text, ...(group ? { group } : {}), ...(aliases.length ? { aliases } : {}) };
  });
  /** @type {ComboState} */
  let state = initialState(items, value);

  const input = /** @type {HTMLInputElement} */ (el('input', {
    id, type: 'text', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': `${id}-list`,
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'data-key': opts.key ?? labelText,
  }));
  const list = el('div', { id: `${id}-list`, role: 'listbox', 'aria-label': labelText, class: 'combo-list', hidden: '' });
  const live = el('div', { class: 'visually-hidden', role: 'status', 'aria-live': 'polite' });
  const box = el('span', { class: 'combo-box' }, [input, list, live]);

  function paint() {
    const shown = visible(state, items);
    input.value = state.text;
    input.setAttribute('aria-expanded', String(state.open));
    list.hidden = !state.open;
    live.textContent = state.open && !shown.length ? 'No stat matches' : '';
    if (!state.open) { input.removeAttribute('aria-activedescendant'); return; }
    list.replaceChildren();
    if (!shown.length) list.append(el('div', { class: 'combo-empty', role: 'presentation' }, ['No stat matches']));
    /** @type {HTMLElement | null} */
    let group = null;
    let groupName = '';
    shown.forEach((o, i) => {
      const opt = el('div', {
        role: 'option', id: `${id}-o${i}`, 'data-index': String(i), 'aria-selected': String(i === state.active),
        class: 'combo-option' + (o.value === state.committed ? ' chosen' : ''),
      }, [o.label]);
      if (!o.group) { group = null; groupName = ''; list.append(opt); return; }
      if (!group || o.group !== groupName) {
        groupName = o.group;
        const head = el('div', { class: 'combo-group', id: `${id}-g${i}`, role: 'presentation' }, [o.group]);
        group = el('div', { role: 'group', 'aria-labelledby': head.id }, [head]);
        list.append(group);
      }
      group.append(opt);
    });
    const active = list.querySelector(`[data-index="${state.active}"]`);
    if (active) {
      input.setAttribute('aria-activedescendant', active.id);
      // Keep the highlighted option in view inside the list only (scrollIntoView could move the page).
      const a = /** @type {HTMLElement} */ (active);
      if (a.offsetTop < list.scrollTop) list.scrollTop = a.offsetTop;
      else if (a.offsetTop + a.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = a.offsetTop + a.offsetHeight - list.clientHeight;
    } else input.removeAttribute('aria-activedescendant');
  }

  /** @param {import("./combo-model.js").ComboEvent} ev @param {boolean} [afterPointer] hold the change back while a button is down @returns {boolean} whether the key default must be stopped */
  function dispatch(ev, afterPointer = false) {
    const before = state.committed;
    const r = reduce(state, ev, items);
    state = r.state;
    paint();
    if (r.commit !== undefined && r.commit !== before) {
      const value = r.commit;
      // Only the change is held back while a button is down (it re-renders the section, which would swallow
      // the click). The box itself settles at once, by the same rule as Tab, and the change still goes out
      // if the click's own handler has already replaced this box.
      if (afterPointer && pointerDown) afterRelease.push(() => onChange(value)); else onChange(value);
    }
    return !!r.prevent;
  }

  let justFocused = false;
  input.addEventListener('focus', () => { input.select(); justFocused = true; });
  // The click that focuses the box must not drop the selection again.
  input.addEventListener('mouseup', e => { if (justFocused) e.preventDefault(); justFocused = false; });
  input.addEventListener('click', () => { if (!state.open) dispatch({ type: 'open' }); });
  input.addEventListener('input', () => dispatch({ type: 'input', text: input.value }));
  input.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.isComposing) return;
    if (dispatch({ type: 'key', key: e.key, altKey: e.altKey })) e.preventDefault();
  });
  // After the focus has moved on: a pick made on blur re-renders the section, and that must not eat the Tab.
  input.addEventListener('blur', () => setTimeout(() => { if (input.isConnected) dispatch({ type: 'blur' }, true); }, 0));
  // mousedown, not click: the box keeps focus, so the blur rule does not fire first.
  list.addEventListener('mousedown', e => {
    e.preventDefault();
    const o = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-index]'));
    if (o) dispatch({ type: 'pick', index: Number(o.dataset.index) });
  });

  paint();
  return el('div', { class: 'field combo' }, [el('label', { for: id }, [labelText]), box]);
}
