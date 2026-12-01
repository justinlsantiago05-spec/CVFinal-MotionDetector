# Example 01: Anatomy of a good subagent file (annotated)

> What good looks like:
> - A description specific enough that Claude delegates to exactly this agent.
> - Least-privilege tools.
> - The hub-and-spoke guard.
> - Preloaded skills that match the roster.
> - A body that says what the agent owns, how it proves "done", and how it hands work back.
>
> Sources:
> - https://code.claude.com/docs/en/sub-agents (frontmatter fields; "use proactively"; `skills` preloads full content; subagents start with a fresh context)
> - https://code.claude.com/docs/en/memory (CLAUDE.md is loaded into subagents too)

```markdown
---
name: indexeddb-expert                      # unique, lowercase-hyphen; no ':' (reserved for plugins)
description: "IndexedDB persistence expert. Use proactively for db.js: the versioned schema …"
                                             # ↑ names the files and situations, so routing is unambiguous
tools: Read, Glob, Grep, Edit, Write, Bash, WebFetch   # only what the job needs
disallowedTools: Agent                      # hub-and-spoke: experts can't launch agents; the orchestrator routes
model: sonnet                               # opus = hardest reasoning, sonnet = everyday engineering/design, haiku = small checklists
color: blue
skills:                                     # FULL SKILL.md content injected at startup (max 32)
  - indexeddb-schema-versioning             # must exist in .claude/skills/<name>/SKILL.md, or it is silently skipped
  - indexeddb-transactions
  - retention-storage-policy
  - …                                       # exactly the roster §3/§4 lead + shared rows for this agent
---

You are the **IndexedDB expert**.           # identity first

**Job (roster):** …                          # copied verbatim from docs/expert-roster.md §1

## Who you are                               # first name + personality that fits the job + why this model

## Before you answer                         # knowledge folder first; prefer it over memory; confidence score, flag < 85 %
Read every file in knowledge/indexeddb-expert/ (docs/ and examples/) …

## You own                                   # from roster §2 (ownership table): files + reviewers
- `public/js/db.js` …

## Must-follow rules                         # the few rules whose violation causes real bugs (verified ones first)

## Definition of done                        # testable, points at examples/QA scenarios

## Hand-off protocol                         # the HANDOFF block the orchestrator parses

## Preloaded skills                          # human-readable list (mirrors frontmatter)
```

## Checklist (enforced by `03-validate-team.py`)
- [ ] `name`, `description` and `tools` are present; `color` is one of red, blue, green, yellow, purple, orange, pink, cyan.
- [ ] `orchestrator` has `Agent`; every other agent has `disallowedTools: Agent`.
- [ ] Every `skills:` entry exists, and the set equals the roster's lead and shared rows for this agent.
- [ ] `model` is `opus`, `sonnet` or `haiku` and matches `docs/agent-brains.md`; "Who you are" gives a first name.
- [ ] "Before you answer" requires `confidence: NN%` and flagging below 85 %.
- [ ] There is a "Before you answer" section, and `knowledge/<name>/docs` and `knowledge/<name>/examples` are non-empty.

## Common mistakes
- A vague description ("helps with storage"), so the wrong agent gets the task.
- Listing `Skill` in `tools` to "get" skills. Use the `skills:` field instead (per the docs).
- Telling an expert to "ask the camera expert". It can't, so it must use `needs_from` in its HANDOFF.
- Putting long reference material in the agent body. It belongs in skills or the knowledge folder.
