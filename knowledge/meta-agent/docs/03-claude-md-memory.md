# CLAUDE.md and rules (what to keep where)

**Source(s):**
- https://code.claude.com/docs/en/memory

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Load order: managed, user, project (`./CLAUDE.md` or `./.claude/CLAUDE.md`), then local `CLAUDE.local.md`, concatenated from root to cwd. Subdirectory files load on demand.
- Target under 200 lines per file. Longer files "consume more context and reduce adherence". Files over 4 MiB are skipped.
- Use `@imports` for big references, and `.claude/rules/*.md` with `paths:` for path-scoped rules.
- **Placement policy for this team:**

  | Content | Where |
  |---|---|
  | Team-wide decisions, contracts, ownership | CLAUDE.md |
  | Reusable project rules shared by several agents | skills |
  | Per-agent official references and verified examples | `knowledge/<agent>/` |
  | Research rationale | `docs/` |
