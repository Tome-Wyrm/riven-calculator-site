// @ts-check
// Arrow-key movement in a radio group (pure, so it is tested).

/**
 * The index the key moves to, skipping disabled choices and wrapping; -1 when the key does nothing.
 * @param {number} count @param {(i: number) => boolean} isDisabled @param {number} from the focused index, -1 for none @param {string} key
 */
export function stepRadio(count, isDisabled, from, key) {
  const enabled = Array.from({ length: count }, (_, i) => i).filter(i => !isDisabled(i));
  if (!enabled.length) return -1;
  if (key === 'Home') return enabled[0];
  if (key === 'End') return enabled[enabled.length - 1];
  const fwd = key === 'ArrowRight' || key === 'ArrowDown';
  if (!fwd && key !== 'ArrowLeft' && key !== 'ArrowUp') return -1;
  const at = enabled.indexOf(from);
  if (at < 0) return fwd ? (enabled.find(i => i > from) ?? enabled[0]) : ([...enabled].reverse().find(i => i < from) ?? enabled[enabled.length - 1]);
  return enabled[(at + (fwd ? 1 : -1) + enabled.length) % enabled.length];
}
