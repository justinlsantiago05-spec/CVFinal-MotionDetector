# Skill file format (frontmatter reference)

**Source(s):**
- https://code.claude.com/docs/en/skills

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Location: `.claude/skills/<skill-name>/SKILL.md`. It may include supporting files (`reference.md`, `examples.md`, `scripts/`). Keep `SKILL.md` under 500 lines.
- Frontmatter:
  - `name` defaults to the folder name. It may not contain `<`, `>`, control or invisible characters, or double spaces.
  - **`description`** is recommended. "Put the key use case first." Description plus `when_to_use` are truncated at **1,536 characters**.
  - `argument-hint`, `arguments`.
  - **`disable-model-invocation`**: true means only the user can run it, **and it can't be preloaded into subagents**.
  - `user-invocable: false` hides it from the `/` menu.
  - `allowed-tools`, `disallowed-tools`, `model`, `effort`.
  - `context: fork` + `agent` runs the skill in a subagent.
  - `hooks`, `paths` (activation globs), `shell`, `metadata`, `license`, `compatibility`.
