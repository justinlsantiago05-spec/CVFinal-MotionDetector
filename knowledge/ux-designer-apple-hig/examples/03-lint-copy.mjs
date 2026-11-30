// Example 03 — lint the copy deck against Apple HIG writing + alert guidance, so copy quality is testable.
// Rules (each cites the HIG):
//   R1 action/button labels start with a verb; never "OK", "Yes", "No"      (Alerts: "Prefer verbs…avoiding 'Yes' and 'No'")
//   R2 every error state has an action or a "how to fix" message              (Writing: "be clear about what someone can do to fix it")
//   R3 no technical jargon outside the health panel                           (Writing: "Choose words that are easily understood")
//   R4 one term for the thing we save: "event" (not scan/capture/recording/clip) (Writing: "Build language patterns. Consistency…")
//   R5 titles in sentence case, concise (≤ 40 chars); messages ≤ 140 chars       (Writing: "If you can use fewer words, do so.")
//   R6 alerts: a Cancel action + exactly one destructive action that's in the list (Alerts: destructive style, cancel button)
//   R7 empty states give a next step                                           (Writing: "Provide clear next steps on any blank screens")
// Run: node knowledge/ux-designer-apple-hig/examples/03-lint-copy.mjs [deck.json]
// Sources: https://developer.apple.com/design/human-interface-guidelines/writing
//          https://developer.apple.com/design/human-interface-guidelines/alerts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERBS = ['Start', 'Try', 'Reload', 'Review', 'Delete', 'Cancel', 'Restart', 'Reset', 'Allow', 'Open', 'Close', 'Download', 'Turn', 'Keep'];
const BANNED_BUTTONS = /^(ok|okay|yes|no)$/i;
const JARGON = /\b(wasm|webassembly|indexeddb|idb|mat|worker|opencv|blob|getusermedia|cdn|quota|mog2|contour|threshold)\b/i;
const OFF_TERMS = /\b(scans?|captures?|recordings?|clips?)\b/i;
const ERROR_STATES = ['OpenCVFailed', 'CameraDenied', 'CameraBusy', 'NoCamera', 'DBBlocked', 'StorageFull'];
const PROPER = new Set(['Motion', 'Detector', 'OpenCV']);   // allowed capitals after the first word (product name)

export function lint(deck) {
  const issues = [];
  const add = (where, rule, msg) => issues.push(`${rule} ${where}: ${msg}`);
  const walk = (obj, where, inHealth) => {
    for (const [k, v] of Object.entries(obj)) {
      const at = `${where}.${k}`;
      if (k.startsWith('_')) continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) { walk(v, at, inHealth || k === 'health'); continue; }
      const strings = Array.isArray(v) ? v : [v];
      for (const s of strings) {
        if (typeof s !== 'string') continue;
        if (!inHealth && JARGON.test(s.replace(/\{v\}/g, ''))) add(at, 'R3', `jargon in "${s}"`);
        if (OFF_TERMS.test(s)) add(at, 'R4', `use "event", not "${s.match(OFF_TERMS)[0]}"`);
        if (k === 'title') {
          if (s.length > 40) add(at, 'R5', `title too long (${s.length})`);
          const words = s.replace(/[?.!]/g, '').split(' ').slice(1);
          if (words.some(w => /^[A-Z]/.test(w) && !PROPER.has(w))) add(at, 'R5', `not sentence case: "${s}"`);
        }
        if (k === 'message' && s.length > 140) add(at, 'R5', `message too long (${s.length})`);
        if (k === 'action' || k === 'actions') {
          if (BANNED_BUTTONS.test(s)) add(at, 'R1', `banned label "${s}"`);
          else if (!VERBS.includes(s.split(' ')[0])) add(at, 'R1', `label should start with a verb: "${s}"`);
        }
      }
    }
  };
  walk(deck, 'deck', false);
  for (const st of ERROR_STATES) {
    const e = deck.states[st];
    if (!e) { add(`states.${st}`, 'R2', 'missing error state'); continue; }
    if (!e.action && !/then|try|close|connect|turn/i.test(e.message ?? '')) add(`states.${st}`, 'R2', 'no action or fix');
  }
  for (const [name, a] of Object.entries(deck.alerts ?? {})) {
    if (!a.actions?.includes('Cancel')) add(`alerts.${name}`, 'R6', 'needs a Cancel action');
    if (!a.destructive || !a.actions?.includes(a.destructive)) add(`alerts.${name}`, 'R6', 'destructive action must be one of the actions');
  }
  if (!deck.library?.empty?.action) add('library.empty', 'R7', 'empty state needs a next step');
  return issues;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const deckPath = process.argv[2] ?? path.join(here, '03-copy-deck.json');
const issues = lint(JSON.parse(fs.readFileSync(deckPath, 'utf8')));
// Self-test: the linter must catch a bad deck (negative control)
const bad = lint({ states: { CameraDenied: { title: 'Camera Access Denied By The Browser Settings Page', message: 'getUserMedia threw NotAllowedError', action: 'OK' } },
                   alerts: { del: { title: 'Delete?', actions: ['Yes', 'No'] } }, library: { empty: { title: 'No scans' } } });
const caught = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7'].filter(r => bad.some(i => i.startsWith(r)));
if (caught.length !== 7) { console.error('linter self-test failed; caught only', caught, bad); process.exit(2); }
if (issues.length) { issues.forEach(i => console.log('  ' + i)); console.log(`FAIL: ${issues.length} copy issue(s)`); process.exit(1); }
console.log(`PASS 03-lint-copy: deck is clean; negative control caught all 7 rule types (${bad.length} issues)`);
