# features/labs/

Experiments, explorers and QA harnesses. **Not product.** Nothing a learner
reaches through the app's navigation lives here.

| Folder | Route | What it is |
| --- | --- | --- |
| `brand-explorer` | `/dev/brand` | Logo and PWA icon directions |
| `design-explorer` | `/dev/design` | Theme preset comparison |
| `material-explorer` | `/dev/materials` | Nine-stage material stack recipes |
| `progression-explorer` | `/dev/progression` | Nine interface stages on one slider |
| `wood-grain-lab` | `/dev/wood-grain` | Procedural wood grain tuning |
| `wood-texture-lab` | `/dev/wood-textures` | Wood species swatches |
| `sentence-realizer-dev` | `/profile/dev/sentence-realizer` | Lemma-table sentence matrix |
| `safari-bisect` | `/safari-bisect`, `/words-bisect`, `/progress-bisect` | iOS/PWA layout bisect (QA-031) |
| `styles/` | — | Lab-only CSS, loaded by `app/(marketing)/dev/layout.tsx` |

Logic for these lives in [`lib/labs/`](../../lib/labs/). The list of dev pages
shown on Profile is `lib/platform/dev-pages.ts`.

## The zone rules

1. **Labs may import product code. Product code never imports labs.**
   (`features/*`, `components/`, `lib/*` outside `labs/` must not reference
   `features/labs/` or `lib/labs/`.) The only callers are the lab routes in
   `app/`.
2. **Lab CSS is never imported by `app/globals.css`.** It was, and one missing
   selector in a wood experiment made every route in the app return 500 from
   2026-08-22 until 2026-12-11.
3. **`check:tokens` does not run here.** Raw colours are the thing being
   explored. Typecheck, lint and tests still apply.
4. **No spec required** to change a lab; a lab is not a contract.
5. **Promotion is a move, not a copy.** When an experiment becomes product, it
   leaves this folder, gets a spec, and passes every gate. Until then, studies
   and labs are hints (`AGENTS.md` → "Progression materials").

Source images and synthesis outputs for these experiments are in `design/`.
