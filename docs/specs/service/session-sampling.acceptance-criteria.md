# Session sampling — acceptance criteria

<!-- id: SPEC-service-session-sampling-ac -->
<!-- parent: SPEC-service-session-sampling -->
<!-- status: draft -->

- [x] Given empty history, when `sampleSession` runs, then all L cards are new
      and weights favour lower `frequencyRank` stochastically (not strict sort).
- [x] Given two tasks with `R = 0.5` and `R = 0.95` and equal other factors,
      when sampling 1000 sessions, then the low-R task appears in more sessions
      than the high-R task (p < 0.01).
- [x] Given task A last graded `good` today and task B last graded `again` today,
      equal `R`, when sampling, then B appears more often than A.
- [x] Given `N_newToday = 8` and `lambdaNewToday = 0.2`, when sampling includes
      new cards, then the empirical inclusion rate for new vs `N_newToday = 0`
      is lower (Monte Carlo, p < 0.05).
- [x] Given `heldMeaningRecall = 80`, when sampling, then `φ(H) < 0.05` and
      distribution is within 10% of retrievability-only baseline (no foundation
      boost).
- [x] Given `heldMeaningRecall = 10` and two sessions same simulated day, when
      session 2 builds after session 1 graded all `good`, then overlap of lemmas
      between sessions is ≥ 20% in ≥ 70% of Monte Carlo trials (n ≥ 200).
- [x] Given form-recall with zero meaning reviews, when sampling `deck=form`,
      then weight is below 1% of max meaning-recall weight (effectively absent).
- [x] Given meaning held for `wordId`, when sampling `deck=form`, then that
      form-recall task has `fᵢ = 1`.
- [x] Given sampling picks a card, when `due` is unchanged before next grade,
      then no extra review row is written for the draw itself.
- [x] Given `samplingReason` on a queue entry, when G1 panel renders (UC-005
      future), then copy maps from reason without exposing raw weights.
- [x] AC-11 · Given two reviewed tasks with equal `R`, one 20 days past `due`
      and one not yet due, when sampling, then the overdue task appears more
      often (T-W12).
- [x] AC-12 · Given two tasks equally overdue with equal `R`, `frequencyRank`
      10 and 2000, when sampling, then the rank-10 task appears more often.
- [x] AC-13 · Given any reviewed task and its not-yet-due twin (same `R`, same
      card), then the overdue weight is never lower — any rank, any rank share.
- [x] AC-14 · Given tasks 30 and 300 days overdue with equal `R`, then their
      weights are equal — the boost is capped.
- [x] AC-15 · Given 200 tasks equally overdue, when `buildSession` draws 15,
      then the frequent half of the pile supplies more than 60 % of the cards.
- [x] AC-16 · Given a card whose largest factor is `o`, then its
      `samplingReason` is `overdue`.
- [x] AC-17 · Given a task whose `due` is not a number, then it gets no rank
      share, every weight stays finite, and draws still vary by seed.
- [x] AC-18 · Rank shares: none for a single overdue word, 0 for ties, 1 for
      both overdue siblings of the most frequent word, and under 0.001 for an
      incumbent when a rarer card turned overdue one second ago.
- [x] AC-19 · Given a priority lemma whose two siblings are both overdue, when
      `buildSession` runs, then that word appears exactly once.
