# Sprachenlernen

A language-learning app built on evidence rather than on engagement metrics.
Next.js 15 · React 19 · TypeScript · Tailwind v4.

Built from [Grundriss](https://github.com/matkleve/grundriss), so the
specification is the source of truth and the code implements it.

```bash
npm install
npm run dev       # http://localhost:3000
npm run verify:scope -- <scope>   # default gate — docs/VERIFY-SCOPES.md
npm run verify                    # full gate (~10min) — cross-cutting only
```

---

## The idea in one paragraph

Duolingo solved the behaviour problem — people come back every day — and left
the learning problem open, because what it optimises is *return*, not
competence. This project keeps the behaviour lessons (near-zero entry cost,
short sessions with a visible end, decisions made for you) and attaches the
reward to **measured competence** instead of activity.

Three things follow, and they are the whole product:

1. **A level you can believe.** Per skill, in CEFR sub-levels (`A1.1` … `C2.4`),
   computed from actual review data — vocabulary size, recall stability,
   automatisation — not from course position. It can go down, it shows its
   uncertainty, and every number opens to reveal how it was derived.
2. **A scheduler you can see into.** FSRS, with the memory model on screen: why
   this card now, what each answer does to the next interval, what the next 30
   days look like and what causes the peaks.
3. **Input chosen by coverage, not by label.** Texts and audio are selected so
   that *this* learner knows 95–98 % of the words, computed from their own
   vocabulary. Reading and listening feed the cards; the cards decide what to
   read next.

Plus the parts that do not happen on a phone: dictation, handwriting, form
drills — generated from your own weak spots, and fed back in when you are done.

**The full reasoning, the evidence and the rejected alternatives are in
[`docs/study/`](docs/study/)**. Start with the ten core theses in
[`docs/study/README.md`](docs/study/README.md).

---

## Status

**Stage 1 core shipped in August 2026; the project then paused until
2026-12-11.** A signed-in learner can sign up, choose Spanish or Italian, pick
from 53 methods, run a 15-card SRS review or one of seven in-app exercises, read
level-adapted news, and export or delete their account.

**Not there yet:** the measured level (`/progress` shows pool-local counts
only), most hosted methods, offline practice. And the backend is currently
paused — see the roadmap.

**Where it stands, what comes next and why: [`docs/ROADMAP.md`](docs/ROADMAP.md).**
The queue is [GitHub Issues](https://github.com/matkleve/sprachenlernen/issues),
grouped into six phase milestones.

---

## Layout

```
app/                routes only — page, layout, loading, error. Thin.
app/globals.css     design tokens. The single source of truth for values.
features/<name>/    one folder per product feature — index in features/README.md
features/labs/      experiments and dev explorers — not product, own rules
components/ui/      primitives used by ≥2 features.
lib/<domain>/       framework-free helpers by domain — map in lib/README.md
data/               content as data: lemma tables, frequency lists, methods
docs/               start at docs/README.md; docs/ROADMAP.md for status
docs/study/         the research this product is derived from
scripts/            verify gates and build tooling — scripts/README.md
.claude/            skills and the reviewer agent
```

---

## Working here

Read [`AGENTS.md`](AGENTS.md) first — it is the contract for every agent and
every human, and it is deliberately short. Everything else is linked from it and
loads when the task touches it.

Two rules from the study are strong enough that they are candidates for
[`docs/CONSTITUTION.md`](docs/CONSTITUTION.md) rather than guidance:

> **What gets displayed gets optimised.** So only what is useful to optimise may
> be displayed prominently.

> **No progress figure without a derivation the user can open.**

Everything in this repository is in English — study, specs, use cases, code and
identifiers — regardless of the language it is discussed in.
[`docs/GLOSSARY.md`](docs/GLOSSARY.md) fixes one term per concept so nothing gets
built twice under two names.
