import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { ShellPageContent } from "@/features/app-shell/ShellPageContent";
import { ExerciseRunner } from "@/features/exercise-runner/ExerciseRunner";
import { loadMethodCatalogue } from "@/features/method-menu/catalogue";
import { findMethod } from "@/features/method-menu/MethodDetail";
import { resolveExerciseRecipe } from "@/lib/exercise/exercise-recipe";
import type { RecipeVariantId } from "@/lib/exercise/recipe/types";
import { variantIdForMaterialSetup } from "@/lib/exercise/recipe/variant";
import { CARD_ENGINE_METHOD_ID } from "@/lib/methods/method-session";
import { resolveVariantMinutes } from "@/lib/methods/method-session-budget";
import type { MaterialUnitId } from "@/lib/content/material-unit";
import { localizeMethodEntry } from "@/lib/methods/localize-method-entry";
import { loadPracticeHeldLemmas } from "@/lib/exercise/practice-session";
import { routes } from "@/lib/routes";
import { shellPageLayout } from "@/lib/platform/shell-page-layout";

/**
 * Thin route at `/practice`. Contract: docs/specs/page/practice.md
 */
export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{
    method?: string;
    sourceId?: string;
    unitId?: string;
    durationSec?: string;
    variantId?: string;
    minutes?: string;
    adapted?: string;
    targetLevel?: string;
  }>;
}) {
  const tReview = await getTranslations("reviewSession");
  const tRunner = await getTranslations("exerciseRunner");
  const {
    method: methodId,
    sourceId,
    unitId,
    durationSec,
    variantId,
    minutes,
    adapted,
    targetLevel,
  } = await searchParams;

  if (methodId === CARD_ENGINE_METHOD_ID) {
    redirect(`${routes.wordsReview}?method=${encodeURIComponent(CARD_ENGINE_METHOD_ID)}`);
  }

  const layoutParams = new URLSearchParams();
  if (methodId) layoutParams.set("method", methodId);
  const layoutMode = shellPageLayout(routes.practice, layoutParams);

  if (!methodId) {
    return (
      <ShellPageContent mode="scrollable-drill-in" width="narrow">
        <p className="mt-4 text-base text-muted">{tReview("unknownMethod")}</p>
      </ShellPageContent>
    );
  }

  const { catalogue } = loadMethodCatalogue();
  const method = findMethod(catalogue, methodId);
  const sessionVariantMinutes = method
    ? resolveVariantMinutes(method.durations, { selectedVariantRaw: minutes, methodId })
    : undefined;
  const resolvedUnitId = unitId as MaterialUnitId | undefined;
  const resolvedVariantId =
    (variantId as RecipeVariantId | undefined) ??
    (resolvedUnitId ? variantIdForMaterialSetup(methodId, resolvedUnitId) : undefined);
  const heldLemmas = await loadPracticeHeldLemmas();
  const recipe = await resolveExerciseRecipe(methodId, {
    sourceId,
    unitId: resolvedUnitId,
    durationSec: durationSec ? Number(durationSec) : undefined,
    variantId: resolvedVariantId,
    budgetMinutes: sessionVariantMinutes,
    heldLemmas,
    adapted: adapted === "1",
    targetLevel,
  });

  if (!method) {
    return (
      <ShellPageContent mode="scrollable-drill-in" width="narrow">
        <p className="mt-4 text-base text-muted">{tReview("unknownMethod")}</p>
      </ShellPageContent>
    );
  }

  const tMethod = await getTranslations("methodMenu");
  const localized = localizeMethodEntry(method, (key) => tMethod(key as "entries.background-listening.name"));

  if (!recipe) {
    return (
      <ShellPageContent mode="scrollable-drill-in" width="narrow">
        <p className="mt-4 text-base text-muted">{tReview("notBuilt")}</p>
      </ShellPageContent>
    );
  }

  return (
    <ShellPageContent mode={layoutMode} width="narrow">
      <ExerciseRunner
        sectionLabel={tRunner("pageSection")}
        methodName={localized.name}
        section={method.section}
        recipe={recipe}
      />
    </ShellPageContent>
  );
}
