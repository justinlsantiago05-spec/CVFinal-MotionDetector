// Native <dialog> + showModal(): built-in focus trap, inert page, Esc (cancel) and ::backdrop.
// A stack of openers returns focus to whatever opened each dialog (detail returns to the library card, library to its button).
import { registerDialog, unregisterDialog } from './announce.js';

const stack = [];   // [{ dialog, opener }]

export function openDialog(id, opener = document.activeElement) {
  const dialog = document.getElementById(id);
  if (!dialog || dialog.open) return dialog;
  stack.push({ dialog, opener });
  registerDialog(dialog);
  dialog.showModal();
  if (!dialog.contains(document.activeElement)) (dialog.querySelector('[autofocus]') || dialog).focus();
  return dialog;
}

export function closeDialog(id) { document.getElementById(id)?.close(); }
export const topDialog = () => stack[stack.length - 1]?.dialog ?? null;

function onClosed(dialog) {   // fires for close(), Esc (cancel -> close) and form dismissal
  unregisterDialog(dialog);
  const i = stack.findIndex((e) => e.dialog === dialog);
  if (i < 0) return;
  const { opener } = stack.splice(i, 1)[0];
  let target = opener;
  if (!target || !target.isConnected || target.closest('[inert]') || target.disabled) {
    const below = stack[stack.length - 1]?.dialog;                      // e.g. the card was removed: fall back to the dialog underneath
    target = below?.querySelector('h2') ?? document.getElementById('start-stop');
    if (target && !target.matches('button,a,input,[tabindex]')) target.tabIndex = -1;
  }
  target?.focus();
}

export function initDialogs() {
  document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('close', () => onClosed(d));
    d.addEventListener('click', (e) => {            // click on ::backdrop reports the dialog itself as target
      if (e.target !== d || d.getAttribute('role') === 'alertdialog') return;
      const r = d.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) d.close();
    });
  });
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open-dialog]');
    if (o) { openDialog(o.dataset.openDialog, o); return; }
    const c = e.target.closest('[data-close-dialog]');
    if (c) c.closest('dialog')?.close();
  });
}
