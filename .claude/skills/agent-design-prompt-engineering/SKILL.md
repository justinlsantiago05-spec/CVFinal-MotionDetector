---
name: agent-design-prompt-engineering
description: "Write and tune Claude Code subagent definitions (.claude/agents/*.md), skill files (.claude/skills/*/SKILL.md), tool permissions and hand-off contracts. Use when creating or fixing an agent, adding a skill, or when an agent misbehaves or misses hand-offs."
---

# Agent design and prompt engineering

**Roster group:** 3.1 Team operations · **★ Lead:** `meta-agent` · **Shared with:** `orchestrator`

Source: `docs/expert-roster.md` §3 and §4. The project rules are in `CLAUDE.md`.

## What you must know (Claude Code docs)
- **Subagents** live in `.claude/agents/<name>.md`. YAML frontmatter `name` and `description` are required. Optional fields: `tools`, `disallowedTools`, `model`, `skills`, `color`, `permissionMode`, `maxTurns`, `memory`, `isolation`, `effort`. The body is the system prompt.
- Add "use proactively" to a `description` to encourage automatic delegation. Descriptions decide routing, so make them specific.
- `skills:` **preloads the full SKILL.md content** into the subagent at startup (up to 32 names). Listed skills must exist and must not set `disable-model-invocation: true`.
- **Skills** live in `.claude/skills/<name>/SKILL.md`. `description` is recommended: lead with the use case (description + `when_to_use` are capped at 1,536 chars). Keep SKILL.md under 500 lines and put details in supporting files.
- Subagents can spawn subagents (up to 3 levels). **In this project only `orchestrator` may**, because experts have `disallowedTools: Agent` to enforce hub-and-spoke hand-offs.

## How to apply
1. Derive agents and skills from `docs/expert-roster.md` (§1 jobs, §2 ownership, §3 skills, §4 matrix, §5 playbook). The roster is the source of truth.
2. Each agent body must contain: mission, files owned, files reviewed, inputs and outputs, constraints, the **HANDOFF block** format, and its definition of done.
3. Give least-privilege `tools`. Designers and reviewers don't need broad write access to code.
4. After any change, check: every `skills:` entry resolves to a directory in `.claude/skills/`, every skill's "Lead / Shared with" matches the matrix, and `CLAUDE.md` still describes the team.

## Done when
- [ ] Agents ↔ skills wiring matches the roster matrix exactly.
- [ ] No agent other than `orchestrator` can call the `Agent` tool.
