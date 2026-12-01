// Modal sheets: Escape closes, focus is trapped while open and returned to the opener on close.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
let openSheet = null, opener = null;

export function openSheetById(id, openerEl = document.activeElement) {
  const sheet = document.getElementById(id);
  if (!sheet) return;
  if (openSheet) closeSheet();
  opener = openerEl; openSheet = sheet;
  sheet.hidden = false;
  document.getElementById('sheet-backdrop')?.removeAttribute('hidden');
  (sheet.querySelector('[data-autofocus]') || sheet.querySelector(FOCUSABLE) || sheet).focus();
}

export function closeSheet() {
  if (!openSheet) return;
  openSheet.hidden = true;
  document.getElementById('sheet-backdrop')?.setAttribute('hidden', '');
  const back = opener; openSheet = null; opener = null;
  if (back && back.isConnected) back.focus();
}

export function initSheets() {
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-open-sheet]');
    if (t) { openSheetById(t.dataset.openSheet, t); return; }
    if (e.target.closest('[data-close-sheet]') || e.target.id === 'sheet-backdrop') closeSheet();
  });
  document.addEventListener('keydown', (e) => {
    if (!openSheet) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
    if (e.key !== 'Tab') return;
    const items = [...openSheet.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}
