# Subagent file format (frontmatter reference)

**Source(s):**
- https://code.claude.com/docs/en/sub-agents

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Location: `.claude/agents/<name>.md` (project). The body is the system prompt.
- **Required:**
  - `name`: unique, ≤ 256 chars, no `:`, must not start with `-`.
  - `description`: when to delegate. Add "use proactively" to encourage automatic delegation.
- **Optional:**
  - `tools`: comma list or YAML list. Inherits all tools if omitted. If no entry resolves, the agent fails to launch.
  - `disallowedTools`: removed from the inherited or specified tools.
  - `model`: `sonnet`, `opus`, `haiku`, `fable`, a full ID, or `inherit`.
  - `permissionMode`, `maxTurns`, `autoCompactWindow`.
  - **`skills`**: preloads the full content (max 32). It's not an access list.
  - `mcpServers`, `hooks`, `memory` (`user`/`project`/`local`), `background`, `omitClaudeMd`, `effort`, `isolation: worktree`.
  - `color`: red, blue, green, yellow, purple, orange, pink or cyan.
  - `initialPrompt`, `experimental`.
- To preload skills, "use the `skills` field rather than listing `Skill`" in tools.
- A missing or disabled listed skill is skipped with a debug-log warning, so validate the wiring.
