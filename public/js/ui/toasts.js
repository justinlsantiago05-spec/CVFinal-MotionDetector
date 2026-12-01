// Visual toasts (not live regions). One at a time. The timer pauses while hovered or focused (WCAG 2.2.1).
let current = null;

/** @returns {{dismiss: () => void}} */
export function showToast(text, { actionLabel, onAction, onEnd, duration = 4000 } = {}) {
  const host = document.getElementById('toasts');
  current?.dismiss();
  const el = document.createElement('div');
  el.className = 'toast';
  const span = document.createElement('span'); span.textContent = text; el.append(span);
  if (actionLabel) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-secondary'; b.textContent = actionLabel;
    b.addEventListener('click', () => { onAction?.(); handle.dismiss(true); });
    el.append(b);
  }
  let left = duration, started = performance.now(), t = 0, done = false;
  const arm = () => { started = performance.now(); t = setTimeout(() => handle.dismiss(), left); };
  const pause = () => { clearTimeout(t); left -= performance.now() - started; };
  el.addEventListener('pointerenter', pause); el.addEventListener('pointerleave', () => { if (!done) arm(); });
  el.addEventListener('focusin', pause); el.addEventListener('focusout', () => { if (!done && !el.matches(':hover')) arm(); });
  const handle = {
    dismiss(acted = false) {
      if (done) return; done = true; clearTimeout(t); el.remove(); if (current === handle) current = null;
      if (!host.childElementCount && host.matches(':popover-open')) host.hidePopover();
      if (!acted) onEnd?.();
    },
  };
  host.append(el); current = handle; arm();
  if (host.showPopover && !host.matches(':popover-open')) host.showPopover();   // top layer: stays above (and reachable inside) an open modal dialog
  return handle;
}
