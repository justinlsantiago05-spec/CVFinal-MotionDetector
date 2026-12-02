// Event library + detail + delete-with-undo. Pure DOM; data comes through the `source` adapter (db.js in Phase 4).
// Object URLs: one Map<id,url> per image kind; revoked when a card is removed, on re-render, and when the detail closes.
import { COPY, fmt } from './copy.js';
import { announce } from './announce.js';
import { openDialog, closeDialog } from './dialogs.js';
import { showToast } from './toasts.js';

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
export const timeOf = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
export const dateOf = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'medium' });
export const fileStamp = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`; };

/**
 * @param {{list: () => Promise<any[]>, get?: (id) => Promise<any>, remove: (id) => Promise<void> (deletes now), restore: (record) => Promise<id>, rename: (id, name) => Promise<void>, onCount: (n) => void, onStart: () => void}} source
 *   event = db.js record {id, timestamp, name, motionPercent, thumb, result, original}; list() is newest first.
 */
export function createLibrary(source) {
  let events = [];
  const thumbUrls = new Map();
  let detailUrls = new Map();       // 'result' | 'original' -> url
  let current = null;               // event shown in detail

  function revokeAll(map) { for (const u of map.values()) URL.revokeObjectURL(u); map.clear(); }

  const visible = () => events;
  const nameOf = (e) => e.name || fmt(COPY.library.defaultName, { time: timeOf(e.timestamp) });

  function render() {
    const list = visible();
    const keep = new Set(list.map((e) => e.id));
    for (const [id, url] of thumbUrls) if (!keep.has(id)) { URL.revokeObjectURL(url); thumbUrls.delete(id); }
    const grid = $('event-grid'); grid.replaceChildren();
    for (const e of list) {
      let url = thumbUrls.get(e.id);
      if (!url) { url = URL.createObjectURL(e.thumb ?? e.result); thumbUrls.set(e.id, url); }
      const li = document.createElement('li'); li.className = 'event-card';
      const b = document.createElement('button'); b.type = 'button'; b.dataset.id = e.id;
      // The name must contain all the visible text (WCAG 2.5.3): name, date and motion size.
      b.setAttribute('aria-label', `${fmt(COPY.library.cardLabel, { name: nameOf(e), date: dateOf(e.timestamp) })}, ${fmt(COPY.sliders.minSize.output, { v: Number(e.motionPercent).toFixed(1) })}`);
      const img = document.createElement('img'); img.src = url; img.alt = fmt(COPY.event.view.thumbAlt, { name: nameOf(e) }); img.width = 160; img.height = 120;
      const name = document.createElement('span'); name.className = 'name'; name.textContent = nameOf(e); name.setAttribute('aria-hidden', 'true');
      const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = `${dateOf(e.timestamp)}, ${fmt(COPY.sliders.minSize.output, { v: Number(e.motionPercent).toFixed(1) })}`;   // same words as the aria-label meta.setAttribute('aria-hidden', 'true');
      b.append(img, name, ' ', meta); li.append(b); grid.append(li);
    }
    $('library-empty').hidden = list.length > 0;
    $('library-count').textContent = fmt(COPY.library.count.message, { n: list.length });
    source.onCount(list.length);
  }

  async function refresh() { events = await source.list(); render(); }

  // ---- detail ----
  function showView(kind) {
    const e = current; if (!e) return;
    const url = detailUrls.get(kind);
    const img = $('detail-image');
    img.src = url;
    img.alt = fmt(COPY.event.view[kind === 'result' ? 'resultAlt' : 'originalAlt'], { name: nameOf(e) });
    $('detail-caption').textContent = COPY.event.view[kind === 'result' ? 'resultCaption' : 'originalCaption'];
  }
  let detailOpener = null;
  const inDetail = () => !$('detail-view').hidden;
  function openDetail(id, opener) {
    const e = events.find((x) => x.id === id); if (!e) return;
    current = e; detailOpener = opener; revokeAll(detailUrls);
    detailUrls.set('result', URL.createObjectURL(e.result));
    detailUrls.set('original', URL.createObjectURL(e.original ?? e.result));
    $('library-title').textContent = nameOf(e);
    $('detail-name').textContent = nameOf(e);
    $('detail-meta').textContent = `${dateOf(e.timestamp)}. ${fmt(COPY.event.meta.motionSize, { pct: Number(e.motionPercent).toFixed(1) })}`;
    $('view-result').checked = true; endRename(false);
    showView('result');
    $('library-list').hidden = true; $('detail-view').hidden = false; $('detail-back').hidden = false;
    $('library-title').tabIndex = -1; $('library-title').focus();
  }
  function backToList({ focus = true } = {}) {
    revokeAll(detailUrls); $('detail-image').removeAttribute('src'); current = null;
    $('detail-view').hidden = true; $('detail-back').hidden = true; $('library-list').hidden = false;
    $('library-title').textContent = COPY.library.title;
    if (!focus) return;
    if (detailOpener?.isConnected) detailOpener.focus();
    else ($('event-grid').querySelector('button') ?? $('library-title')).focus();
  }
  $('detail-back').addEventListener('click', () => backToList());
  // Esc goes back one level, then closes.
  $('library').addEventListener('cancel', (e) => { if (inDetail()) { e.preventDefault(); backToList(); } });
  $('library').addEventListener('close', () => { if (inDetail()) backToList({ focus: false }); });
  document.querySelectorAll('input[name="view"]').forEach((r) => r.addEventListener('change', () => r.checked && showView(r.value)));
  $('event-grid').addEventListener('click', (ev) => { const b = ev.target.closest('button[data-id]'); if (b) openDetail(Number(b.dataset.id) || b.dataset.id, b); });

  // ---- rename ----
  function startRename() {
    $('name-view').hidden = true; $('rename-form').hidden = false; $('rename-error').hidden = true;
    const i = $('rename-input'); i.value = nameOf(current); i.focus(); i.select();
  }
  function endRename(focusBtn = true) {
    $('rename-form').hidden = true; $('name-view').hidden = false;
    if (focusBtn) $('rename-btn').focus();
  }
  $('rename-btn').addEventListener('click', startRename);
  $('rename-cancel').addEventListener('click', () => endRename());
  $('rename-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRename(); } });
  $('rename-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('rename-input').value.trim();
    if (!v) { const er = $('rename-error'); er.textContent = COPY.event.rename.emptyError; er.hidden = false; $('rename-input').focus(); return; }
    await source.rename(current.id, v); current.name = v;
    $('detail-name').textContent = v; $('library-title').textContent = v; showView($('view-original').checked ? 'original' : 'result');
    render(); endRename();
    announce(fmt(COPY.event.rename.done, { name: v })); showToast(fmt(COPY.event.rename.done, { name: v }));
  });

  // ---- download ----
  function download(kind) {
    const blob = kind === 'result' ? current.result : (current.original ?? current.result);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `motion-${fileStamp(current.timestamp)}-${kind}.jpg`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    showToast(COPY.event.download.done);
  }
  $('detail-download-result').addEventListener('click', () => download('result'));
  $('detail-download-original').addEventListener('click', () => download('original'));

  // ---- delete: immediate. The full record stays in memory for Undo (restoreEvent); nothing depends on a pagehide flush. ----
  $('detail-delete').addEventListener('click', () => {
    const e = current;
    confirmAlert(COPY.alerts.deleteEvent, $('detail-delete'), async () => {
      // The list already holds the full record (Blobs included): keep it in memory for Undo and issue the delete at once,
      // synchronously inside the click, so leaving the page right afterwards cannot cancel it.
      let record = e;
      try { await source.remove(e.id); } catch (err) { console.error('delete failed', err); return; }
      events = events.filter((x) => x.id !== e.id);
      backToList({ focus: false });
      render();                                               // object URLs of the removed card are revoked here
      ($('event-grid').querySelector('button') ?? $('library-title')).focus();
      announce(COPY.announce.EventDeleted);
      showToast(COPY.event.delete.done, {
        duration: 8000, actionLabel: COPY.event.delete.undo,
        onAction: async () => {
          try { await source.restore(record ?? e); await refresh(); } catch (err) { console.error('restore failed', err); return; }
          announce(COPY.event.delete.undone); showToast(COPY.event.delete.undone);
        },
        onEnd: () => { record = null; },                      // the toast expired: drop the in-memory record
      });
    });
  });

  $('library-empty-start').addEventListener('click', () => { closeDialog('library'); source.onStart(); });

  return { refresh, render, get count() { return visible().length; } };
}

// ---- the single alertdialog (delete event / reset app data); Cancel is focused first ----
export function confirmAlert(spec, opener, onConfirm) {
  $('alert-title').textContent = spec.title;
  $('alert-message').textContent = spec.message;
  $('alert-cancel').textContent = spec.actions[0];
  $('alert-confirm').textContent = spec.destructive;
  const dlg = openDialog('alert', opener);
  $('alert-cancel').focus();
  const cancel = () => { cleanup(); dlg.close(); };
  const ok = () => { cleanup(); dlg.close(); onConfirm(); };
  const cleanup = () => { $('alert-cancel').removeEventListener('click', cancel); $('alert-confirm').removeEventListener('click', ok); dlg.removeEventListener('close', cleanup); };
  $('alert-cancel').addEventListener('click', cancel);
  $('alert-confirm').addEventListener('click', ok);
  dlg.addEventListener('close', cleanup);
}
