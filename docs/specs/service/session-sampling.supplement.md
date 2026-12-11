# Session sampling — supplement

<!-- id: SPEC-service-session-sampling-supplement -->
<!-- parent: SPEC-service-session-sampling -->
<!-- status: draft -->

Formulas, defaults, form staging, and **expected learner reactions** by scenario.
Normative rules stay in the parent; this file owns the math and UX research notes.

## Weight factors

For each candidate task `i`:

```
wᵢ = uᵢ × oᵢ × bᵢ × nᵢ × fᵢ × worldMatchᵢ
```

All factors ≥ `ε` (default `1e-6`) so every schedulable card keeps non-zero
probability — **no hard exclusion** except suspended/retired and deck filter.

### Urgency `uᵢ` (FSRS)

```
uᵢ = max(ε, 1 − Rᵢ(now))
```

`Rᵢ` from [`scheduler.md`](scheduler.md) `retrievability(task, now)` on the rebuilt task.

Replaces binary `due ≤ now`: a card with `due` tomorrow but `R = 0.88` can still
appear, with lower weight than `R = 0.55`.

### Break return `oᵢ` (T-W12, UC-006)

For a reviewed task past its `due`, with `d = min(daysOverdue, D)`:

```
oᵢ = (1 + α·d) × (1 + κ · min(1, d / G) · qᵢ)
```

