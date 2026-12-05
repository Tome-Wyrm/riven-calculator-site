// @ts-check
// The shared "Weapon" picker at the top of the page: the weapon and class every section follows
// unless it has its own ("Only here").

import { CLASSES } from '../data/stats.js';
import { WEAPONS } from '../data/weapons.js';
import { CLASS_LABEL, el, helpTip, rerender, select, weaponPicker } from './dom.js';
import { store } from './store.js';

/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */

/** @param {HTMLElement} container */
export function mountSharedWeapon(container) {
  const render = () => {
    const { weapon, cls } = store.getGlobal();
    rerender(container, () => [el('div', { class: 'controls' }, [
      weaponPicker(WEAPONS, weapon, (name, c) => store.setGlobal(name, c)),
      select('Class', CLASSES.map(c => [c, CLASS_LABEL[c]]), cls, v => store.setGlobal('', /** @type {WeaponClass} */ (v))),
      helpTip('shared-weapon', 'the shared weapon', 'Every section uses this weapon unless it is set to "Only here".'),
    ])]);
  };
  render();
  store.subscribe(render);
}
