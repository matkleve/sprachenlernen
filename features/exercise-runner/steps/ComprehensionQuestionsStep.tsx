"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

import { OptionButton } from "@/components/ui/OptionButton";
import { cn } from "@/lib/utils";

type QuestionOption = { id: string; label: string };
type Question = {
  id: string;
  prompt: string;
  options: QuestionOption[];
  correctOptionId?: string;
};

type ComprehensionQuestionsStepProps = {
  config: Record<string, unknown>;
};

type Translate = (key: string) => string;

/** Literal text wins; otherwise the key is looked up in `exerciseRunner`. */
function resolveText(literal: unknown, key: unknown, t: Translate): string | null {
  if (typeof literal === "string") return literal;
  if (typeof key === "string") return t(key);
  return null;
}

function parseQuestions(config: Record<string, unknown>, t: Translate): Question[] {
  if (!Array.isArray(config.questions)) return [];
  return config.questions.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const question = entry as Record<string, unknown>;
    const prompt = resolveText(question.prompt, question.promptKey, t);
    if (typeof question.id !== "string" || prompt === null) return [];
    if (!Array.isArray(question.options)) return [];
    const options = question.options.flatMap((option) => {
      if (!option || typeof option !== "object") return [];
      const row = option as Record<string, unknown>;
      const label = resolveText(row.label, row.labelKey, t);
      if (typeof row.id !== "string" || label === null) return [];
      return [{ id: row.id, label }];
    });
    if (options.length === 0) return [];
    return [
      {
        id: question.id,
        prompt,
        options,
        correctOptionId:
          typeof question.correctOptionId === "string" ? question.correctOptionId : undefined,
      },
    ];
  });
}

export function ComprehensionQuestionsStep({ config }: ComprehensionQuestionsStepProps) {
  const t = useTranslations("exerciseRunner");
  const questions = parseQuestions(config, t as unknown as Translate);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});

  if (questions.length === 0) {
    return <p className="text-sm text-muted">{t("comprehensionEmpty")}</p>;
  }

  return (
    <div className="space-y-6">
      {questions.map((question) => {
        const selected = answers[question.id];
        const showFeedback = revealed[question.id] && selected;
        const isCorrect =
          question.correctOptionId !== undefined && selected === question.correctOptionId;

        return (
          <fieldset key={question.id} className="space-y-3">
            <legend className="text-base font-medium text-ink">{question.prompt}</legend>
            <div className="flex flex-col gap-2" role="radiogroup">
              {question.options.map((option) => (
                <OptionButton
                  key={option.id}
                  layout="row"
                  selectionMode="radio"
                  selected={selected === option.id}
                  onClick={() => {
                    setAnswers((current) => ({ ...current, [question.id]: option.id }));
                    setRevealed((current) => ({ ...current, [question.id]: true }));
                  }}
                >
                  {option.label}
                </OptionButton>
              ))}
            </div>
            {showFeedback ? (
              <p className={cn("text-sm", isCorrect ? "text-ink" : "text-muted")}>
                {question.correctOptionId
                  ? isCorrect
                    ? t("comprehensionCorrect")
                    : t("comprehensionIncorrect")
                  : null}
              </p>
            ) : null}
          </fieldset>
        );
      })}
    </div>
  );
}
