#!/usr/bin/env python3
"""Regenerate public/js/ui/copy.js from the copy deck in docs/ux-flows.md (section 5, first ```json block).
Run from anywhere: python3 tools/gen-copy.py"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
md = (ROOT / 'docs' / 'ux-flows.md').read_text(encoding='utf-8')
m = re.search(r'## 5\. Copy deck.*?```json\n(.*?)\n```', md, re.S)
if not m:
    raise SystemExit('copy deck JSON block not found in docs/ux-flows.md')
deck = json.loads(m.group(1))
deck.pop('_about', None)
out = (
    "// UI strings: the single source for all visible text and announcements (owner: frontend-engineer).\n"
    "// GENERATED from the copy deck in docs/ux-flows.md section 5 by tools/gen-copy.py. Do not hand-edit strings here;\n"
    "// change the deck and run: python3 tools/gen-copy.py. {braces} are filled by fmt().\n"
    "export const COPY = " + json.dumps(deck, indent=2, ensure_ascii=False) + ";\n\n"
    "/** Fill {placeholders}. @param {string} s @param {Record<string,string|number>} [vars] */\n"
    "export const fmt = (s, vars = {}) => s.replace(/\\{(\\w+)\\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));\n"
)
(ROOT / 'public' / 'js' / 'ui' / 'copy.js').write_text(out, encoding='utf-8')
print('wrote public/js/ui/copy.js')
