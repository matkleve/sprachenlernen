# Page layout — how signed-in pages are built

<!-- id: SPEC-feature-page-layout -->
<!-- use-case: UC-063 -->
<!-- status: active -->

The contract for stacking **shell chrome**, **scrims**, and **page content** on
every signed-in route. Answers: who owns padding, when the page scrolls, and
when content must fit one screen. **Parent:** [`app-shell.md`](app-shell.md),
[`mobile-nav-v2.md`](mobile-nav-v2.md). **Reasoning:**
[`../../reviews/design/DR-028-mobile-desktop-layout.md`](../../reviews/design/DR-028-mobile-desktop-layout.md).
Layer stack and agent handoff:
[`page-layout.layers.md`](page-layout.layers.md).

## Scope

- **In:** three **layout modes**; responsibility split between shell, route, and
  feature; mobile vs desktop; token names; scrim and tap-shield rules; Safari /
  PWA viewport behaviour.
- **Out:** marketing routes (no shell); desktop header composition (see
  `app-shell.md`); review-session FSM; method-menu filter behaviour.

## Industry patterns (why we chose this)

Mobile web shells usually pick one of two architectures:

| Pattern | How it works | Trade-off |
| --- | --- | --- |
| **Flex shell** | `h-dvh overflow-hidden` on the root; header and bottom nav are flex children; only `<main>` scrolls | Stable on iOS standalone PWAs; nav is not visually "floating" |
| **Fixed overlay chrome** | Header and bottom nav are `position: fixed`; `<main>` gets padding reserves; optional `visualViewport` JS for dynamic browser chrome | Matches native tab bars; needs tap shields and measured insets |

**We use fixed overlay chrome** on `< md` because the product spec calls for
floating pills, blur scrims, and a centred title that scales on scroll — a flex
child nav cannot sit above scrolling content with the same visual. **`env(safe-area-inset-*)`**
handles the home indicator and notch; it does **not** hide Safari's in-browser
bottom toolbar — that needs the **`visualViewport` API**
(`useVisualViewportBottomInset`) or the toolbar is simply present.

**Rejected for this app:**

- Per-route bottom inset or padding — same shell on all signed-in routes; see
  § Safari bottom toolbar.
