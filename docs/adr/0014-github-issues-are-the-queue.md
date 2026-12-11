# ADR-0014 — GitHub Issues are the queue

- **Status:** Accepted
- **Date:** 2026-12-11
- **Supersedes:** the opening section of
  [`IMPLEMENTATION-PLAN.md`](../IMPLEMENTATION-PLAN.md) ("there is deliberately
  no separate kanban board or issue tracker")
- **Context:** [`ROADMAP.md`](../ROADMAP.md), [`WORKFLOW.md`](../WORKFLOW.md)

## Context

Until now the one queue was `IMPLEMENTATION-PLAN.md`. The argument for that was
sound — a second list of "what is outstanding" drifts from the first — and it
held while one person and one agent worked the file in order.

It stopped holding in August 2026:

- The file grew to 924 lines, most of them struck-through history. Finding what
  was open meant reading what was closed.
- Work arrived from several agents in parallel. Eighteen pull requests were
  left open, some superseded by others, and the plan could not say which.
- `main` went red on 2026-08-22 and stayed red until 2026-12-11. Nothing in a
  markdown file is assignable, closable or visible on a pull request, so
  nothing made the breakage anyone's task.
- The owner asked for issues (2026-12-11).

## Decision

**GitHub Issues are the single queue.** One issue per piece of work; milestones
are the roadmap phases; labels say who may pick it up.

| Question | Where the answer lives |
| --- | --- |
| What is open, and what is next? | Issues, ordered by milestone — summary in [`ROADMAP.md`](../ROADMAP.md) |
| What should it do? | The spec. An issue links to its spec; it never replaces it |
| Why this order? | [`ROADMAP.md`](../ROADMAP.md) and [`backlog/BL-011`](../backlog/BL-011-roadmap-open-questions.md) |
| What was decided, and when? | ADRs and the diary — unchanged |

Labels that carry process meaning:

- **`agent-ready`** — fully specified; an agent may start without asking.
- **`decision-needed`** — blocked on the owner. An agent that picks this up
  writes down the options and stops (`AGENTS.md` boundary 8).
- **`sensitive`** — change class Sensitive applies.

`IMPLEMENTATION-PLAN.md` is frozen as the historical record of stage 1 and
keeps its brief template. It receives no new tasks.

## Consequences

- An issue can drift from its spec. The rule that prevents it: behaviour is
  never specified in an issue. If an issue and a spec disagree, the spec wins
  and the issue is stale.
- A `⚠ SPEC GAP` still lives in the spec or use case it blocks; the issue links
  to it and carries `decision-needed`.
- Task ids from the plan (`T-B3`, `T-W6`, …) stay valid as search keys and are
  quoted in issue titles where one exists.
- Closing an issue requires the three layers of
  [`AGENT-PITFALLS.md`](../AGENT-PITFALLS.md) §21 for learner-facing work:
  verified, merged, deployed.
