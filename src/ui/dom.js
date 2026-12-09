// @ts-check
// Small DOM helpers shared by the UI views.

import { WEAPONS } from '../data/weapons.js';
import { SHAPES } from '../data/stats.js';
import { weaponCanRoll } from '../engine.js';
import { linkTo } from './hash.js';
import { weaponLabel } from './binding.js';
import { groupOptions } from '../stat-groups.js';
import { stepRadio } from '../radio.js';

/** @typedef {import('../data/stats.js').Stat} Stat */
/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */

export const CLASS_LABEL = { rifle: 'Rifle', shotgun: 'Shotgun', pistol: 'Pistol', archgun: 'Archgun', melee: 'Melee' };

/** @param {string} tag @param {Record<string, string>} [attrs] @param {(Node | string)[]} [kids] */
export function el(tag, attrs = {}, kids = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

/**
 * A table that may scroll sideways: the scrolling .table-wrap inside its edge-cue wrapper, then the pinned
 * proxy scrollbar (table-scroll.js keeps them in step). Built whole here, so nothing is moved afterwards
 * (moving a node drops the focus inside it). The proxy has to be the wrapper's next sibling.
 * @param {(Node | string)[]} kids  the table
 */
export function tableWrap(kids) {
  const wrap = el('div', { class: 'table-wrap' }, kids);
  const proxy = el('div', { class: 'scroll-proxy', hidden: '' }, [el('div')]);
  const frag = document.createDocumentFragment();
  frag.append(el('div', { class: 'strip-wrap table-cues' }, [wrap]), proxy);
  return frag;
}

/** A shape button's spoken name: the symbols alone can be skipped by a screen reader. "++-: 2 positives, 1 negative".
 * @param {string} sh */
export function shapeName(sh) {
  const s = SHAPES[/** @type {keyof typeof SHAPES} */ (sh)];
  if (!s) return sh;
  return `${sh}: ${s.positives} positives${s.negatives ? `, ${s.negatives} negative` : ''}`;
}

/** @param {Stat} stat @param {WeaponClass} cls */
export const statName = (stat, cls) => (cls === 'melee' && stat.meleeName) || stat.name;

/** @param {string} name @param {string[]} options @param {string} value @param {(v: string) => void} onChange @param {(v: string) => string} [label]
 * @param {(v: string) => string} [tip]  hover text per option
 * @param {(v: string) => boolean} [disabled]
 * @param {{roving?: boolean, names?: (v: string) => string, className?: string}} [opts]
 *   roving: one Tab stop (the chosen button), the arrow keys, Home and End move and choose, as in a native radio group;
 *   names: the accessible name of each button, when the visible text is a symbol; className: added to the group */
export function segmented(name, options, value, onChange, label = v => v, tip, disabled = () => false, opts = {}) {
  const stop = options.map(disabled);
  const tabbable = options.indexOf(value) >= 0 && !stop[options.indexOf(value)] ? options.indexOf(value) : stop.indexOf(false);
  const buttons = options.map((opt, i) => {
    const b = el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(opt === value), 'data-key': `${name}|${opt}`,
      ...(tip ? { title: tip(opt) } : {}), ...(opts.names ? { 'aria-label': opts.names(opt) } : {}),
      ...(opts.roving ? { tabindex: i === tabbable ? '0' : '-1' } : {}), ...(stop[i] ? { disabled: '' } : {}),
    }, [label(opt)]);
    b.addEventListener('click', () => onChange(opt));
    if (opts.roving) {
      b.addEventListener('keydown', e => {
        const to = stepRadio(options.length, k => stop[k], i, e.key);
        if (to < 0) return;
        e.preventDefault();
        buttons[to].focus();
        buttons[to].click();
      });
    }
    return b;
  });
  return el('div', { class: `segmented${opts.className ? ` ${opts.className}` : ''}`, role: 'radiogroup', 'aria-label': name }, buttons);
}

/**
 * The riven-shape banner: a bordered block, a header naming the group, and equal-width shape buttons that
 * fill it, styled like every other segmented control. A radio group: Tab reaches the chosen button (or the first usable one
 * when none is chosen), the arrow keys, Home and End move and choose.
 * @param {string} id  unique per banner (it names the header)
 * @param {readonly string[]} shapes @param {string} value  the chosen shape, '' for none
 * @param {(v: string) => void} onChange @param {(v: string) => boolean} [disabled]
 * @param {{title?: string, help?: Node}} [opts]  the header text, and a "?" shown beside the banner (not inside it: the banner clips)
 */
