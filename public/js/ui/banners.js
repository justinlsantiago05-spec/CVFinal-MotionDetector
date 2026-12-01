// Banners: .banner[data-kind=error|info] > p.banner-text(.banner-title + message) + button.banner-action. Never role="alert";
// text goes through announce(). Only one error banner at a time; info banners queue behind it and never replace it.
import { announce } from './announce.js';

const host = () => document.getElementById('banners');
let errorBanner = null;
const infoQueue = [];
let infoShown = null;

function build(kind, { title, message, action, onAction, onClose }) {
  const el = document.createElement('div');
  el.className = 'banner'; el.dataset.kind = kind;
  const p = document.createElement('p'); p.className = 'banner-text';
  const t = document.createElement('strong'); t.className = 'banner-title'; t.textContent = title;
  p.append(t);
  if (message) p.append(' ', document.createTextNode(message));
  el.append(p);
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
  errorBanner = el; host().prepend(el);
  announce([opts.title, opts.message].filter(Boolean).join('. ') + '.');
  if (focus && btn) btn.focus();
  return el;
}
export function clearError() { errorBanner?.remove(); errorBanner = null; }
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
