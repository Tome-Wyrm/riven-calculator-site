// @ts-check
// Small DOM helpers shared by the UI views.

import { WEAPONS } from '../data/weapons.js';
import { weaponCanRoll } from '../engine.js';
import { linkTo } from './hash.js';
import { weaponLabel } from './binding.js';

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

/** @param {Stat} stat @param {WeaponClass} cls */
export const statName = (stat, cls) => (cls === 'melee' && stat.meleeName) || stat.name;

/** @param {string} name @param {string[]} options @param {string} value @param {(v: string) => void} onChange @param {(v: string) => string} [label]
 * @param {(v: string) => string} [tip]  hover text per option */
export function segmented(name, options, value, onChange, label = v => v, tip) {
  return el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': name },
    options.map(opt => {
      const b = el('button', { type: 'button', role: 'radio', 'aria-checked': String(opt === value), ...(tip ? { title: tip(opt) } : {}) }, [label(opt)]);
      b.addEventListener('click', () => onChange(opt));
      return b;
    }));
}

/** @param {string} labelText @param {[string, string][]} options @param {string} value @param {(v: string) => void} onChange */
export function select(labelText, options, value, onChange) {
  const s = /** @type {HTMLSelectElement} */ (el('select', {},
    options.map(([v, text]) => el('option', v === value ? { value: v, selected: '' } : { value: v }, [text]))));
  s.addEventListener('change', () => onChange(s.value));
  return el('label', { class: 'field' }, [el('span', {}, [labelText]), s]);
}

/**
 * Copies a link that opens this section: the shared weapon, this section's own fields and its
 * override, and every other section's override (src/ui/hash.js).
 * @param {import('./store.js').SectionId} prefix  the view's hash prefix
 */
export function copyLinkButton(prefix) {
  const b = /** @type {HTMLButtonElement} */ (el('button', { type: 'button', class: 'copy-link' }, ['Copy link']));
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
  const box = /** @type {HTMLInputElement} */ (el('input', { type: 'checkbox', 'aria-label': 'Only here: use this weapon in this section only' }));
  box.checked = binding.overridden();
  box.addEventListener('change', () => binding.onlyHere(box.checked));
  return el('label', { class: 'field only-here', title: 'Keep this weapon in this section only, instead of changing the shared weapon' }, [box, el('span', {}, ['Only here'])]);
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
    button('Make shared', 'Make this section's weapon the shared weapon', () => binding.makeShared()),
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
    type: 'search', list: id, value, placeholder: 'e.g. Felarx', autocomplete: 'off', 'aria-label': 'Weapon',
  }));
  const byName = new Map(weapons.map(w => [w[0].toLowerCase(), w]));
  input.addEventListener('change', () => {
    const w = byName.get(input.value.trim().toLowerCase());
    if (w) onPick(w[0], w[1]);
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