export function shapeBanner(id, shapes, value, onChange, disabled = () => false, opts = {}) {
  const titleId = `${id}-title`;
  const stop = shapes.map(disabled);
  const tabbable = shapes.indexOf(value) >= 0 && !stop[shapes.indexOf(value)] ? shapes.indexOf(value) : stop.indexOf(false);
  const buttons = shapes.map((sh, i) => {
    const b = el('button', {
      type: 'button', role: 'radio', 'aria-checked': String(sh === value), 'data-key': `Shape|${sh}`,
      tabindex: i === tabbable ? '0' : '-1', title: `A ${sh} riven`, 'aria-label': shapeName(sh), ...(stop[i] ? { disabled: '' } : {}),
    }, [sh]);
    b.addEventListener('click', () => onChange(sh));
    b.addEventListener('keydown', e => {
      const to = stepRadio(shapes.length, k => stop[k], i, e.key);
      if (to < 0) return;
      e.preventDefault();
      buttons[to].focus();
      buttons[to].click();
    });
    return b;
  });
  const banner = el('div', { class: 'shape-banner' }, [
    el('div', { class: 'shape-banner-head', id: titleId }, [opts.title ?? 'Choose your riven shape']),
    el('div', { class: 'segmented', role: 'radiogroup', 'aria-labelledby': titleId }, buttons),
  ]);
  return opts.help ? el('div', { class: 'shape-banner-row' }, [banner, opts.help]) : banner;
}

/** The shape notation, as help text: what ++, ++-, +++ and +++- mean. */
export const SHAPE_NOTATION = 'Each + is a positive stat slot and each - is a negative (curse) slot. ++ has two positive slots and no negative. ++- has two positive and one negative. +++ has three positive and no negative. +++- has three positive and one negative. The symbols count slots; they say nothing about how strong a stat is.';

/** A "?" explaining the shape notation. @param {string} key  one per place */
export function shapeHelp(key) {
  return helpTip(key, 'shape notation', SHAPE_NOTATION);
}

/** @param {string} labelText @param {[string, string][]} options @param {string} value @param {(v: string) => void} onChange
 * @param {(v: string) => string | undefined} [groupOf]  group label per option; options without one stay ungrouped, first */
export function select(labelText, options, value, onChange, groupOf) {
  const opt = (/** @type {[string, string]} */ [v, text]) => el('option', v === value ? { value: v, selected: '' } : { value: v }, [text]);
  const kids = groupOf
    ? groupOptions(options, groupOf).flatMap(g => (g.label === null ? g.options.map(opt) : [el('optgroup', { label: g.label }, g.options.map(opt))]))
    : options.map(opt);
  const s = /** @type {HTMLSelectElement} */ (el('select', { 'data-key': labelText }, kids));
  s.addEventListener('change', () => onChange(s.value));
  return el('label', { class: 'field' }, [el('span', {}, [labelText]), s]);
}

/**
 * What a section shows while it is empty: a lead sentence and, when it has one, a "Load example" button.
 * `example` runs when the button is pressed; leave it out for no button.
 * @param {{lead: string, example?: () => void}} o
 */
export function blankState({ lead, example }) {
  const kids = [el('p', { class: 'blank-lead' }, [lead])];
  if (example) {
    const b = el('button', { type: 'button', class: 'copy-link', 'data-key': 'load-example' }, ['Load example']);
    b.addEventListener('click', example);
    kids.push(b);
  }
  return el('div', { class: 'blank-state' }, kids);
}

/**
 * Moves focus to the results summary of a section (the element marked `data-summary`), e.g. after
 * "Load example" has removed the button that had it. Scrolls it into view.
 * @param {HTMLElement} root
 */
export function focusSummary(root) {
  const s = /** @type {HTMLElement | null} */ (root.querySelector('[data-summary]'));
  if (!s) return;
  s.setAttribute('tabindex', '-1');
  s.focus();
}

/**
 * Replaces a section's contents with `build()` and puts focus back where it was: on the element with the
 * same `data-key` (and the same text selection), so keyboard use survives a re-render. Elements that
 * should keep focus need a `data-key` unique inside `root`. Focus is restored without scrolling.
 * @param {HTMLElement} root @param {() => (Node | string)[]} build
 */
