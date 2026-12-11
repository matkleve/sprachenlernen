/**
 * Session contract for method detail pre-start surface.
 * Contract: docs/specs/service/method-session-viability.md
 */
import type { MethodEntry } from "@/lib/methods/method-catalogue";
import { resolveExerciseRecipe } from "@/lib/exercise/exercise-recipe";
import {
  CARD_CHROME_OVERHEAD_SEC,
  SEC_PER_CARD,
  budgetProfileForMethod,
  countLearningUnits,
  estimateWallClockSec,
  fixedSrsCardCount,
} from "@/lib/exercise/recipe/budget";
import { IN_STEP_FEEDBACK_COMPONENTS } from "@/lib/exercise/recipe/budget";
import { checkSessionViability } from "@/lib/exercise/recipe/viability";
import type { ExerciseRecipe } from "@/lib/exercise/runner/types";
import { resolveVariantMinutes } from "@/lib/methods/method-session-budget";
import { usesExerciseRunner, usesWordsReview } from "@/lib/methods/method-session";
import { countSentences } from "@/lib/content/material-unit";

export type SessionFeedbackMode =
  | "self-mark"
  | "exemplar"
  | "assisted"
  | "rubric"
  | "honest-none"
  /** Findings inside the production step itself — `sentence-check`. */
  | "checked";

export type SessionContract = {
  learningUnits: number;
  feedbackMode: SessionFeedbackMode;
  feedbackLabelKey: string;
  budgetMinutes: number;
  wallEstimateMinutes: number;
  volumeLabelKey: string;
  /** True when the shown material body is an adapted rewrite — T-CI4. */
  adapted?: boolean;
};

const FEEDBACK_LABEL_KEYS: Record<SessionFeedbackMode, string> = {
  "self-mark": "sessionFeedbackSelfMark",
  exemplar: "sessionFeedbackExemplar",
  assisted: "sessionFeedbackAssisted",
  rubric: "sessionFeedbackRubric",
  "honest-none": "sessionFeedbackHonestNone",
  checked: "sessionFeedbackChecked",
};

export function detectFeedbackMode(recipe: ExerciseRecipe): SessionFeedbackMode {
  // In-step feedback first: a method that corrects inside the `do` step has no
  // `review` step to read the mode off, and the detail page would otherwise
  // promise the fallback rather than what the learner will actually get.
  if (
    recipe.steps.some(
      (step) => step.type === "do" && step.component && IN_STEP_FEEDBACK_COMPONENTS.has(step.component),
    )
  ) {
    return "checked";
  }

  for (const step of recipe.steps) {
    if (step.type !== "review" || !step.component) continue;

    switch (step.component) {
      case "self-mark":
        return "self-mark";
      case "feedback":
        return "assisted";
      case "rubric":
        return "rubric";
      case "reveal-answer": {
        const exemplar = step.config.exemplar;
        if (typeof exemplar === "string" && exemplar.trim()) return "exemplar";
        return "honest-none";
      }
      default:
        break;
    }
  }

  return "self-mark";
}

export function volumeLabelKeyForMethod(methodId: string): string {
  switch (methodId) {
    case "build-a-sentence":
      return "sessionVolumeWords";
    case "srs-session":
      return "sessionVolumeCards";
    case "free-production":
      return "sessionVolumeWriting";
    case "partial-dictation":
    case "full-dictation":
      return "sessionVolumeSentences";
    case "extensive-reading":
    case "reading-aloud":
      return "sessionVolumeSentences";
    default:
      return "sessionVolumeUnits";
  }
}

function sessionLearningUnits(recipe: ExerciseRecipe, methodId: string): number {
  const units = countLearningUnits(recipe);
  if (units > 0) return units;
  const readSteps = recipe.steps.filter((step) => step.component === "text-display");
  if (readSteps.length > 0) {
    return readSteps.reduce((sum, step) => sum + countSentences(String(step.config.text ?? "")), 0);
  }
  if (recipe.steps.some((step) => step.component === "timed-write")) return 1;
  if (methodId === "free-production") return 1;
  return 0;
}

export async function resolveSessionContract(
  method: MethodEntry,
  variantMinutes?: number,
): Promise<SessionContract | null> {
  if (!method.hosted) return null;

  if (usesWordsReview(method)) {
    const learningUnits = fixedSrsCardCount();
    const wallSec = CARD_CHROME_OVERHEAD_SEC + learningUnits * SEC_PER_CARD;
    const wallEstimateMinutes = Math.max(1, Math.round(wallSec / 60));
    return {
      learningUnits,
      feedbackMode: "self-mark",
      feedbackLabelKey: FEEDBACK_LABEL_KEYS["self-mark"],
      budgetMinutes: wallEstimateMinutes,
      wallEstimateMinutes,
      volumeLabelKey: volumeLabelKeyForMethod(method.id),
    };
  }

  if (!usesExerciseRunner(method)) return null;

  const resolved =
    variantMinutes ?? resolveVariantMinutes(method.durations, { methodId: method.id });
  if (resolved === undefined) return null;

  const recipe = await resolveExerciseRecipe(method.id, {
    budgetMinutes: resolved,
    unitId: method.id === "extensive-reading" || method.id === "reading-aloud" ? "window" : undefined,
  });
  if (!recipe) return null;

  const viability = checkSessionViability(recipe, { budgetMinutes: resolved });
  if (!viability.ok && viability.failures.includes("G2")) return null;

  const profile = budgetProfileForMethod(method.id);
  const wallSec = estimateWallClockSec(recipe, profile);
  const feedbackMode = detectFeedbackMode(recipe);
  const learningUnits = sessionLearningUnits(recipe, method.id);

  return {
    learningUnits,
    feedbackMode,
    feedbackLabelKey: FEEDBACK_LABEL_KEYS[feedbackMode],
    budgetMinutes: resolved,
    wallEstimateMinutes: Math.max(1, Math.round(wallSec / 60)),
    volumeLabelKey: volumeLabelKeyForMethod(method.id),
  };
}
