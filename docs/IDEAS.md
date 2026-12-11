# Ideas

Raw ideas that are not yet a use case. A use case is a person's goal, tested by
whether its outcomes are observable — an idea is a **mechanism** someone
noticed working elsewhere, before anyone has checked whether it serves a goal
this product actually has. That check is the whole reason this file is
separate from `use-cases/`: writing "Success looks like: session shows five
colours of dot" would smuggle a UI decision into a use case before the goal
behind it was named.

**An idea graduates when:** someone names the use case(s) it would serve, checks
it against existing specs for conflicts, and either writes the use case + spec,
or records why it was rejected, in this file.

**An idea is rejected, not deleted**, when it conflicts with a settled decision
— rejection with a reason is the record that stops it resurfacing identically
in six months.

---

## Status legend

`🆕 unevaluated` · `🔍 in evaluation` · `✅ graduated → UC-NNN` · `❌ rejected`

---

## 2026-08-20 — Five user stories: content, sessions, and enthusiasm

**Status:** **🔍 evaluated** (owner review 2026-08-20). Normative overrides in
[`study/archive/ARCH-046-method-length-and-level-matched-content.md`](study/archive/ARCH-046-method-length-and-level-matched-content.md).

**Clarification — "topic on the fly" (rejected):** an earlier draft meant
*picking a random slice of a long podcast at session compose time*. Owner
rejected that framing. Product language: **topic chip** (Politik, News) +
**adapt to my level** — not dynamic topic detection.

### 1 · Always fifteen cards — no guessing

**Story:** As a daily reviewer, I want **exactly fifteen cards** every review so
I know what I am signing up for, so that I can build a habit without re-deciding
session size.

| | |
| --- | --- |
| **Evidence** | SRS + predictable session end ([04](study/STUDY-004-flashcards-srs.md), Duolingo S2 **[A]**) |
| **Enthusiasm** | **High** for habit learners — removes one decision |
| **Risk** | Due queue &lt; 15 some days — spec must define padding |
| **Verdict** | **✅ Ship** — `srs-session` `durations: [15]` only |
| **Links** | UC-039, UC-045 |

### 2 · Read the whole article — do not stop mid-story

**Story:** As someone reading news, I want the **entire article** in one session,
not a timed excerpt with "more elsewhere", so that I read something real.

| | |
| --- | --- |
| **Evidence** | Connected discourse **[A/B]** ([05](study/STUDY-005-input-reading-listening.md)) |
| **Enthusiasm** | **Very high** — windowed readers frustrate |
| **Risk** | Menu filter uses **full-body read estimate**, not truncation |
| **Verdict** | **✅ Ship** — `full` unit only for text extensive-reading |
| **Links** | UC-007, [`material-unit.md`](specs/service/material-unit.md) |

### 3 · Today's politics at my A2 level

**Story:** I want **political news at my level** when I tap Politik, so I can
follow current events without a dictionary wall.

| | |
| --- | --- |
| **Evidence** | Simplification comprehension **[B]**; authenticity **[C]** ([17](study/STUDY-015-own-content.md)) |
| **Enthusiasm** | **Very high** — timely, personal, shareable |
| **Risk** | Factual/adaptation errors — label **adapted**, UC-023 |
| **Verdict** | **✅ Ship as primary** for catalogue news — owner 2026-08-20 |
| **Links** | UC-030 (revised), UC-007 |

### 4 · Before Start, tell me exactly what I get