`qᵢ` is how much of the **rest of the overdue pile** is rarer than `i`'s word:
1 for the most frequent overdue word, 0 for the rarest, 0 when fewer than two
words are overdue. Counted per word (siblings share a value); each other word
counts by its own ramp `min(1, d / G)` and the total is floored at 1, so a card
turning overdue this second does not move the others. `buildSession` computes
`q` once for the whole pile and reuses it for the priority-lemma draw. `oᵢ = 1` for new tasks, tasks not yet due, and a missing `due`.
Defaults `α = 0.08`, `D = 30`, `κ = 3`, `G = 7` (UC-006's break gap).

- **`oᵢ ≥ 1`, always.** A raw `1 / rank` factor (pull request 204) cut a
  rank-500 overdue card to 0.2 % of its weight while cards not yet due kept
  theirs — a returning learner saw overdue words *less*.
- **Relative to the pile, not the language.** A fixed curve over rank barely
  separates ranks 50 and 300, which is the whole pile of an early learner.
- **Intended side effect:** overdue cards crowd out new ones until the pile is
  absorbed (UC-006: "absorbed by the session"). An unsuspended task keeps its
  old `due` and so returns with the boost — it should come back soon.

### Foundation bias `bᵢ`

```
φ(H) = 1 / (1 + exp((H − H₀) / τ))

bᵢ = 1 + φ(H) × (β₁·fragileᵢ + β₂·struggledTodayᵢ + β₃·firstSuccessFragileᵢ)
```

| Symbol | Meaning |
| --- | --- |
| `H` | `heldMeaningRecall` count |
| `fragileᵢ` | 1 if task is fragile ([`vocabulary-snapshot.md`](vocabulary-snapshot.md)) |
| `struggledTodayᵢ` | 1 if last grade today is `again` or `hard` |
| `firstSuccessFragileᵢ` | 1 if exactly one successful review ever and last today is `good` |

No boost when last grade today is `good` or `easy` **unless** `firstSuccessFragile`
applies (one success total — still fragile).

### New-load `nᵢ`

For tasks with no reviews:

```
nᵢ = exp(−λ · N_newToday)
```

For tasks with reviews: `nᵢ = 1`.

`N_newToday` = count of tasks that received their **first** review today (any
grade). Soft throttle — at `λ = 0.2`, eight new today → `nᵢ ≈ 0.20` for
remaining new cards.

### Form staging `fᵢ`

For meaning-recall: `fᵢ = 1`.

For form-recall:

```
fᵢ = σ(k · meaningSuccesses)   // logistic, 0 until meaning has ≥1 success
```

Hard gate in [`form-recall-pool.md`](form-recall-pool.md) row 4 is **relaxed** when
sampling ships: `fᵢ` near zero until meaning reviewed; rises toward 1 as meaning
approaches held. Held meaning → `fᵢ = 1`.

### Lernwelt `worldMatchᵢ` (T-W24)

From [`learner-world.md`](learner-world.md). Session composition only — **does
not** change FSRS `due` or `applyReview`.

```
worldMatchᵢ = 1                    if activeWorld = general
worldMatchᵢ = γ                    if activeWorld ∈ lemma.worlds[]
worldMatchᵢ = 1                    otherwise
```

Default `γ = 1.5` (`DEFAULT_LEARNER_WORLD_CONFIG.gammaMatch`). Non-matching due
cards stay in the pool with `worldMatch = 1`; urgency `uᵢ` still governs when
they appear.

When attaching `samplingReason`, Lernwelt is **not** a default dominant factor —
world bias is invisible unless learner opens optional G1 disclosure.

## Default config (`DEFAULT_SAMPLING_CONFIG`)

| Key | Default | Role |
| --- | --- | --- |
| `H0` | `50` | Sigmoid midpoint (held lemmas) |
| `tau` | `10` | Sigmoid width — no cliff at 50 |
| `betaFragile` | `2` | β₁ |
| `betaStruggled` | `3` | β₂ |
| `betaFirstGood` | `1` | β₃ |
| `lambdaNewToday` | `0.2` | λ |
| `alphaOverdue` | `0.08` | α — urgency per overdue day |
| `overdueCapDays` | `30` | D — a year away weighs like a month |
| `kappaOverdueFrequency` | `3` | κ — most frequent overdue lemma weighs 1 + κ times the rarest |
| `breakGapDays` | `7` | G — ramp for the frequency boost |

Ten product parameters. FSRS weights unchanged.

## Sampling algorithm

1. Compute `wᵢ` for all candidates (one row per `wordId` after sibling collapse).
2. Normalize `pᵢ = wᵢ / Σw`.
3. Repeat L times: pick index `j` with probability `p`, remove `j`, renormalize.
4. Attach `samplingReason` = dominant factor (largest contribution among
   `u,o,b,n,f` — exclude `worldMatch` from default G1 copy).

## Learner reactions by scenario

Qualitative — for copy and AC review ([UC-079](../../use-cases/UC-079-build-a-core-vocabulary-with-natural-repetition.md)).
Evidence: [25](../../study/STUDY-023-why-it-does-not-feel-productive.md) P2, ch 43–44.

### S1 · First session ever

| Aspect | Likely reaction | Design response |
| --- | --- | --- |
| Content | All new words | Expected — `φ(H) ≈ 1`, few reviews to boost |
| Feel | "Lots of new things" | OK for session 1; copy sets expectation |
| Risk | Overwhelm if L=15 hard | Grades + UC-071 handle struggle inside run |

### S2 · Second session, same day, session 1 went well

| Aspect | Without sampling | With sampling |
| --- | --- | --- |
| Feel | "Only new words — I forgot session 1" | "Some words came back" |
| Reaction | Mistrust, [25](../../study/STUDY-023-why-it-does-not-feel-productive.md) illusion of no learning | Relief — struggle boost + low `R` on fragile |
| `% new` | Often 60–80% | Target **30–50%** (stochastic) |

### S3 · Second session, same day, session 1 was hard

| Aspect | Reaction | Design |
| --- | --- | --- |
| Content | Many `again`/`hard` from S1 | FSRS due + high `β₂` — old cards likely |
| Feel | "Good, it's making me repeat" | Aligns with effort = learning (if not excessive) |
| Risk | Frustration if >70% repeat | `φ(H)` caps boost; session still mixes some new |

### S4 · Third+ session same day

| Aspect | Reaction | Design |
| --- | --- | --- |
| `N_newToday` high | "Too many new words today" | `nᵢ` drops — new still possible, less likely |
| Feel | Less conveyor-belt | Dose ledger narrative ([25](../../study/STUDY-023-why-it-does-not-feel-productive.md) F184) later |

### S5 · Approaching 50 held — no cliff

| Aspect | Without soft `φ` | With sigmoid |
| --- | --- | --- |
| At held 49 vs 51 | "App changed overnight" | Imperceptible taper |
| Reaction | Anger at empty Formen + new flood | Gradual return to FSRS-only feel |

### S6 · After ~50 held, one session per day

| Aspect | Expected mix | Reaction |
| --- | --- | --- |
| Cards | ~65% review / ~35% new (simulation) | "Balanced" |
| G1 | Shows `R` and reason | Trust in schedule ([04](../../study/STUDY-004-flashcards-srs.md)) |

### S7 · After ~50 held, two sessions, S1 all `good`

| Aspect | Risk | Mitigation |
| --- | --- | --- |
| S2 mostly new | Overload, [44](../../study/archive/ARCH-044-foundation-phase-expert-review.md) worst case ~80% new | `nᵢ` + `uᵢ` on fragile still in pool |
| Reaction | "Punished for doing well" | Copy: *"You cleared the urgent queue — today leans new"* |

### S8 · Empty or short queue

| Cause | Honest reaction | Copy |
| --- | --- | --- |
| Truly nothing schedulable | Rare with sampling | Same as today |
| Low weights everywhere | "Light session" | OK — show 8 cards not 15 |

## Open

- ⚠ **Session-length vs budget minutes** when T-MV5 lands — weights unchanged,
  L varies.
- ⚠ **Seeded RNG in production** — only for tests; prod uses `crypto`.
