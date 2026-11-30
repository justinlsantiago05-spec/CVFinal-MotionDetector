# What a subagent sees, and design best practices

**Source(s):**
- https://code.claude.com/docs/en/sub-agents

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- A subagent sees:
  - its own system prompt (plus environment details)
  - the task message
  - the CLAUDE.md hierarchy (unless `omitClaudeMd`)
  - a git status snapshot
  - its preloaded skills
  - a sibling roster when SendMessage is available

  It does **not** see the parent's conversation or files the parent already read.
- ⇒ Agent bodies must say where knowledge lives ("Before you answer: read `knowledge/<agent>/`"), because the agent won't inherit it.
- Best practices:
  - Focused agents.
  - Descriptions that single out one agent.
  - "Limit tool access."
  - Check agents into version control.
- Spawn depth defaults to 3 levels (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). Our hub-and-spoke design keeps it to 1 below the orchestrator.
