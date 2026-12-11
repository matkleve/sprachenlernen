/**
 * Contract: docs/specs/feature/exercise-runner.md
 *
 * Fallback questions are asked in the learner's own language, so they travel
 * as message keys; questions from content data stay literal target-language text.
 */
import { renderWithIntl as render, en } from "@/tests/i18n-test-utils";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ComprehensionQuestionsStep } from "@/features/exercise-runner/steps/ComprehensionQuestionsStep";
import { comprehensionQuestionsForSource } from "@/lib/exercise/recipe/comprehension-questions";
import de from "@/messages/de.json";

describe("ComprehensionQuestionsStep", () => {
  it("renders the fallback questions from messages, not from literals", () => {
    const questions = comprehensionQuestionsForSource("no-such-source");
    render(<ComprehensionQuestionsStep config={{ questions }} />);

    expect(screen.getByText(en.exerciseRunner.comprehensionReadWholePrompt)).toBeDefined();
    expect(screen.getByText(en.exerciseRunner.comprehensionMainIdeaPartly)).toBeDefined();
  });

  it("every fallback key exists in both locales", () => {
    const keys = comprehensionQuestionsForSource("no-such-source").flatMap((question) => [
      question.promptKey,
      ...question.options.map((option) => option.labelKey),
    ]);
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(key).toBeDefined();
      expect(en.exerciseRunner).toHaveProperty(key as string);
      expect(de.exerciseRunner).toHaveProperty(key as string);
    }
  });

  it("keeps literal target-language questions from content data", () => {
    const questions = comprehensionQuestionsForSource("wikinews-es-3516");
    render(<ComprehensionQuestionsStep config={{ questions }} />);
    expect(screen.getByText(questions[0]?.prompt ?? "missing")).toBeDefined();
  });
});
