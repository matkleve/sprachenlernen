# ADR-0015 — `lib/` is grouped by domain, and experiments live in a labs zone

- **Status:** Accepted
- **Date:** 2026-12-11
- **Context:** [`ARCHITECTURE.md`](../ARCHITECTURE.md),
  [`lib/README.md`](../../lib/README.md),
  [`features/labs/README.md`](../../features/labs/README.md)

## Context

Two things made the repository hard to work in, for people and for agents.

**`lib/` was flat.** 246 files sat at its root. The README mapped filename
prefixes to domains and said "a future pass may move root files". An agent
asked to change session building had to list 246 names to find four.

**Experiments shared a namespace with the product.** Eight dev explorers and
the wood-texture work lived beside product features, and their stylesheets were
imported by `app/globals.css`. On 2026-08-22 a commit to a wood experiment
dropped one selector from `wood-textures.css`. Every route in the app returned
500 from then until 2026-12-11. The token gate also reported 245 violations,
nearly all in experiment code, which hid whether product code had any.

## Decision

1. **`lib/` has domain folders and a closed root.** `review`, `lexicon`,
   `forms`, `methods`, `exercise`, `content`, `progress`, `learner`, `db`,
   `auth`, `i18n`, `platform`, `brand`, and the existing `sentence-check`,
   `sentence-realizer`, `simulation`. Only `utils.ts`, `routes.ts` and
   `errors.ts` stay at the root.
2. **Experiments live in `features/labs/` and `lib/labs/`.** Labs may import
   product code; product code never imports labs. Lab CSS loads from the lab
   route layout, not from `globals.css`.
3. **Labs are exempt from `check:tokens`** as a zone, and need no spec.
   Everything else still applies to them.
4. **`check:boundaries` enforces all of it** — labs isolation, `lib/` importing
   downward only, the closed `lib/` root — in `verify` and in the `changed`
   scope.

## Alternatives rejected

- **Delete the experiments.** They are the owner's design exploration and the
  progression theme is undecided (issue #230). Isolation costs nothing and
  keeps the option.
- **A separate package or repository for labs.** Labs render product
  components to judge skins on them; a package boundary would force a build
  step for work that is meant to be thrown away.
- **Keep `lib/` flat and improve the README.** That was the state for four
  months; the map did not stop the root from growing.
- **Barrel files per domain** (`@/lib/review`). Hides which module a caller
  depends on and invites circular imports; full paths stay.

## Consequences

- Every import path under `@/lib/` changed once. Open pull requests from before
  2026-12-11 conflict and need re-applying, not rebasing (issue #212).
- A module in the wrong domain is cheap to move; a module at the root fails the
  gate.
- Promotion out of labs is a move plus a spec plus passing the token gate.
