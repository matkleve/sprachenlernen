# lib/

Framework-free helpers, grouped **by domain**. Given the same input, a module
here returns the same output. No React components; database access only in
`db/`.

Only three files live at the root, because everything imports them:
`utils.ts` (`cn()`), `routes.ts` (every path in the app), `errors.ts` (the
error catalogue). **Do not add a fourth** — pick a domain folder.

## Domains

| Folder | Owns | Start with |
| --- | --- | --- |
| `review/` | FSRS scheduler, session building and sampling, requeue, review horizon | `scheduler.ts`, `session-builder.ts` |
| `lexicon/` | Language profiles, lemma tables, frequency blocks, starter deck, glosses, card description text | `lexicon.ts`, `lemma-table.ts`, `starter-deck.ts` |
| `forms/` | Form-recall pools, paradigm cells, form mastery groups | `form-recall-pool.ts`, `paradigm-cells.ts` |
| `methods/` | Method catalogue, menu filter, session contract and budget, material setup, daily three | `method-catalogue.ts`, `method-session.ts` |
| `exercise/` | Exercise runner: `recipe/` (per-method step recipes), `runner/` (state machine), `step-components/` (registry) | `exercise-recipe.ts`, `runner/runner-state.ts` |
| `content/` | Sources, ingestion (Wikinews, partner feeds), adaptation pipeline, coverage, material units, readable text | `content-sources.ts`, `coverage.ts`, `material-unit.ts` |
| `progress/` | Level model, skill tiers, vocabulary snapshot and orbit, weekly reflection | `level-model.ts`, `skill-tier.ts` |
| `learner/` | Lernwelt (learner world) profile | `learner-world.ts` |
| `db/` | Supabase client, auth, queries, row types, RLS tests | `client.ts`, `auth.ts`, `review-log.ts` |
| `auth/` | Auth helpers that do not touch the client (error codes, cookie names) | — |
| `i18n/` | Locale helpers and message loading | — |
| `platform/` | App plumbing: version, shell layout registry, site metadata, security headers, error telemetry, dev-page registry | `shell-page-layout.ts`, `app-version.ts` |
| `brand/` | Brand mark geometry | — |
| `sentence-check/` | Sentence validation rules | `check.ts` |
| `sentence-realizer/` | Lemma-table sentence generation | — |
| `simulation/` | Synthetic learners — [`docs/SIMULATION.md`](../docs/SIMULATION.md) | — |
| `labs/` | **Experiments only** — procedural wood, material recipes, progression stages. Exempt from `check:tokens`. See [`features/labs/README.md`](../features/labs/README.md) | — |

Tests sit next to the module they test (`x.ts` + `x.test.ts`).

## Rules

- `lib/` never imports from `features/`, `components/` or `app/` —
  [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
- **Nothing outside `lib/labs/` and `features/labs/` imports from `lib/labs/`.**
- Import with the alias and the full path: `@/lib/review/scheduler`. No barrel
  files at domain level — a barrel hides which module a caller really depends on.
- A module that needs the filesystem reads from `process.cwd()` (repo root), not
  from a path relative to itself, so moving it does not break it.
- Unsure which domain? Use the one whose spec the module implements (the
  `Contract:` line in its header comment), and say so in the PR.