**Story:** I want **one honest line** before Start (*"15 cards"* or *"1 article ·
adapted · ~6 min"*) so starting is not a leap.

| | |
| --- | --- |
| **Evidence** | Visible session end **[A]** ([01](study/STUDY-001-duolingo.md) S2) |
| **Enthusiasm** | **High** — trust |
| **Verdict** | **✅ Ship** — session contract on detail |
| **Links** | UC-039, [`method-session-viability.md`](specs/service/method-session-viability.md) |

### 5 · Paste a link — make it readable at my level

**Story:** I want to **paste a URL** and get a version at **my level**, so the app
helps real life not only its catalogue.

| | |
| --- | --- |
| **Evidence** | Own content **[D]** product fit ([17](study/STUDY-015-own-content.md)) |
| **Enthusiasm** | **Very high** — word-of-mouth |
| **Risk** | Privacy (UC-029), consent, paywalls, quality |
| **Verdict** | **✅ Ship after catalogue news** — same engine as #3 |
| **Links** | UC-029, UC-030 |

### Rejected from this review

| Idea | Why |
| --- | --- |
| Menu slider sizes session | study/45 — filter only |
| Cut articles to time window | Owner 2026-08-20 |
| SRS 2/10/20 packages | Owner — fixed 15 |
| Podcast window-mining without adaptation | Replaced by #3 |

---

## 2026-08-12 — Same-session card requeueing + per-card status dots

**Status:** split. Requeueing → **✅ graduated → [UC-071](use-cases/UC-071-get-a-wrong-card-back-before-the-session-ends.md)**.
Status dots → still **🆕 unevaluated**, deliberately left here — see "Where
this would land if it graduates" below; it is not required for UC-071 and may
never become its own use case.

**Source:** owner, observing other vocabulary apps' session UX.

### The mechanism, as described

- Grading a card **"medium"** (Hard) sends it to the **end of the current run**
  — not tomorrow, *later in the same session*. Grading **"hard"**/failing sends
  it back **~5 cards ahead**, sooner than the end.
- A card can therefore appear **more than once in one run**.
- A row of small rectangles at the bottom shows every card's status **for this
  run**, left to right:
  - light grey — not worked yet
  - dark green — done (graded well, not queued again)
  - light green — requeued for a repeat later in the run (seeing it turns it
    light green immediately; it only turns **dark** green after being answered
    well **again** on the repeat)
  - orange — medium
  - red — not known at all
- Seeing that a light-green card is coming back is treated as acceptable, even
  though the learner then "knows" a specific card is 5 slots away — the idea
  notes this tension itself.

### How the feedback would be saved — resolved 2026-08-12

Asked and answered: **no new persistence, and the cross-session half of this
is already built.**

- Every graded attempt — first look or a same-run repeat — is just one more
  `{ taskId, at, grade }` row appended to `review_log`. Same shape as today,
  written more than once per card within a run instead of once. No schema
  change.
- "A card that needed more tries comes back sooner" is not a feature to add —
  it is `stabilityAfterLapse` in `lib/review/scheduler.ts` (already shipped): an
  `again`/`hard` grade lowers `stability`, which shortens `intervalDays`,
  which moves `due` closer. Once the repeat's grades land in the log via the
  point above, FSRS produces exactly this outcome for free.
- The opposite proposal — "all cards that finish a run get 3 or 8 days ±
  randomness, regardless of tries" — would be a **downgrade**: it discards the
  per-card difficulty signal that is the documented reason this app uses FSRS
  over a cruder scheduler ([`study/STUDY-004-flashcards-srs.md`](study/STUDY-004-flashcards-srs.md)).
- What genuinely has no existing equivalent: the **within-run** gap ("back in
  ~5 cards"). FSRS's shortest native interval is fractional *days* (its
  `again` weight is ≈0.49 days) — it cannot express "N cards from now" at any
  setting. That half must be **session-local, client-only state** (the
  review-session FSM's queue/position, already thrown away at session end
  today) — never sent through the scheduler.
- So: two tracks, not one mechanism — (1) every attempt still writes a normal
  review row, unchanged; (2) which cards are still pending this run, and how
  many times each has repeated, lives only in client session state. They do
  not need to be reconciled with each other because they answer different
  questions (this run's order vs. tomorrow's date).

### Why this is not a small addition

It touches three things this project already has opinions about:

1. **`buildSession` builds a fixed queue once**
   ([`session-builder.md`](specs/service/session-builder.md)) with no concept
   of inserting a card mid-run. This is a real gap to close, but — see above —
   it does **not** conflict with FSRS's due dates, because those are never
   shown to the user anywhere (`docs/specs/feature/review-session.md`,
   `docs/specs/feature/words-home.md`, `docs/specs/page/words.md`,
   [UC-006](use-cases/UC-006-come-back-after-a-break.md) all forbid a due
   count, badge, or backlog figure). One visible clock only — the run in
   front of you — so a same-run repeat has nothing to compete with for trust.
2. **UC-039 already claims "the count never grows while the learner is working
   through it."** A same-run repeat does not grow the *total* (the card was
   already counted), but `position of total` stops meaning "how far through a
   list of distinct items you are" — position 12 of 15 could be a card's third
   appearance. That is a real UX-copy conflict to resolve, not just an
   implementation detail.
