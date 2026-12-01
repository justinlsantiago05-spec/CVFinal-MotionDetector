// The only way text reaches a live region. Rules (docs/ux-flows.md section 4):
//  - identical consecutive text is skipped;
//  - never two messages in the same tick: messages in one tick coalesce and only the LAST (most specific) is set;
//  - successive messages are spaced >= MIN_GAP_MS so assistive tech does not merge them;
//  - target = the topmost open modal dialog's own region (the rest of the page is inert while it is open), else #status.
const MIN_GAP_MS = 120;
let pending = null, timer = 0, lastSetAt = 0;
const lastByRegion = new WeakMap();
const openDialogs = [];   // maintained by dialogs.js

export const registerDialog = (d) => { openDialogs.push(d); };
export const unregisterDialog = (d) => { const i = openDialogs.indexOf(d); if (i >= 0) openDialogs.splice(i, 1); };

export function currentRegion() {
  const top = openDialogs[openDialogs.length - 1];
  return (top && top.querySelector('[role="status"]')) || document.getElementById('status');
}

/** @param {string} text @param {{repeat?: boolean}} [opts] repeat: allow the same text again (a second saved event) */
export function announce(text, { repeat = false } = {}) {
  if (!text) return;
  pending = { text, repeat };
  if (timer) return;                                  // already scheduled: later call in this tick replaces the earlier one
  const wait = Math.max(0, lastSetAt + MIN_GAP_MS - performance.now());
  timer = setTimeout(flush, wait);
}

function flush() {
  timer = 0;
  const msg = pending; pending = null;
  const region = currentRegion();
  if (!msg || !region) return;
  if (!msg.repeat && lastByRegion.get(region) === msg.text) return;
  lastByRegion.set(region, msg.text);
  lastSetAt = performance.now();
  region.textContent = '';                            // re-set so an identical repeat is announced again
  region.textContent = msg.text;
}
