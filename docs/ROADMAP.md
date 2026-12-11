# Roadmap

**Written 2026-12-11** after a full review of the repository. This page is the
summary; the queue itself is [GitHub Issues](https://github.com/matkleve/sprachenlernen/issues),
grouped into the milestones below ([ADR-0014](adr/0014-github-issues-are-the-queue.md)).
When this page and an issue disagree, the issue is newer.

## The goal

A learner can practise with evidence-backed methods and see **a level they can
believe** — per skill, computed from their own review data, able to go down,
with every number open to inspection. Speaking is the goal the level serves
(BL-011, question 15). The reasoning is in [`study/`](study/README.md).

## Where the project stands

**Built (stage 1, August 2026):** accounts on Supabase; three destinations
(`/methods`, `/words`, `/progress`); FSRS review with requeue and card
reporting; a catalogue of 53 methods with filters, standing and session
contracts; an exercise runner with 7 methods running in-app; Spanish and
Italian at 2000 lemmas each, with form-recall; a content pipeline (Wikinews
ingest, level adaptation with a delivery gate, learner texts with consent);
app chrome in English and German. About 66,000 lines, 1,639 tests, 114 specs,
79 use cases.

**Not built — and it is the centre of the product:** the level. `/progress`
shows pool-local counts; all four skills read "not measured". 27 of 34 hosted
methods have a spec and no runner. Nothing works offline.

**State on 2026-12-11, before this review's fixes:**

| Finding | Since | Now |
| --- | --- | --- |
| App did not compile — a lab stylesheet lost a selector and every route returned 500 | 2026-08-22 | Fixed |
| Typecheck red (`countSentences` imported from the wrong module) | 2026-08-25 | Fixed |
| Token gate: 245 violations, all in experiment code | 2026-08-21 | Green — labs zone |
| 9 tests red (fixtures pinned to live catalogue data) | 2026-08-25 | Fixed — frozen fixture in `tests/fixtures/` |
| Supabase project paused — production has no backend | unknown | #211 — restore refused: free plan allows two active projects |
| 18 open pull requests, all conflicting; 176 remote branches | August | 12 left (#205 landed; #148 #159 #199 #202 closed) — #212 |
| CI failing on `main` and not blocking merges | 2026-08-25 | #213 |
| No commit between 2026-08-25 and 2026-12-11 | | |

### Technical assessment

Scored as (impact + risk) × (6 − effort), each 1–5.

| Debt | Impact | Risk | Effort | Score | Where |
| --- | ---: | ---: | ---: | ---: | --- |
| Red `main` is mergeable; scoped verify skips the test suite | 5 | 5 | 1 | 50 | #213 |
| Tests coupled to live content data | 4 | 4 | 2 | 32 | Done |
| Stale PRs hold ~7,000 unmerged lines (listening methods, form practice) | 4 | 4 | 3 | 24 | #212, #225, #226 |
| Backend paused; no deploy since August | 5 | 5 | 1 | 50 | #211 |
| `lib/` flat, 246 root files | 4 | 2 | 3 | 18 | Done — [ADR-0015](adr/0015-lib-domains-and-the-labs-zone.md) |
| Experiments able to break the product | 3 | 5 | 2 | 32 | Done — labs zone + `check:boundaries` |
| 51 lint warnings (was 83); six specs at the line cap | 2 | 2 | 2 | 16 | #216, #235 |
| Two upward imports from `lib/` | 2 | 2 | 1 | 20 | Done — gate tolerates none |
| 44 MB of experiment images | 2 | 1 | 1 | 15 | #217 |

What is sound and should be kept: the spec-first process and its gates, the
scheduler and lexicon (heavily tested, adversarially reviewed), the RLS
access-control suite, the append-only review log, the simulation harness.
The process is heavier than the project's current size needs, but it is the
reason a three-month gap could be picked up from the documents alone.

The pattern behind most of the debt: in the last week of August, effort moved
from the product's core (the level) to its surface (wood textures — about 20 of
the 35 pull requests after 2026-08-20), several agents worked in parallel on stacked branches,
and the gate that should have stopped a broken merge was documented as
optional.

### Design assessment

Reviewed on the public pages and lab pages at 390 px and 1280 px. Signed-in
pages could not be rendered (backend paused) — they need a second pass after
#211.

- **Works well.** One coherent visual language: warm paper canvas, a single
  rust accent, serif for headings and sans for interface. The landing page
  leads with the product's actual claim and shows the real method menu instead
  of a screenshot. Copy is concrete ("15 minutes a day … is about 91 hours a
  year"). Tokens are enforced, and contrast is gated.
- **Cookie banner covers the call to action** on a phone's first visit (#231).
- **Method card titles are too long for their column** — five lines at three
  columns (#232).
- **Icon-only filter chips** with no visible meaning for a first-time user (#233).
- **Vocabulary methods have placeholder badges** (#141); card art polish is
  blocked on assets.
- **The progression theme is undecided** (#230). It is the most elaborate
  visual work in the repository and nothing is wired to it; it should wait for
  the level it would have to represent.

## Phases

Each phase is a GitHub milestone. Order is load-bearing: a later phase does not
start while an earlier one has open `bug` or `infra` issues.

| Phase | Outcome | Issues |
| --- | --- | --- |
| **0 · Green and live** | `main` builds and passes every gate; backend up; stale work triaged; CI blocks red merges | #211 #212 #213 #216 #217 #235 #240 (done: #210 #214 #215) |
| **1 · Finish the core loop** | The loop a learner already has survives a break and a bad card; content pipeline is legally cleared | ~~#218~~ (v0.55.0) · #219 (count fixed v0.56.0; diagnosis needs owner) · #220 (questions translated; sentence translation needs owner) · #221 (owner) · ~~#237~~ (v0.56.1) |
| **2 · A level you can believe** | Vocabulary estimate and CEFR skill levels with openable derivations; hours practised; method readiness | #222 (decision brief posted; held-count fix v0.56.2) · #223 (decision brief posted) · #224 (after #222) · #239 |
| **3 · Method breadth** | Audio step and listening methods; form practice; from 7 towards 34 hosted methods | #225 #226 #227 #228 |
| **4 · Offline and PWA** | A session completes without a connection and syncs exactly once | #229 #238 |
| **5 · Design and launch readiness** | Design findings fixed; progression theme decided; data constitution written | #141 #230 #231 #232 #233 #234 |

Phase 2 before Phase 3 is the one ordering worth defending: more methods make
the product bigger, the level makes it the product described in the README.

## Waiting on the owner

Issues labelled [`decision-needed`](https://github.com/matkleve/sprachenlernen/issues?q=is%3Aissue+is%3Aopen+label%3Adecision-needed):
restore the backend (#211), which pull requests to close (#212), branch
protection (#213), which design sources to keep (#217), legal answers for
partner feeds (#221), the anchor table for levels (#222), audio source and LLM
budget (#225, #228), the progression theme (#230), card titles (#232), the data
constitution (#234).

## For an agent picking up work

1. Read [`AGENTS.md`](../AGENTS.md), then [`AGENT-START.md`](AGENT-START.md).
2. Take the lowest-numbered open issue in the earliest open milestone that is
   labelled `agent-ready`. Do not start a `decision-needed` issue — write down
   the options in a comment and stop.
3. Find the code through [`lib/README.md`](../lib/README.md) and
   [`features/README.md`](../features/README.md).
