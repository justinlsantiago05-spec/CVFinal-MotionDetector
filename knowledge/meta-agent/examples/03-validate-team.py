#!/usr/bin/env python3
"""Example 03: validate the agent team against the roster (run after ANY change to agents, skills or roster).

Checks:
  1. every .claude/agents/*.md has valid frontmatter: name, description, tools; color is allowed
  2. only `orchestrator` can use the Agent tool; every other agent has `disallowedTools: Agent`
  3. every `skills:` entry exists as .claude/skills/<name>/SKILL.md (missing ones are silently skipped by Claude Code!)
  4. no skill sets disable-model-invocation (it would block preloading); descriptions <= 1,536 chars
  5. agents' skills match docs/expert-roster.md section 3 exactly (lead plus shared, for every skill row)
  6. every agent has a model (opus/sonnet/haiku), a named "Who you are" persona, a confidence rule (flag < 85 %),
     and a matching row in docs/agent-brains.md
  7. every agent has a "Before you answer" section that points at its knowledge/ folder, and the folder has docs/ + examples/
Run: python3 knowledge/meta-agent/examples/03-validate-team.py   (exit 0 = valid)
Sources: https://code.claude.com/docs/en/sub-agents   (frontmatter fields, skills preloading, missing skill = warning)
         https://code.claude.com/docs/en/skills       (SKILL.md frontmatter, 1,536-char listing cap)
"""
import glob, os, re, sys
import yaml

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
os.chdir(ROOT)
COLORS = {'red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'}
PERSONA = {'Sable': 'ui-designer-apple-liquid-glass', 'Wren': 'ux-designer-apple-hig'}
problems = []

def fm(path):
    text = open(path, encoding='utf-8').read()
    m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
    if not m:
        problems.append(f'{path}: no frontmatter'); return {}, text
    return yaml.safe_load(m.group(1)), text

# skills
skills = {}
for p in sorted(glob.glob('.claude/skills/*/SKILL.md')):
    meta, text = fm(p)
    d = os.path.basename(os.path.dirname(p))
    if meta.get('name') != d: problems.append(f'{p}: name {meta.get("name")!r} != folder {d!r}')
    if meta.get('disable-model-invocation'): problems.append(f'{p}: disable-model-invocation blocks preloading')
    if len(meta.get('description', '')) > 1536: problems.append(f'{p}: description > 1,536 chars')
    title = re.search(r'^# (.+)$', text, re.M).group(1).strip()
    skills[d] = title
norm = lambda t: t.replace('`', '').strip()
title_to_dir = {norm(t): d for d, t in skills.items()}

# agents
agents = {}
for p in sorted(glob.glob('.claude/agents/*.md')):
    meta, text = fm(p)
    name = meta.get('name')
    for k in ('name', 'description', 'tools'):
        if not meta.get(k): problems.append(f'{p}: missing {k}')
    if meta.get('color') not in COLORS: problems.append(f'{p}: color {meta.get("color")!r} not allowed')
    tools = [t.strip() for t in str(meta.get('tools', '')).split(',')]
    if name == 'orchestrator':
        if 'Agent' not in tools: problems.append(f'{p}: orchestrator must have the Agent tool')
    elif meta.get('disallowedTools') != 'Agent':
        problems.append(f'{p}: experts must have disallowedTools: Agent (hub-and-spoke)')
    for s in meta.get('skills', []):
        if s not in skills: problems.append(f'{p}: skill {s!r} does not exist')
    if meta.get('model') not in {'opus', 'sonnet', 'haiku'}: problems.append(f'{p}: model must be opus, sonnet or haiku (got {meta.get("model")!r})')
    if not re.search(r'^## Who you are\nYour name is \*\*\w+\*\*', text, re.M): problems.append(f'{p}: missing "Who you are" with a first name')
    if 'confidence: NN%' not in text or 'NEEDS REVIEW (<85%)' not in text: problems.append(f'{p}: Before you answer must require a confidence score and flag < 85 %')
    brains = open('docs/agent-brains.md', encoding='utf-8').read() if os.path.exists('docs/agent-brains.md') else ''
    if f"| `{name}` |" not in brains or f"`{meta.get('model')}`" not in brains.split(f"| `{name}` |")[1].split('\n')[0]:
        problems.append(f'docs/agent-brains.md: row for {name} missing or model mismatch')
    if not re.search(r'^## Before you answer', text, re.M) or f'knowledge/{name}/' not in text:
        problems.append(f'{p}: missing "Before you answer" section pointing at knowledge/{name}/')
    for sub in ('docs', 'examples'):
        if not glob.glob(f'knowledge/{name}/{sub}/*'): problems.append(f'knowledge/{name}/{sub}/ is empty or missing')
    agents[name] = set(meta.get('skills', []))

# roster section 3 (the source of truth)
roster = open('docs/expert-roster.md', encoding='utf-8').read()
sec3 = roster[roster.index('## 3. Skills'):roster.index('## 4. Skill matrix')]
ALL = set(agents)
BUILDERS = {'opencv-js-expert', 'webassembly-expert', 'indexeddb-expert', 'camera-media-expert', 'frontend-engineer',
            'qa-test-engineer', 'netlify-deploy-expert', 'privacy-security-reviewer'}
def ids(cell):
    found = set(re.findall(r'`([a-z0-9-]+)`', cell))
    for persona, agent in PERSONA.items():
        if persona in cell: found.add(agent)
    if 'all builder agents' in cell: found |= BUILDERS
    if 'all agents' in cell: found |= ALL
    return found & ALL
expected = {a: set() for a in ALL}
rows = 0
for line in sec3.splitlines():
    cells = [c.strip() for c in line.strip().strip('|').split('|')]
    if len(cells) != 4 or cells[0] in ('Skill', '---') or set(cells[0]) <= {'-'}: continue
    d = title_to_dir.get(norm(cells[0]))
    if not d: problems.append(f'roster skill {cells[0]!r} has no SKILL.md with that title'); continue
    rows += 1
    for a in ids(cells[2]) | ids(cells[3]): expected[a].add(d)
for a in sorted(ALL):
    missing, extra = expected[a] - agents[a], agents[a] - expected[a]
    if missing: problems.append(f'{a}: missing skills from roster: {sorted(missing)}')
    if extra: problems.append(f'{a}: skills not in roster: {sorted(extra)}')

print(f'agents: {len(agents)}  skills: {len(skills)}  roster skill rows: {rows}')
if problems:
    print('\n'.join('  - ' + p for p in problems)); print(f'FAIL: {len(problems)} problem(s)'); sys.exit(1)
print('PASS 03-validate-team: agents, skills, roster wiring, hub-and-spoke and knowledge folders are consistent')
