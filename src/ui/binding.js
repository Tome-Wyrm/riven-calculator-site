// @ts-check
// How a section's weapon picker talks to the store (DOM-free, so the decisions can be tested).
//
//   following the shared weapon:  picking sets the shared weapon (setGlobal)
//   overridden ("Only here"):     picking sets this section's own weapon (setOverride)
//   "Use shared":                 the override goes away (setOverride(sec, null))
//   "Make shared":                the override becomes the shared weapon (promote)
//   "Only here" on:               the weapon the section has now is frozen as its override
//   a weapon carried in (OCR, importer, grader -> planner, picks -> planner): carry()

/** @typedef {import('./store.js').SectionId} SectionId */
/** @typedef {import('../data/stats.js').WeaponClass} WeaponClass */
/** @typedef {ReturnType<typeof import('./store.js').createStore>} Store */

/**
 * @param {Store} store @param {SectionId} sec
 */
export function sectionBinding(store, sec) {
  return {
    sec,
    /** The weapon and class this section works with. */
    effective: () => store.effective(sec),
    /** The shared weapon and class, for the "Use shared (X)" label. */
    shared: () => store.getGlobal(),
    overridden: () => store.hasOverride(sec),
    /** A weapon (or, with weapon '', a class) was picked in this section. @param {string} weapon @param {WeaponClass} cls */
    pick(weapon, cls) {
      if (store.hasOverride(sec)) store.setOverride(sec, { weapon, cls });
      else store.setGlobal(weapon, cls);
    },
    /** The "Only here" toggle. @param {boolean} on */
    onlyHere(on) {
      if (on) { if (!store.hasOverride(sec)) store.setOverride(sec, store.effective(sec)); } else store.setOverride(sec, null);
    },
    /**
     * A weapon (or, with weapon '', just a class) arrives from another place: a loaded riven, a plan.
     * The section takes it as its own override only when it differs from the shared weapon; when it
     * is the same it follows the shared one (any override goes away). The shared weapon never changes.
     * Returns whether the section's weapon changed (the store told its subscribers, so the section has rendered).
     * @param {string} weapon @param {WeaponClass} cls
     */
    carry(weapon, cls) {
      const before = store.effective(sec);
      const g = store.getGlobal();
      if (g.weapon === weapon && g.cls === cls) store.setOverride(sec, null);
      else store.setOverride(sec, { weapon, cls });
      return store.effective(sec) !== before;
    },
    useShared() { store.setOverride(sec, null); },
    makeShared() { store.promote(sec); },
  };
}

/** @param {{weapon: string, cls: string}} wc @param {Record<string, string>} classLabel the shared weapon as the line names it */
export const weaponLabel = (wc, classLabel) => wc.weapon || `${classLabel[wc.cls] ?? wc.cls} (class only)`;