3. **UC-013 (the leech trap) already has an answer for "keeps failing"** —
   suspend after *n* failures and offer a **diagnosis + repair** (confusion with
   another word, too many meanings, no context), explicitly **not** "more
   repetition". A same-run bring-it-back-in-5 is exactly the "more repetition"
   response UC-013 was written to replace for the *cross-session* leech case.
   Does a same-run repeat count toward the failure count that trips suspension,
   or is it a separate, gentler mechanism for use *within* one sitting before
   the cross-session leech logic ever engages? Undecided.
4. **The five-colour dot strip needs design tokens that do not exist yet.**
   `app/globals.css` today has exactly three semantic scales: `accent`,
   `danger`, `success` (plus neutrals). There is no `warning`/orange token, and
   "light green vs dark green" is not two shades either token currently
   defines. AGENTS.md boundary 3 (no raw colours in components) means the token
   set would need to grow *before* this could ship, which is itself a design
   decision (does orange mean the same thing everywhere it might appear later,
   e.g. a future warning banner?).

### Resolved — the two products were split, not merged

Two different products were hiding inside one description; splitting them,
rather than answering one combined "should we build this" question, is the
2026-08-12 outcome:

- **(a) A within-run rehearsal buffer** — closer to Anki's "again" queue or
  Duolingo's per-lesson retry loop. Session-scoped, thrown away at session end,
  orthogonal to FSRS.
- **(b) A visible session-progress indicator** — replacing or supplementing
  `copy.progress(position, total)` text with a per-card status strip. Could
  ship **independently** of (a): dots could show *bucket* (new/shaky/held) for
  today's queue without any within-run requeueing existing at all.

These do not have to be one feature. Splitting them is itself a decision worth
making explicitly before either becomes a use case.

### Where the spec will land

- **(a)**, now [UC-071](use-cases/UC-071-get-a-wrong-card-back-before-the-session-ends.md),
  will extend [`session-builder.md`](specs/service/session-builder.md) +
  [`review-session.states.md`](specs/feature/review-session.states.md) — the
  FSM's `advancing` transition needs to sometimes re-insert rather than only
  advance an index. **Sensitive** change class: `review-session.md` already
  tags itself "stateful UI with persistence".
- **(b)**, if it ever graduates, is a `review-session` UI change plus a token
  addition, and would need its own acceptance criteria for what each colour
  claims — see UC-064's insistence that a shown figure "states what counts as
  having one" plainly.

### Related, do not conflate

- [UC-005](use-cases/UC-005-trust-the-review-schedule.md) — trusting the
  cross-session schedule. Checked 2026-08-12: no conflict, because the
  schedule this use case protects is never rendered as a date/count/badge
  anywhere the learner can compare it against a same-run mechanic.
- [UC-039](use-cases/UC-039-see-todays-session-before-starting.md) — session
  composition and progress visibility; the "count never grows" rule lives here
  and any change to what `position`/`total` mean must be checked against it.
- [UC-013](use-cases/UC-013-stop-losing-time-on-one-card.md) — the cross-session
  leech trap; the diagnosis-and-repair answer this use case already commits to.

---

## 2026-08-12 — How would the app detect *why* a card keeps failing?

