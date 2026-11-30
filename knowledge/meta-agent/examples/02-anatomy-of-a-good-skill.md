# Example 02: Anatomy of a good skill (annotated)

> What good looks like:
> - The description leads with the use case and trigger words.
> - The body is short, actionable and verified, with a clear "done when".
> - Details that are too long go into supporting files in the skill folder.
> - Nothing in the frontmatter prevents preloading into subagents.
>
> Source: https://code.claude.com/docs/en/skills
> - Frontmatter fields.
> - "Put the key use case first: the combined `description` and `when_to_use` text is truncated at 1,536 characters."
> - "Keep `SKILL.md` under 500 lines."
> - `disable-model-invocation: true` "also prevents the skill from being preloaded into subagents."

```markdown
---
name: indexeddb-transactions                # = folder name .claude/skills/indexeddb-transactions/
description: "Write correct IndexedDB transactions: readwrite scope, auto-commit (never await non-IDB work inside),
  oncomplete/onerror/onabort, QuotaExceededError. Use whenever reading or writing IndexedDB or seeing
  TransactionInactiveError."                # what + when + the error text people will search for
# NO disable-model-invocation (would block preloading into indexeddb-expert / qa-test-engineer)
---

# IndexedDB transactions
**Roster group:** 3.3 · **★ Lead:** `indexeddb-expert` · **Shared with:** `qa-test-engineer`, `camera-media-expert`
                                             # traceability back to the roster matrix
## Rules                                     # few, concrete, each one prevents a real bug
- Never `await` toBlob/fetch/timers inside a transaction. Verified in Chromium: the write is lost with
  InvalidStateError ("transaction has finished") or TransactionInactiveError.
## Code                                      # minimal, correct, copy-pasteable
## Done when                                 # testable checklist
```

## How skills relate to agents and knowledge
| Layer | Holds | Loaded |
|---|---|---|
| `.claude/skills/<name>/SKILL.md` | Shared, **project-specific rules and recipes** (one skill, many agents) | Preloaded into each agent listing it in `skills:` |
| `knowledge/<agent>/docs/` | **Official reference notes** with source links, for one agent | Read on demand ("Before you answer") |
| `knowledge/<agent>/examples/` | **Runnable, verified worked examples** | Read, and run when unsure |
| `docs/0N-*.md` | Project research and decisions | Read on demand |

When an example run disproves a skill (this happened in this repo: `resolve(cv)` looping forever, `SyntaxError` vs `NetworkError`, missing `connect-src data:`), fix the **skill** and the **docs**, and keep the example as the regression proof.
