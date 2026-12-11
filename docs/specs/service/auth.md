# Accounts and authentication (Supabase)

<!-- id: SPEC-service-auth -->
<!-- use-case: UC-011 -->
<!-- status: active -->

T-B8. The `lib/db/` boundary for signup, sign-in, sign-out and the current
Account, backed by Supabase Auth (ADR-0007); the row-level security policy
that makes an Account the enforced owner of every `review_log` row (ADR-0006);
and the test that proves the negative BACKEND.md §8 requires — a signed-in
user cannot read another Account's rows. **Sensitive** (`AGENTS.md`).

## Scope

- **In:** `lib/db/client.ts` (the Supabase client factory for Server and
  Client Components), `lib/db/auth.ts` (`signUp`, `signIn`, `signOut`,
  `resendConfirmation`, `getAccount`), `middleware.ts` (session refresh), the
  `public.review_log` table's ownership columns and RLS policies, and thin
  `/signup` and `/login` pages built only from `Field`, `Input`, `SubmitButton`
  and `TextLink` (reuse — no new component). `lib/db/client.ts` and
  `middleware.ts` are the only two files besides this spec's tests allowed to
  import `@supabase/*` directly — `middleware.ts` is a necessary second seam
  because it runs before any Server Component and needs the request/response
  cookie API, not `next/headers`'s `cookies()` that `lib/db/client.ts` uses.
- **Out:** the review row's payload — see
  [`review-log.md`](review-log.md) (T-B2); the account gate on signed-in routes and the
  visible sign-out control, both of which this spec listed as out for want of a
  signed-in surface and which
  [`../feature/app-shell.md`](../feature/app-shell.md) took over on 2026-08-09;
  password reset and changing a **confirmed** Account's email. **OAuth (Google,
  Apple) is in** — providers that return a verified session without a separate
  email-confirmation step. **Correcting a typo before the first confirmation is
  in** (Behaviors 10–11) — no Account is usable yet, so there is nothing to
  reconcile, only a pending signup to resend or replace.

## Behavior

| # | User action | System response |
| --- | --- | --- |
| 1 | Submits the signup form with an email and a password | An Account is created. If Supabase's project settings return a session immediately, the visitor is signed in and sent to **`/languages/choose`** — a new Account has no learning language, and UC-011 makes choosing it one of the only two things asked before the first exercise. This is the short path, not the guarantee: every destination redirects an account with no language, because signup is only one of four ways in. If email confirmation is required, they see "check your email" — naming the address they just submitted, with a way to resend to it or correct it (Behaviors 10–11) — and no session is created yet. The confirmation mail links to `/auth/callback` on this deployment's origin (`NEXT_PUBLIC_SITE_URL`, or `VERCEL_URL` on previews, or `http://localhost:3000` locally) — not Supabase's project Site URL alone |
| 2 | Submits the sign-in form with valid credentials | An auth session is created (cookie, via `middleware.ts`) and the visitor is sent to `/methods` |
| 3 | Submits either form with invalid input | The page re-renders with copy for the **error code** next to the password field, resolved from `messages/*.json` (`auth.errors.*`) — never with text taken from the URL, which is how `/login?error=<any sentence>` put an attacker's words on the real sign-in form. Codes are the four in `lib/auth/auth-error-code.ts`; anything else renders no error at all. No account or session is created |
| 4 | Opens `/login` or `/signup` while already signed in | Redirected to `/methods`; the form is never shown |
| 5 | (Any signed-in request) | `middleware.ts` revalidates and refreshes the session cookie before any Server Component runs. Server code then reads the session with `getSession()` (local cookie, no second Auth round trip) via `getAccount()`. That is sound **only** for callers whose next step is a query through the request-scoped client, because PostgREST verifies the JWT before RLS runs — a forged cookie returns nothing. `getSession()` itself verifies no signature |
| 6 | Taps the Google or Apple OAuth control on `/login` or `/signup` | Redirected to the provider; on success, a session is created and they land on `/methods` without a separate email-confirmation step. An account with no learning language is sent to the picker by the destination itself, so OAuth needs no special case |