- A fixed `rem` bottom lift — wrong when the toolbar is absent.
- Scroll hacks to hide Safari's in-browser toolbar — no reliable API; Apple
  documents **aA → Hide Toolbar** as the user workaround
  ([Ionic #19081](https://github.com/ionic-team/ionic-framework/issues/19081#issuecomment-948987368)).
- `interactive-widget: resizes-content` — not on iOS Safari (WebKit bug 259770);
  removed from viewport export.
- Flex-only shell without overlays — conflicts with floating pill + scrim design.
- `position: fixed` on `body` — iOS clips nested scrollers; our scroll stays on
  `document` / `<main>`.

## Layout modes

Each `(app)` route declares exactly one mode. The registry lives in
[`lib/platform/shell-page-layout.ts`](../../../lib/platform/shell-page-layout.ts) (plan:
[`../../plans/page-layout.md`](../../plans/page-layout.md)).

| Mode | Routes (v1) | Scroll | Mobile chrome |
| --- | --- | --- | --- |
| `scrollable-destination` | `/methods`, `/words`, `/progress` | Page scrolls inside `<main>` | Language chip + pill; header scrim on scroll |
| `scrollable-drill-in` | `/methods/[id]`, `/practice` (not built / unknown method) | Page scrolls | Back chip + pill; no language chip |
| `one-screen-runner` | `/words/review` while `?method=srs-session` | **No page scroll** on `< md` | Back chip + pill; session uses `--height-review-session` |
| `one-screen-exercise` | `/practice` with built recipe | **No page scroll** (mobile + desktop) | Back chip + pill; `--height-practice-session` on `md+`; see [`exercise-runner.layout.md`](exercise-runner.layout.md) |

Marketing routes and error-only states on `/words/review` (unknown method, not
built) use **`scrollable-drill-in`** rhythm — they scroll like a drill-in page.

## Responsibility split

```
┌─────────────────────────────────────────────┐
│  Shell (AppShell + FloatingShellChrome)     │
│  · min-h-svh root                           │
│  · <main> pt/pb shell float tokens (mobile) │
│  · fixed header title + corner chips        │
│  · fixed bottom pill + FooterScrim          │
│  · useVisualViewportBottomInset (mobile)    │
└─────────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────┐
│  Route (app/(app)/…/page.tsx)               │
│  · thin — fetch, validate, pick feature     │
│  · applies mode wrapper classes only        │
└─────────────────────────────────────────────┘
                    │
┌───────────────────▼─────────────────────────┐
│  Feature component (`ShellPageContent`)       │
│  · scrollable: max-width + md:pt-page-top     │
│    pb-page-bottom (horizontal px-6)           │
│  · runner: h-review-session + overflow      │
│    hidden on < md                           │
└─────────────────────────────────────────────┘
```

**Reuse:** `ShellPageContent` in `features/app-shell/` implements the feature
wrapper layer below.

**Shell owns** top/bottom **reserve** so floats never cover content.
**Features own** horizontal padding and **page rhythm** (`md:pt-page-top` below
the flat header on desktop; on mobile the shell float reserve is the top rhythm,
`pb-page-bottom` at the bottom). Features must **not** add their own bottom
padding for the destination pill or Safari toolbar.

## Tokens (`app/globals.css`)

| Token | Owner | Purpose |
| --- | --- | --- |
| `--spacing-page-top`, `--spacing-page-bottom` | Feature wrappers | Vertical rhythm inside the scroll area (`page-top` on `≥ md` only for signed-in scrollable pages; mobile uses shell float reserve) |
| `--spacing-shell-float-top`, `--shell-float-top-active` | Shell | Top reserve under floating title/chips |
| `--spacing-shell-float-bottom` | Shell | Bottom reserve above pill + browser chrome |
| `--shell-visual-viewport-bottom-inset` | `useVisualViewportBottomInset` | Dynamic Safari toolbar height |
| `--height-review-session` | Runner routes | `100svh − top − bottom` on mobile |

When the mobile title wraps to two lines, `ShellPageTitle` sets
`--shell-float-top-active` to `--spacing-shell-float-top-expanded`.

## Destination scroll and Safari toolbar (mobile)

`/methods`, `/words`, `/progress` use **document vertical scroll** only — feature
bodies must not nest `overflow-x-auto` or `overflow-y-auto` (popover overlays
excepted); see [`../../qa/QA-029-ios-inset-by-route.md`](../../qa/QA-029-ios-inset-by-route.md).
Wide tables: `Table layout="fit"`; Words horizon: four week columns (collapsed
default; see [`review-horizon.md`](review-horizon.md)). iOS
in-browser toolbar is browser-controlled — shell measures via
`useVisualViewportBottomInset`; **no per-route inset fixes**
([`page-layout.layers.md`](page-layout.layers.md) § Safari toolbar policy).

## Scrims and tap shield

| Surface | Component | Behaviour |
| --- | --- | --- |
| Header | `DesktopShellHeader` / title stack | Blur + tint; fades in on scroll |
| Footer | `FooterScrim` | Blur + tint behind pill; **pointer-events** on dead zones block taps to content underneath |

## Behavior

| # | User action | System response |
| --- | --- | --- |
| 1 | Scrolls a scrollable destination on mobile | Content moves; floats stay fixed; header scrim intensifies |
| 2 | Opens `/words/review?method=srs-session` on mobile | Session body height is `--height-review-session`; no vertical page scroll |
| 3 | Opens `/words/review` without a session | Scrollable drill-in layout; unknown-method copy scrolls normally |
| 4 | Resizes visual viewport (Safari toolbar, keyboard) | Bottom pill repositions via `--shell-visual-viewport-bottom-inset` |
| 5 | Viewport ≥ `md` | Flat sticky top header (desktop **and iPad**); no floating pill; runner may scroll on desktop/tablet |

## Breakpoints (owner 2026-08-15)

| Viewport | Chrome | Nav style |
| --- | --- | --- |
| `< md` (phone) | Floating overlay | Bottom icon pill + corner chips |
| `≥ md` (desktop, iPad) | Flat sticky header | Labelled top links; no bottom pill |

iPad is a **first-class** target at the `≥ md` tier — same shell as desktop, with
iPad Safari in manual QA. Floating chrome does not extend to tablet width.

## Acceptance criteria

- [ ] Given a scrollable destination on mobile, when content is taller than the
      viewport, then `<main>` scrolls and floats remain visible without covering
      the first or last line of content.
- [ ] Given `/words/review?method=srs-session` on viewport &lt; `md`, when a card
      is shown, then the page does not scroll vertically (one-screen runner).
- [ ] Given viewport &lt; `md`, when the learner taps the bottom pill's scrim
      dead zone, then underlying page content does not receive the tap.
- [ ] Given any signed-in feature page using scrollable mode, then content uses
      `pb-page-bottom` and `md:pt-page-top`, does **not** add mobile `pt-page-top`
      (shell float reserve is enough), and does **not** add extra bottom padding
      for shell chrome.
- [ ] Given iOS Safari with its bottom toolbar visible, when the shell renders,
      then the destination pill sits above the toolbar (measured inset) and the
      footer scrim still bleeds to the viewport bottom behind the toolbar.
- [ ] Given iOS Safari with its bottom toolbar **hidden**, when the shell renders
      on any signed-in route, then `--shell-visual-viewport-bottom-inset` is `0`
      and the pill uses only safe-area + gap — not a defect on `/methods`.
- [ ] Given a scrollable destination on viewport &lt; `md`, then no feature body
      uses `overflow-x-auto` or `overflow-y-auto` (popover/modal excepted).

## Check

`npm test -- shell-page` — layout mode registry and `ShellPageContent` wrapper classes.
