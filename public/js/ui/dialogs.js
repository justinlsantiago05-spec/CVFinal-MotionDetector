// Native <dialog> + showModal(): built-in focus trap, inert page, Esc (cancel) and ::backdrop.
// Each dialog remembers its opener and returns focus there on close (close(), Esc, or form dismissal).
import { registerDialog, unregisterDialog } from './announce.js';
import { clearToasts } from './toasts.js';

const openers = new Map();

// A modal dialog makes everything outside it inert, so the toast region (Undo!) moves into the topmost open dialog and back.
function homeToasts() {
  const host = document.getElementById('toasts');
  const top = [...document.querySelectorAll('dialog[open]')].pop();
  const target = top ?? document.querySelector('main');
  if (host && host.parentElement !== target) target.append(host);
}   // dialog -> opener element

export function openDialog(id, opener = document.activeElement) {
  const dialog = document.getElementById(id);
  if (!dialog || dialog.open) return dialog;
  clearToasts();
  openers.set(dialog, opener);
  registerDialog(dialog);
  dialog.showModal();
  homeToasts();
  return dialog;
}
export const closeDialog = (id) => document.getElementById(id)?.close();

function onClosed(dialog) {
  unregisterDialog(dialog);
  homeToasts();
  const opener = openers.get(dialog); openers.delete(dialog);
  if (opener && opener.isConnected && !opener.closest('[inert]') && !opener.disabled && !opener.hidden) opener.focus();
  else document.getElementById('start-stop')?.focus();
}

export function initDialogs() {
  document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('close', () => onClosed(d));
    d.addEventListener('click', (e) => {            // a click on ::backdrop reports the dialog itself as target
      if (e.target !== d || d.getAttribute('role') === 'alertdialog') return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
  });
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open-dialog]');
    if (o) { openDialog(o.dataset.openDialog, o); return; }
    const c = e.target.closest('[data-close-dialog]');
    if (c) c.closest('dialog')?.close();
  });
}