### OAuth controls

**Reuse: `SubmitButton`.** Each provider is its own `<form>` posting to
`signInWithOAuthAction`.

The two providers sit **side by side**, centred under the divider — not stacked.
Each control is a **round, icon-only** `secondary` button (`size-11`, 44×44px
target): the provider logo inside, no visible label. The accessible name comes
from `aria-label` ("Continue with Google" / "Continue with Apple"). Stacked
full-width text buttons duplicated the email submit and read as a second form
rather than alternate entry points.
| 7 | Signs up with email and password | Email confirmation remains required before a session exists (project setting) |
| 8 | Follows a confirmation link carrying `?next=` | The visitor lands on that path **only if it is a path on this deployment**; anything else lands on `/methods`. Validated by `safeInternalPath` (`lib/platform/safe-redirect.ts`), which parses rather than prefix-matches — `//evil.com` and `/\evil.com` both start with `/` and both resolve to a foreign origin |
| 9 | Confirms account deletion | The account id comes from `getVerifiedAccount()` — a `getUser()` round trip to Supabase Auth — never from `getAccount()`. Deletion runs on the service-role client, which bypasses RLS, so the cookie cannot be the authority for **which** account is deleted |
| 10 | Asks for another confirmation email from the "check your email" screen | `resendConfirmation` calls Supabase's `auth.resend({ type: "signup" })` for that address. No new Account and no session is created either way. A Supabase error (most commonly its own rate limit) renders through the same mapped-error-code surface as Behavior 3, back on the plain signup form — never a raw message |
| 11 | Says the address was wrong, from the "check your email" screen | Returned to the signup form with that address prefilled in the email field, cursor free to correct it — password is not carried over, so it must be re-entered. Submitting runs Behavior 1 again for the corrected address. Nothing is deleted or reconciled: the mistyped attempt is simply abandoned unconfirmed, same as if it were never resent |

## States

Not a client state machine (`docs/STATE.md` §1 — nothing here is tracked in
`useState`; sign-in state is derived server-side from the request's cookies on
every request). Named here as the two conditions a page can observe via
`getAccount()`:

| State | Trigger | Effect | Terminal? |
| --- | --- | --- | --- |
| signed-out | no valid session cookie | `getAccount()` returns `null` | no |
| signed-in | a valid session cookie | `getAccount()` returns the `Account` | no |

A third reading exists and is not a state: `getVerifiedAccount()` answers the
same question against the Auth server rather than the cookie. It is the reading
required of any caller that acts on `account.id` **outside** the RLS path.

Neither is terminal: `signOut()` and session expiry both move signed-in back
to signed-out; a successful sign-in moves the other way.

## Data

- **`public.review_log`** (migration:
  `supabase/migrations/20260809073100_review_log_ownership.sql`) — `id uuid`
  (the review's own UUID, ADR-0005), `user_id uuid not null` (the owning
  Account, ADR-0006), `installation_id uuid not null` (ADR-0005),
  `created_at`. Payload columns (`task_id`, `grade`, `reviewed_at`,
  `latency_ms`) are defined in [`review-log.md`](review-log.md).
- **RLS**, `to authenticated` only (never `anon` — an Account is mandatory,
  ADR-0006): `select`/`insert` where `(select auth.uid()) = user_id`. No
  `update`/`delete` policy for any role — RLS denies both unconditionally,
  which is what makes the log append-only at the database layer rather than
  by convention (ADR-0005).
- **`Account`** (`lib/db/auth.ts`) — `{ id: string; email: string }`, read
  from Supabase Auth's `auth.users`. No table of our own duplicates it.

## Acceptance criteria

- [ ] Given valid, unused credentials, when a visitor submits `/signup`, then
      an Account exists and they are either signed in or told to confirm by
      email — never left on a bare error.
- [ ] Given the "check your email" screen, when it renders, then the address
      just submitted is shown, used only as a field default and as the resend
      action's input — never as freeform text, per Behavior 3's discipline.