**Status:** design note, not a lifecycle idea — it serves an existing use case
([UC-013](use-cases/UC-013-stop-losing-time-on-one-card.md): a card that keeps
failing gets **suspended and diagnosed** — "you're confusing it with *X*" —
rather than just repeated more) instead of an undecided one, so it skips the
graduate/reject states above. Recorded here because [ADR-0004](adr/0004-word-task-data-model.md)
already assumes a diagnosis mechanism exists ("minimal-pair tasks appear only
when a confusion is detected") without saying how, and UC-013 has no spec yet
to answer it in.

**The constraint that shapes everything:** review sessions are Anki-style
self-grading only (`again`/`hard`/`good`/`easy`) — never a typed answer. A
grade carries **zero content signal**: it says "this went badly," never *why*
or *what the learner said instead*. Any detection of "confused with X" has to
come from somewhere other than the grade itself.

### Three tiers, in order of reliability

1. **Static — known before the first review, no learner behaviour needed.**
   Properties of the *card*, computable once at content-build time from data
   already on hand:
   - **Too many meanings** — the source gloss (Kaikki) already lists every
     sense; a card folding N ≥ 2 senses into one gloss is flaggable at build
     time, not inferred from failures.
   - **No context** — a card with no example sentence is a static fact,
     checkable by field presence.
   - **Confusion with a neighbour word** — compare every card's `lemma`
     against every other `lemma` in the *same pool* (edit distance ≤ 1–2, or
     shared stem) at build time. `pero` vs `perro` is caught by an
     edit-distance check alone — no review data required.
   - **Sound contrast** — a per-language-pair confusability table (which
     phoneme pairs a given L1 struggles with in a given L2) is linguistic
     knowledge, not behavioural data, and is what
     [UC-014](use-cases/UC-014-hear-a-difference-i-cannot-hear.md) already
     needs for its own purpose — one table could serve both.
2. **Behavioural — from the review log alone.** The only thing self-grading
   actually provides: repeated `again`/`hard` grades crossing the lapse
   threshold. This tells the app **that** something is wrong — the leech
   pattern already implemented in `stabilityAfterLapse`/`lapseThreshold`
   (`lib/review/scheduler.ts`) — never **what**. Inferring "confused with X" from
   grade timing alone (e.g. two cards failed in the same session) is a false
   signal: it would flag any two hard cards reviewed back to back.
3. **Ask, once, at the moment of suspension.** Tier 2 cannot name a cause;
   tier 1 can only produce *candidates*. The last mile has to be a direct,
   low-friction ask — tap-to-confirm, never free text (nothing here reads
   free text) — with tier 1's candidates pre-filled as the choices, e.g.
   "Confused with *perro*?" / "Too many meanings?" / "No context?" / "Can't
   hear the difference?" / "Something else." One screen, one tap, turns a
   guess into a confirmed diagnosis without asking the learner to type or
   self-diagnose from a blank slate.

**The formula, as one rule:** tier 1 generates candidate causes at
content-build time (cheap, deterministic, offline, reusable across every
learner who ever gets this card); tier 2 decides *when* to ask (the leech
threshold already exists); tier 3 turns a candidate into a confirmed diagnosis
with one tap. Nothing here needs typed-answer analysis or free-text NLP, which
this app does not have and is not adding.

### Resolved 2026-08-12 (decisions 14–15, UX)

- **Tier 1 neighbour-collision detection runs at deck-build time** and ships
  as static metadata on the card. Tier 2–3 are per learner. Candidates are
  never auto-diagnoses.
- **Threshold:** Levenshtein distance **1**, both lemmas length **3–8**.
  Distance 2 rejected for v1. Build gate script required before merge.

---

## 2026-08-18 — Mixed stacks + listening defer entry point

**Status:** **🔍 in evaluation** (mixed stacks); listening defer UI **deferred**
until mixed stacks ship.

**Source:** owner — *Can't listen now* on `/methods` does not fit today's model
(one method = one session, no interleaved listening steps). The control only
earns its place when sessions can mix listening and non-listening work.

### The mechanism

- A **mixed stack** is a single practice run that interleaves steps from more
  than one method or modality — e.g. read a paragraph, then gap-fill from the
  same source without audio, then a short recall card.
- **Listening defer** (UC-077) belongs on **that session's chrome**: one tap
  hides or downgrades upcoming listening steps for 15 minutes, with a clear
  resume time — not as a catalogue-wide filter on `/methods`.
- **Already shipped (dormant):** `lib/methods/listening-defer.ts`, exercise-runner
  `type-only` gap-fill when defer is active in client storage.

### What graduates when

- Mixed-stack session model spec + use case(s) named.
- Defer UI on session chrome re-ships with mixed stacks; menu **Ton** row stays
  out unless owner revisits.

### Rejected for now

- Method-menu **Ton** refine row — removed 2026-08-18; wrong surface before
  mixed stacks exist.
