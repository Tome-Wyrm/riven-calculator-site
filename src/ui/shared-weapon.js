// @ts-check
// The shared "Weapon" picker at the top of the page: the weapon and class every section follows
// unless it has its own ("Only here").

import { CLASSES } from '../data/stats.js';
import { WEAPONS } from '../data/weapons.js';
import { CLASS_LABEL, el, segmented, weaponPicker } from './dom.js';
import { store } from './store.js';

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */

/** @param {HTMLElement} container */
export function mountSharedWeapon(container) {
  const render = () => {
    const { weapon, cls } = store.getGlobal();
    container.replaceChildren(el('div', { class: 'controls' }, [
      weaponPicker(WEAPONS, weapon, (name, c) => store.setGlobal(name, c)),
      segmented('Weapon class', CLASSES, cls, v => store.setGlobal('', /** @type {WeaponClass} */ (v)),
        v => CLASS_LABEL[/** @type {WeaponClass} */ (v)]),
      el('span', { class: 'note shared-hint' }, ['Every section uses this weapon unless it is set to "Only here".']),
    ]));
  };
  render();
  store.subscribe(render);
}
