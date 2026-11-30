# Claude Code subagents: delegation, context, parallel runs

**Source(s):**
- https://code.claude.com/docs/en/sub-agents

_Retrieved 2026-11-30. Notes are paraphrased from the official page(s) above; short quotes are marked with quotation marks._

- **Delegation:**
  - Claude delegates automatically based on "the task description in your request, the `description` field in subagent configurations, and current context".
  - It can also be explicit: by name, by @-mention, or by running the whole session as an agent with `--agent`.
- **Fresh context:**
  - "Each subagent starts with a fresh, isolated context window. It doesn't see your conversation history, previously invoked skills, or files Claude has already read."
  - Initial context: its system prompt, the **task message**, the **CLAUDE.md** files, a git status snapshot, and its **preloaded skills**.
  - ⇒ Every brief must be self-contained: task, owned files, contract excerpt, acceptance criteria, HANDOFF.
- **Parallel and background:**
  - Foreground subagents block. Background subagents run concurrently.
  - "You can run multiple subagents in parallel for independent investigations." Send all of a wave's Agent calls in **one** message.
- **Results** return to the parent, or as completion notifications for background runs.
- **Resume** an agent with SendMessage to keep its history. Use this for follow-ups on the same task.
- **Nesting:** subagents can spawn up to 3 levels below the main conversation. In this project only the orchestrator has the `Agent` tool (hub-and-spoke).
- **Best practices:** focused subagents, descriptions that "single out one subagent", limited tool access, and project agents checked into version control.
