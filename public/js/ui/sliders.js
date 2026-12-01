// Slider bindings: live output + aria-valuetext on `input`; immediate onLive; debounced, merged persist.
import { SAVE_DEBOUNCE_MS } from './config.js';

export function createPersister(save, ms = SAVE_DEBOUNCE_MS) {
  let pending = {}, t = 0;
  return (partial) => {
    Object.assign(pending, partial);           // merge: never drop the other slider's value
    clearTimeout(t);
    t = setTimeout(() => { const p = pending; pending = {}; save(p); }, ms);
  };
}

export const SLIDERS = {
  sensitivity: { short: (v) => `${v}`, long: (v) => `Sensitivity ${v} of 100` },
  minSizePct:  { short: (v) => `${v.toFixed(1)} % of frame`, long: (v) => `Minimum size ${v.toFixed(1)} percent of frame` },
};

export function bindSlider(input, output, key, { onLive, onPersist }) {
  const fmt = SLIDERS[key];
  const render = () => {
    const v = input.valueAsNumber;
    output.textContent = fmt.short(v);
    input.setAttribute('aria-valuetext', fmt.long(v));
    return v;
  };
  input.addEventListener('input', () => { const v = render(); onLive({ [key]: v }); onPersist({ [key]: v }); });
  render();
  return { set(v) { input.value = String(v); render(); } };
}
