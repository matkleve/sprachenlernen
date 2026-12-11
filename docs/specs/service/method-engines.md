# Method engines

<!-- id: SPEC-service-method-engines -->
<!-- use-case: UC-046 -->
<!-- status: active -->

Which catalogue Methods the app can **run** today, on which routes, and what
data they read and write. The catalogue lists fifty-three ways to practise;
engines are the runnable subset.

Parent contract: [`practice-model.md`](practice-model.md). Catalogue schema:
[`method-catalogue.md`](method-catalogue.md).

## Scope

- **In:** the engine concept; the shipped **card engine** (`srs-session` on
  `/words/review`); the **exercise runner**
  ([`exercise-runner.md`](../feature/exercise-runner.md) on `/practice`);
  routing rules (`lib/methods/method-session.ts`); what feeds Progress and Words today.
  Per-method matrix: [`METHOD-IMPLEMENTATION-MATRIX.md`](../../METHOD-IMPLEMENTATION-MATRIX.md).
- **Out:** menu composition (method-menu); individual session FSMs
  (review-session, exercise-runner); building every catalogue Method.

## The three layers

| Layer | What it is | Ships today |
| --- | --- | --- |
| **Method catalogue** | Data — every named way to practise, hosted or off-app | 53 methods, browsable at `/methods` |
| **Method engine** | Code that turns one Method into a session | **Seven built:** card (`srs-session`); exercise (`partial-dictation`, `full-dictation`, `extensive-reading`, `reading-aloud`, `build-a-sentence`, `free-production`) |
| **Destination** | Where a learner goes for a kind of work — Methods, Words, Progress | Three (ADR-0009) |

A **hosted** catalogue entry (`hosted: true`) means the product intends to run it
in-app. It does **not** mean a session exists yet. Thirty-four methods are
hosted; **seven** are runnable today.

## Card engine (shipped)

| Field | Value |
| --- | --- |
| Method id | `srs-session` |
| Route | `/words/review?method=srs-session` |
| Pool | [`starter-deck.md`](starter-deck.md) — meaning-recall Tasks |
| Scheduler | [`scheduler.md`](scheduler.md) (FSRS) |
| Writes | [`review-log.md`](review-log.md) |
| Home surface | [`words-home.md`](../feature/words-home.md) at `/words` |

Future card-based Methods (form recall, audio recall, cloze …) extend this
engine on the same route. **Form-recall** Tasks ship in
[`form-recall-pool.md`](form-recall-pool.md) — staged after meaning-recall is
held for the same Word.

## Exercise runner (shipped shell; composers in progress)

| Field | Value |
| --- | --- |
| Methods | Thirty-four hosted minus `srs-session` — see [`exercise-recipe-composer.methods.md`](exercise-recipe-composer.methods.md) |
| Route | `/practice?method=…` ([`practice.md`](../page/practice.md)) |
| Step model | prepare · do · wait · submit · review · decide |
| Components | Forty-one runner widgets — [`exercise-step-components.md`](exercise-step-components.md) |
| Recipes | Composed at Start — [`exercise-recipe-composer.md`](exercise-recipe-composer.md) |
| Writes | Session log (future); `decide` may create cards — never silently |

Built: shell + six exercise Methods — see [`exercise-recipe-built.ts`](../../../lib/exercise/exercise-recipe-built.ts). Build order:
[`plans/exercise-runner.md`](../../plans/exercise-runner.md).

## Routing

| Catalogue state | From method menu card | From method detail |
| --- | --- | --- |
| Hosted, card engine (`srs-session`) | Opens Words review directly | Start → Words review |
| Hosted, exercise runner (when built) | Method overview (`/methods/{id}`) | Start → `/practice?method=…` |
| Hosted, engine not built | Detail page | Honest not-built copy; no Start |
| Off-app (`hosted: false`) | Detail page | Off-app copy; no Start |

Implementation: `usesWordsReview`, `cardHrefForMethod`, `sessionHrefForMethod`
in `lib/methods/method-session.ts`.

## What feeds learner readings today

Only **card-engine Reviews** produce data Progress and Words can read:

- pool-local vocabulary (`held` / `fragile` / `new`)
- recall-stability signal on `/progress`
- method-menu **current standing**

Input methods (extensive reading, listening …), off-app methods, and hosted
methods without engines produce **no** layer-1 signals yet. That is expected
until their engines ship — not a bug in the catalogue.

## Engine queue

Order is load-bearing — see IMPLEMENTATION-PLAN § Track B engine phase and
[`plans/exercise-runner.md`](../../plans/exercise-runner.md):

1. ~~Spanish starter pool (2000 lemmas)~~ — shipped
2. Form→lemma tables — pool and signal shipped. Card-side form practice:
   [`form-practice.md`](form-practice.md) (still blocked on inverse index)
3. **Exercise runner** (T-E1–E8) — platform for dictation, writing, listening
   drills; first real method after T-W7 coverage
4. T-B3 remainder (extrapolation + per-skill levels)
5. Offline / PWA
6. T-B10b remainder (readiness)
7. T-B4 numerator (guided hours practised)

## Acceptance criteria

- [ ] Given any hosted method other than `srs-session`, when the menu card is
      tapped, then the method overview opens — not Words review and not `/practice`.
- [ ] Given `srs-session`, when the menu card is tapped, then Words review opens
      without passing through the overview.
- [ ] Given a built exercise-runner method, when the menu card is tapped, then
      the method overview opens; `/practice` opens only from **Start** on that page.
- [ ] Given review history from `srs-session` only, when Progress renders, then
      pool-local vocabulary and recall stability may have data and all four
      skills remain *not measured*.
- [ ] Given the catalogue, when `hosted: true` is read, then no code path may
      assume a session exists — routing uses `cardHrefForMethod` /
      `sessionHrefForMethod`, and no surface builds `?method=srs-session` by hand.
      Enforced by a grep test on `app/` and `features/`.

## Check

`npm test -- method-session progress`

Two files, because the criteria are in two places: the routing rules are in
`lib/methods/method-session.test.ts`, and "skills stay *not measured* on card-engine
Reviews alone" can only be observed where Progress is rendered. A `Check` that
named only the first would have left that criterion unverified while looking
covered.
