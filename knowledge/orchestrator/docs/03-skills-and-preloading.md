# Skills and how they reach the experts

**Source(s):**
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Project skills live in `.claude/skills/<name>/SKILL.md`. The `description` (with `when_to_use`) is capped at 1,536 characters in the listing.
- An agent's `skills:` field injects the **full** skill content at startup (up to 32). Unlisted skills can still be invoked through the Skill tool.
- `disable-model-invocation: true` blocks preloading. A missing skill is skipped with only a debug-log warning, so run `knowledge/meta-agent/examples/03-validate-team.py`.
- **Orchestration rule:**
  - Don't restate skill content in briefs; the expert already has it.
  - Do include the task-specific parts: files, contract excerpt, acceptance tests, and pointers into `knowledge/<agent>/examples/`.