export function rerender(root, build) {
  const active = /** @type {HTMLElement | null} */ (document.activeElement);
  const key = active && root.contains(active) ? active.getAttribute('data-key') : null;
  const sel = key && active instanceof HTMLInputElement ? selectionOf(active) : null;
  root.replaceChildren(...build());
  if (!key) return;
  const next = /** @type {HTMLElement | null} */ ([...root.querySelectorAll('[data-key]')].find(e => e.getAttribute('data-key') === key) ?? null);
  if (!next) return;
  next.focus({ preventScroll: true });
  if (sel && next instanceof HTMLInputElement) { try { next.setSelectionRange(sel[0], sel[1]); } catch { /* number inputs have no selection */ } }
}

/** @param {HTMLInputElement} input @returns {[number, number] | null} */
function selectionOf(input) {
  try { return input.selectionStart === null || input.selectionEnd === null ? null : [input.selectionStart, input.selectionEnd]; } catch { return null; }
}

/**
 * Copies a link that opens this section: the shared weapon, this section's own fields and its
 * override, and every other section's override (src/ui/hash.js).
 * @param {import('./store.js').SectionId} prefix  the view's hash prefix
 */
export function copyLinkButton(prefix) {
  const b = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'copy-link', 'data-key': 'copy-link' }, ['Copy link']));
  b.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(linkTo(prefix));
      b.textContent = 'Copied!';
    } catch {
      b.textContent = 'Copy failed: use the address bar';
    }
    setTimeout(() => { b.textContent = 'Copy link'; }, 1500);
  });
  return b;
}

/**
 * The "Only here" toggle for a section's controls: on, the section keeps its current weapon as its own
 * and picking there stops changing the shared one.
 * @param {ReturnType<typeof import('./binding.js').sectionBinding>} binding
 */
export function onlyHereToggle(binding) {
  const box = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', 'data-key': 'only-here', 'aria-label': 'Only here: use this weapon in this section only' }));
  box.checked = binding.overridden();
  box.addEventListener('change', () => binding.onlyHere(box.checked));
  // The help sits beside the label, not inside it: a click on the help must not tick the box.
  return el('span', { class: 'only-here-wrap' }, [
    el('label', { class: 'field only-here' }, [box, el('span', {}, ['Only here'])]),
    helpTip(`only-here-${binding.sec}`, 'Only here', 'Use this weapon in this section only. The other sections keep the shared weapon.'),
  ]);
}

/** Help keys left open, so a re-render of the section does not close a help the viewer has open. */
const helpOpen = new Set();

/**
 * A small "?" that opens a help text: <details class="help">. Never put it inside a panel <summary> or a
 * <label>. Esc, a click outside and opening another help close it (see `setupHelp`). Do not put bare
 * "#fragment" links in the text: the page reloads on a hash it did not write.
 * @param {string} key  one per place, so its open state survives a re-render
 * @param {string} name  what it explains (read out as "Help: name")
 * @param {string | Node | (string | Node)[]} content
 */
export function helpTip(key, name, content) {
  const d = /** @type {HTMLDetailsElement} */ (el('details', { class: 'help', 'data-help': key }, [
    el('summary', {}, [el('span', { 'aria-hidden': 'true' }, ['?']), el('span', { class: 'visually-hidden' }, [`Help: ${name}`])]),
    el('div', { class: 'help-body' }, Array.isArray(content) ? content : [content]),
  ]));
  if (helpOpen.has(key)) d.open = true;
  d.addEventListener('toggle', () => { if (d.open) helpOpen.add(key); else helpOpen.delete(key); });
  return d;
}

/** An open help floats beside its "?": shift it left as far as needed to stay inside the window (on a narrow
 * screen it sits in the text flow and needs nothing). @param {HTMLDetailsElement} d */
function keepOnScreen(d) {
  const body = /** @type {HTMLElement | null} */ (d.querySelector('.help-body'));
  if (!body) return;
  body.style.left = '';
  if (getComputedStyle(body).position !== 'absolute') return;
  const over = body.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (over > 0) body.style.left = `${-over}px`;
}

/** Once, at load: Esc closes the open help and puts focus back on its "?", a click outside closes it, and only one is open at a time. */
export function setupHelp() {
  const opened = () => /** @type {HTMLDetailsElement[]} */ ([...document.querySelectorAll('details.help[open]')]);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;   // (a stat search's Esc has already acted)
    for (const d of opened()) {
      d.open = false;
      /** @type {HTMLElement | null} */ (d.querySelector('summary'))?.focus();
    }
  });
  // A click or focus landing outside an open help closes it, whichever way the viewer moved (Tab included).
  for (const type of ['click', 'focusin']) {
    document.addEventListener(type, e => {
      const t = /** @type {Node | null} */ (e.target);
      for (const d of opened()) if (!t || !d.contains(t)) d.open = false;
    });
  }
  // `toggle` does not bubble: listen in the capture phase.
  document.addEventListener('toggle', e => {
    const d = /** @type {HTMLDetailsElement} */ (e.target);
    if (!d.matches?.('details.help') || !d.open) return;
    for (const o of opened()) if (o !== d) o.open = false;
    keepOnScreen(d);
  }, true);
}

