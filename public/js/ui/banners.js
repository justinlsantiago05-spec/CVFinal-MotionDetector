// Banners: .banner[data-kind=error|info] > p.banner-text(.banner-title + message) + button.banner-action. Never role="alert";
// text goes through announce(). Only one error banner at a time; info banners queue behind it and never replace it.
import { announce } from './announce.js';

/** Title + message as one string with a single full stop between and none doubled at the end. */
export const joinAnnouncement = (title, message) => {
  const t = String(title).replace(/[.!?]+$/, '');
  return message ? `${t}. ${message}` : t;
};

const host = () => document.getElementById('banners');
let errorBanner = null;
const infoQueue = [];
let infoShown = null;

function build(kind, { title, message, action, onAction, help }) {
  const el = document.createElement('div');
  el.className = 'banner'; el.dataset.kind = kind;
  const t = document.createElement('p'); t.className = 'banner-title'; t.textContent = title; el.append(t);
  if (message) { const p = document.createElement('p'); p.className = 'banner-text'; p.textContent = message; el.append(p); }
  if (help) {   // "How do I do this?" disclosure
    const d = document.createElement('details'); const sm = document.createElement('summary'); sm.textContent = help.link;
    const ol = document.createElement('ol'); help.steps.forEach((x) => { const li = document.createElement('li'); li.textContent = x; ol.append(li); });
    d.append(sm, ol); el.append(d);
  }
  let btn = null;
  if (action) {
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn btn-secondary banner-action'; btn.textContent = action;
    btn.addEventListener('click', () => onAction?.());
    el.append(btn);
  }
  return { el, btn };
}

/** Error banner. focus: move focus to the action (only when the user's own action caused it, or the app is blocked). */
export function showError(opts, { focus = false } = {}) {
  clearError();
  const { el, btn } = build('error', opts);
  errorBanner = el; host().append(el);
  announce(joinAnnouncement(opts.title, opts.message), { repeat: true });   // repeat: a Try again that fails again must still give feedback
  if (focus && btn) btn.focus();
  return el;
}
export function clearError() { errorBanner?.remove(); errorBanner = null; }
/** Overlay error (DBBlocked): sits above whatever camera state is active; state changes never clear it. */
let overlayEl = null;
export function showOverlay(opts, { focus = false } = {}) {
  overlayEl?.remove();
  const { el, btn } = build('error', opts);
  overlayEl = el; host().prepend(el);
  announce(joinAnnouncement(opts.title, opts.message), { repeat: true });
  if (focus && btn) btn.focus();
}
export const hasError = () => !!errorBanner;

/** Info banner. autoDismissMs: remove after that time. announceText: optional (default title + message). */
export function showInfo(opts, { autoDismissMs = 0, silent = false } = {}) {
  infoQueue.push({ opts, autoDismissMs, silent });
  pump();
}
function pump() {
  if (infoShown || errorBanner || !infoQueue.length) return;
  const { opts, autoDismissMs, silent } = infoQueue.shift();
  const close = () => { infoShown?.remove(); infoShown = null; pump(); };
  const { el } = build('info', { ...opts, onAction: () => { opts.onAction?.(); if (opts.closeOnAction) close(); } });
  infoShown = el; host().append(el);
  if (!silent) announce(opts.announce ?? opts.title);
  if (autoDismissMs) setTimeout(() => { if (infoShown === el) close(); }, autoDismissMs);
}
/** Re-run the queue (call after clearError()). */
export const flushInfo = pump;


// ---- status line: the deck `message` for the current state, first child of .banner-region (.status-detail). Visual only. ----
export function setStatusDetail(message, { link, onLink } = {}) {
  const el = document.getElementById('status-detail');
  el.replaceChildren();
  if (!message) { el.hidden = true; return; }
  el.append(message);
  if (link) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn'; b.textContent = link;
    b.addEventListener('click', () => onLink?.()); el.append(' ', b);
  }
  el.hidden = false;
}

/** Info notice that never expires (Incognito): has its own Close button and sits outside the info queue, so it never blocks other info banners. */
export function showNotice({ title, message, closeLabel }, { silent = true } = {}) {
  const { el } = build('info', { title, message, action: closeLabel, onAction: () => el.remove() });
  host().append(el);
  if (!silent) announce(joinAnnouncement(title, message));
  return el;
}