- [ ] Given the "check your email" screen, when the visitor asks to resend,
      then Supabase resends to that exact address, no new Account or session
      is created, and a Supabase failure renders the mapped error copy.
- [ ] Given the "check your email" screen, when the visitor says the address
      was wrong, then they land on the signup form with it prefilled and the
      password field empty — never resubmitted silently on their behalf.
- [ ] Given a Supabase error on signup or sign-in, when the form is submitted,
      then the page shows the copy for that error's code and creates no Account
      and no session.
- [ ] Given `/login?error=` carrying arbitrary text rather than a known code,
      when the page renders, then **no error is shown at all** — not the text,
      and not a reference id for it.
- [ ] Given valid credentials for an existing Account, when a visitor submits
      `/login`, then they are signed in and redirected to `/methods` — the app's
      default route, per ADR-0010, never the public landing page.
- [ ] Given a signed-in Account, when it inserts a `review_log` row with its
      own `user_id`, then the insert succeeds and a `select` returns that row.
- [ ] **The negative case, BACKEND.md §8:** given two signed-in Accounts A and
      B, each with at least one `review_log` row, when B selects from
      `review_log`, then B's result contains **zero** of A's rows and no
      error — RLS filters, it does not fail the query.
- [ ] Given a signed-in Account B, when B inserts a row with A's `user_id`,
      then the insert is refused.
- [ ] Given any signed-in Account, when it attempts to `update` or `delete`
      any `review_log` row — including its own — then zero rows are affected.
- [ ] Given no session at all, when a request selects from `review_log`, then
      it is refused outright (no `anon` grant), distinct from "signed in, saw
      nothing".
- [ ] Given a signed-in Account, when it opens `/login` or `/signup`, then it
      is redirected to `/methods` and never shown the form.
- [ ] Given `/login` or `/signup`, when the OAuth row renders, then Google and
      Apple appear as two round icon buttons in one horizontal row, each with an
      `aria-label` and no visible provider name.
- [ ] Given a confirmation link whose `next` is `//evil.com`, `/\evil.com` or
      any absolute URL, when the callback completes, then the visitor is sent to
      `/methods` on this origin — the redirect never leaves the deployment.
- [ ] Given a confirmation link whose `next` is `/content/<uuid>?x=1`, when the
      callback completes, then the visitor lands on exactly that path.
- [ ] **The negative case for deletion:** given a session cookie the Auth server
      refuses, when `deleteAccount` runs, then no account is deleted and the
      caller is told to sign in — the service-role client is never reached.
- [ ] Given a cookie whose session names account A while the Auth server
      confirms account B, when `deleteAccount` runs, then **B** is deleted and A
      is untouched.

## Open questions

~~**⚠ SPEC GAP: mandatory email confirmation for password signup contradicts
UC-011's speed goal for that path only.**~~ **Answered 2026-08-22:**
confirmation stays mandatory — OAuth is already the fast path for anyone who
wants zero-confirmation entry. The real cost was that a mistyped or
never-arriving address was a **dead end**: `SignUpForm` rendered one static
paragraph with no way to correct it or ask again. Behaviors 10–11 fix that
failure mode; the confirmation requirement itself is unchanged. Not fixed
here: Supabase's own send-rate limit, which surfaces through the existing
mapped-error-code path rather than a bespoke retry-after countdown.

## Check

`npm test -- safe-redirect auth-error-code` covers the callback's destination
validation and the displayable error codes.

`npm test -- access-control` — `lib/db/access-control.test.ts` is the
BACKEND.md §8 policy test and runs against the real Supabase project; it
`describe.skipIf`s, visibly, when the three Supabase secrets are absent.
`npm test -- auth` also runs `lib/db/auth.test.ts` (adapter outcome mapping,
including `resendConfirmation`), `features/auth/actions.test.ts` (server-action
redirects) and `features/auth/oauth-buttons.test.tsx` (OAuth control layout).
`npm test -- SignUpForm` covers the "check your email" screen.
