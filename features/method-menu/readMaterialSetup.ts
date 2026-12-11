/**
 * Server bundle for method material setup. Contract:
 * docs/specs/feature/method-material-setup.md
 */
import { getAccount } from "@/lib/db/auth";
import { createServerSupabaseClient } from "@/lib/db/client";
import { getLearnerWorld } from "@/lib/db/learner-world";
import { listTaskStatesForTaskIds } from "@/lib/db/task-state";
import { poolForActiveLanguage } from "@/lib/db/learner-pools";
import { isMeaningRecallTaskId } from "@/lib/forms/form-recall-pool";
import { heldLemmaSet } from "@/lib/content/content-gap";
import type { Source } from "@/lib/content/coverage";
import type { Lexicon } from "@/lib/lexicon/lexicon";
import { tasksByTaskIdForCards } from "@/lib/review/task-from-state";
import type { MethodEntry } from "@/lib/methods/method-catalogue";
import { loadPersistedAdaptationCache } from "@/lib/content/adaptation-cache";
import {
  buildMaterialSetupContext,
  hasMaterialSetup,
  type MaterialSetupContext,
} from "@/lib/methods/method-material-setup";

import { loadLexiconForLanguage, loadPersistedSources } from "@/features/content/language-runtime";

export type MaterialSetupBundle = {
  status: "omit";
} | {
  status: "ok";
  languageCode: string;
  context: MaterialSetupContext;
  sources: Source[];
  lexicon: Lexicon;
  heldLemmas: ReadonlySet<string>;
  canPersist: boolean;
};

export async function readMaterialSetupBundle(
  method: MethodEntry,
  labels: Parameters<typeof buildMaterialSetupContext>[4],
  options?: { budgetMinutes?: number },
): Promise<MaterialSetupBundle> {
  if (!hasMaterialSetup(method)) return { status: "omit" };

  try {
    const pool = await poolForActiveLanguage();
    if (pool.status !== "ok") return { status: "omit" };

    const languageCode = pool.languageCodes[0] ?? "es";
    const sources = loadPersistedSources(languageCode);
    const lexicon = loadLexiconForLanguage(languageCode);
    if (!lexicon || sources.length === 0) return { status: "omit" };

    const meaningCards = pool.cards.filter((card) => isMeaningRecallTaskId(card.taskId));
    const statesResult = await listTaskStatesForTaskIds(meaningCards.map((card) => card.taskId));
    if (statesResult.status === "error") return { status: "omit" };

    const tasksByTaskId = tasksByTaskIdForCards(meaningCards, statesResult.rows);
    const heldLemmas = heldLemmaSet(meaningCards, tasksByTaskId);
    const worldOutcome = await getLearnerWorld(languageCode);
    const activeWorld =
      worldOutcome.status === "ok" ? worldOutcome.world.worldId : ("general" as const);
    const adaptationCache = loadPersistedAdaptationCache();
    const context = buildMaterialSetupContext(method, sources, lexicon, heldLemmas, labels, {
      cache: adaptationCache,
      activeWorld,
      budgetMinutes: options?.budgetMinutes,
    });
    if (!context) return { status: "omit" };

    const account = await getAccount();

    return {
      status: "ok",
      languageCode,
      context,
      sources,
      lexicon,
      heldLemmas,
      canPersist: Boolean(account),
    };
  } catch {
    return { status: "omit" };
  }
}