/**
 * The muted line under a section's controls while it has its own weapon, or null while it follows the
 * shared one: "Only in this section · Use shared (Felarx) · Make shared".
 * @param {ReturnType<typeof import('./binding.js').sectionBinding>} binding
 */
export function overrideLine(binding) {
  if (!binding.overridden()) return null;
  const button = (/** @type {string} */ text, /** @type {string} */ label, /** @type {() => void} */ fn) => {
    const b = el('button', { type: 'button', class: 'link-button', 'aria-label': label }, [text]);
    b.addEventListener('click', fn);
    return b;
  };
  const shared = weaponLabel(binding.shared(), CLASS_LABEL);
  return el('p', { class: 'note override-line' }, [
    'Only in this section · ',
    button(`Use shared (${shared})`, `Use the shared weapon, ${shared}, in this section`, () => binding.useShared()),
    ' · ',
    button('Make shared', "Make this section's weapon the shared weapon", () => binding.makeShared()),
  ]);
}

let pickerId = 0;

/**
 * Weapon search box (native datalist). Picking a known weapon calls onPick with its riven class.
 * @param {[string, WeaponClass, number, string][]} weapons @param {string} value
 * @param {(name: string, cls: WeaponClass) => void} onPick
 */
export function weaponPicker(weapons, value, onPick) {
  const id = `weapons-${++pickerId}`;
  const input = /** @type {HTMLInputElement} */ (el('input', {
    type: 'search', list: id, value, placeholder: 'e.g. Felarx', autocomplete: 'off', 'aria-label': 'Weapon', 'data-key': 'weapon',
  }));
  const byName = new Map(weapons.map(w => [w[0].toLowerCase(), w]));
  input.addEventListener('change', () => {
    const w = byName.get(input.value.trim().toLowerCase());
    // After the focus has moved on: with Tab, `change` comes first, and a re-render must not take the focus back.
    if (w) setTimeout(() => onPick(w[0], w[1]), 0);
  });
  const list = el('datalist', { id }, weapons.map(w => el('option', { value: w[0] })));
  return el('label', { class: 'field weapon' }, [el('span', {}, ['Weapon']), input, list]);
}

/**
 * A spliced stat's recipes for a class, e.g. "Magazine Capacity + Reload Speed  or  Weapon Recoil + Ammo Maximum".
 * Recipes whose parents the class can't roll are left out.
 * @param {Stat} stat @param {WeaponClass} cls @param {Record<string, Stat>} byId
 */
export function recipeText(stat, cls, byId) {
  return (stat.from ?? [])
    .filter(pair => pair.every(id => byId[id].b[cls] !== undefined))
    .map(pair => pair.map(id => statName(byId[id], cls)).join(' + '))
    .join('  or  ');
}

const WEAPON_BY_NAME = new Map(WEAPONS.map(w => [w[0], w]));

/** The picked weapon's IPS code, or undefined when no weapon is picked. @param {string} name */
export const ipsOf = name => WEAPON_BY_NAME.get(name)?.[3];

/** @param {string} name */
export const isBow = name => WEAPON_BY_NAME.get(name)?.[2] === 1;

/**
 * Stat picker options for a class: ordinary then spliced, spliced ones tagged. With a weapon's
 * IPS code, physical stats it can't roll are dropped and unsure ones are tagged.
 * @param {Stat[]} stats @param {WeaponClass} cls @param {string} [ipsCode]
 * @param {boolean} [vintage] include vintage stats (for grading an existing riven), marked as such
 * @returns {[string, string][]}
 */
export function statOptions(stats, cls, ipsCode, vintage = true) {
  return stats
    .filter(s => s.b[cls] !== undefined && weaponCanRoll(s, ipsCode) !== 'n' && (vintage || weaponCanRoll(s, ipsCode) !== 'v'))
    .map(s => [s.id, statName(s, cls) + (s.spliced ? ' (spliced)' : '')
      + ({ '?': ' (may not roll)', v: ' (vintage: no longer rolls)' }[weaponCanRoll(s, ipsCode)] ?? '')]);
}
