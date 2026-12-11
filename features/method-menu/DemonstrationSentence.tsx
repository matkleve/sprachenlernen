"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { GradeButton } from "@/components/ui/GradeButton";
import { PressableCard } from "@/components/ui/PressableCard";
import type { DemonstrationSentencePick } from "@/lib/lexicon/demonstration-sentence";
import type { Grade } from "@/lib/review/scheduler";
import { cn } from "@/lib/utils";

const DEMONSTRATION_GRADES = ["hard", "good", "easy"] as const satisfies readonly Grade[];

export type DemonstrationSentenceProps = {
  pick: DemonstrationSentencePick;
};

/**
 * One checkable sentence on the method menu. Contract:
 * docs/specs/feature/demonstration-sentence.md
 */
export function DemonstrationSentence({ pick }: DemonstrationSentenceProps) {
  const t = useTranslations("methodMenu.demonstration");
  const [flipped, setFlipped] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const gradeLabels: Record<(typeof DEMONSTRATION_GRADES)[number], string> = {
    hard: t("gradeHard"),
    good: t("gradeGood"),
    easy: t("gradeEasy"),
  };

  const graded = feedback !== null;

  function flip() {
    if (graded || flipped) return;
    setFlipped(true);
  }

  function onGrade(selected: Grade) {
    if (graded || !flipped) return;
    const message =
      selected === "hard"
        ? t("feedbackHard")
        : selected === "good"
          ? t("feedbackGood")
          : t("feedbackEasy");
    setFeedback(message);
  }

  return (
    <section className="mt-6 max-w-md" aria-label={t("label")}>
      <p className="text-sm font-medium text-ink">{t("label")}</p>

      <PressableCard
        onClick={flip}
        interactive={!graded && !flipped}
        aria-expanded={flipped}
        aria-label={!graded && !flipped ? t("flipHint") : undefined}
        className="mt-3 p-6"
      >
        <p
          className={cn(
            "text-xl font-semibold text-ink transition-transform duration-300",
            flipped && "scale-95 opacity-80",
          )}
        >
          {pick.text}
        </p>

        {flipped ? (
          <p className="mt-4 border-t border-line pt-4 text-base text-muted">{pick.translation}</p>
        ) : null}

        {!graded && !flipped ? (
          <p className="pointer-events-none absolute right-4 bottom-3 flex items-center gap-1 text-xs text-muted">
            <span aria-hidden className="text-sm leading-none">
              ↻
            </span>
            {t("flipHint")}
          </p>
        ) : null}
      </PressableCard>

      {flipped && !graded ? (
        <div className="mt-4">
          <p className="text-sm text-muted">{t("gradePrompt")}</p>
          <div className="mt-3 grid w-full grid-cols-3 gap-2">
            {DEMONSTRATION_GRADES.map((grade) => (
              <GradeButton key={grade} grade={grade} onClick={() => onGrade(grade)}>
                {gradeLabels[grade]}
              </GradeButton>
            ))}
          </div>
        </div>
      ) : null}

      {feedback ? (
        <p className="mt-4 text-base leading-relaxed text-muted">{feedback}</p>
      ) : null}
    </section>
  );
}
