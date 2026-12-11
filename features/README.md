# Features

One folder per product surface. Each folder holds components, hooks,
`content.ts` (copy), and colocated tests.

Every folder here implements specs under `docs/specs/`. Experiments, explorers
and QA harnesses live apart in [`labs/`](labs/README.md) with their own rules —
product code never imports from there.

| Folder | Route(s) | Purpose |
| --- | --- | --- |
| `account-data` | `/profile` (section) | Export and delete learner data |
| `app-shell` | (all signed-in) | Header, nav, language switcher, layout |
| `auth` | `/login`, `/signup` | Sign-in and registration forms |
| `content` | `/content`, `/content/[id]` | Saved texts and episodes library |
| `exercise-runner` | `/practice` | Multi-step exercise runner (dictation, …) |
| `install` | `/install` | PWA install instructions |
| `language-picker` | `/languages/choose` | Choose learning language |
| `language-status` | `/languages` | Public language quality tiers |
| `learner-world` | `/languages/world-setup` | Lernwelt onboarding and profile edit |
| `marketing` | `/` | Landing page and public header |
| `method-menu` | `/methods`, `/methods/[id]` | Method catalogue and detail |
| `not-found` | (404) | Not-found surface |
| `privacy` | `/privacy` | Privacy policy and cookie consent |
| `profile` | `/profile` | Account, languages, dev links |
| `progress` | `/progress` | Progress report and weekly reflection |
| `review-session` | `/words/review` | SRS review session |
| `words` | `/words` | Vocabulary home and orbit |
| `labs/` | `/dev/*`, `*-bisect` | **Not product** — see [`labs/README.md`](labs/README.md) |

Routes are canonical in `lib/routes.ts`. Dev page metadata lives in
`lib/platform/dev-pages.ts`.

## Rules

- **No feature-to-feature imports** except the documented patterns in
  [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) § Cross-feature reuse.
- Shared UI used by ≥2 features → `components/ui/`.
- Framework-free logic → `lib/`.
