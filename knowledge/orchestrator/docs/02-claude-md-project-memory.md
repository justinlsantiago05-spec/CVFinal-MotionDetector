# CLAUDE.md: project memory every agent loads

**Source(s):**
- https://code.claude.com/docs/en/memory

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- Project instructions live in `./CLAUDE.md` or `./.claude/CLAUDE.md`. Also `~/.claude/CLAUDE.md` (user), `./CLAUDE.local.md` (local), and managed policy files.
- Files from the filesystem root down to the working directory load at launch. Subdirectory CLAUDE.md files load on demand.
- Imports: `@path/to/file`, up to 4 hops.
- Write instructions that are **specific** ("concrete enough to verify"), **concise** ("target under 200 lines per CLAUDE.md file"), and **structured** (headers and bullets).
- Path-scoped rules go in `.claude/rules/*.md` with `paths:` frontmatter.
- **Why it matters for orchestration:** subagents load CLAUDE.md too. The **contracts, ownership table and locked decisions** in CLAUDE.md are the shared ground truth for every parallel expert. Any contract change must be written there before briefing consumers.
