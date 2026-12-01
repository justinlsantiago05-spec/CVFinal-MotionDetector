// Slider bindings: live output + aria-valuetext on `input`; immediate onLive; debounced, merged persist.
import { SAVE_DEBOUNCE_MS } from './config.js';
import { COPY, fmt } from './copy.js';

export function createPersister(save, ms = SAVE_DEBOUNCE_MS) {
  let pending = {}, t = 0;
  return (partial) => {
    Object.assign(pending, partial);           // merge: never drop the other slider's value
    clearTimeout(t);
    t = setTimeout(() => { const p = pending; pending = {}; save(p); }, ms);
  };
}

const fixed1 = (v) => v.toFixed(1);
export const SLIDERS = {
  sensitivity: { copy: COPY.sliders.sensitivity, short: (v) => `${v}`, long: (v) => fmt(COPY.sliders.sensitivity.valuetext, { v }) },
  minSizePct:  { copy: COPY.sliders.minSize, short: (v) => fmt(COPY.sliders.minSize.output, { v: fixed1(v) }), long: (v) => fmt(COPY.sliders.minSize.valuetext, { v: fixed1(v) }) },
};

/**
 * @param {{onLive: (p)=>void, onPersist: (p)=>void, onRelease?: (v:number)=>void, hint?: HTMLElement}} h
 *   onRelease fires 300 ms after the last `change` (key repeat / release) for Adaptive-mode sensitivity.
 */
export function bindSlider(input, output, key, { onLive, onPersist, onRelease }) {
  const fmtr = SLIDERS[key];
  const render = () => {
    const v = input.valueAsNumber;
    output.textContent = fmtr.short(v);
    input.setAttribute('aria-valuetext', fmtr.long(v));
    return v;
  };
  input.addEventListener('input', () => { const v = render(); onLive({ [key]: v }); onPersist({ [key]: v }); });
  let t = 0;
  input.addEventListener('change', () => { clearTimeout(t); t = setTimeout(() => onRelease?.(input.valueAsNumber), SAVE_DEBOUNCE_MS); });
  render();
  return { set(v) { input.value = String(v); render(); } };
}
