/**
 * Resolve catalogue shown body (original vs band T2 cache) + personal gate.
 * Contract: docs/specs/service/content-adaptation.md (T-CI4)
 */
import type { AdaptationCacheStore } from "@/lib/content/adaptation-cache";
import {
  DEFAULT_T2_PROMPT_VERSION,
  readCachedAdaptationBody,
} from "@/lib/content/catalogue-adaptation";
import { computeGapSet } from "@/lib/content/content-gap";
import {
  adaptationLabelForLevel,
  meetsAdaptationCoverage,
  type AdaptationCacheKey,
} from "@/lib/content/content-adaptation";
import {
  deliveryGateForCoverage,
  startEnabledForGate,
  type DeliveryGate,
} from "@/lib/content/adaptation-delivery";
import { computeCoverage, sourceText, type CoverageResult, type Source } from "@/lib/content/coverage";
import { attributionForSource } from "@/lib/content/partner-feed-ingest";
import { isGeneratedCatalogueSource } from "@/lib/content/generated-news";
import type { Lexicon } from "@/lib/lexicon/lexicon";
import {
  DEFAULT_WINDOW_DURATION_SEC,
  resolveMaterialUnit,
  type MaterialUnitId,
} from "@/lib/content/material-unit";
import type { MethodEntry } from "@/lib/methods/method-catalogue";
import { formatReadingTimeLabel } from "@/lib/content/reading-time";
import { inferTargetLevelFromHeldCount } from "@/lib/content/target-level";
import {
  assessReadMaterialSufficiency,
  isReadWindowMethod,
  timedReadDurationSec,
} from "@/lib/content/read-session-material";

export type CatalogueShownBody = {
  body: string;
  adapted: boolean;
  targetLevel: string;
  sourceUrl?: string;
  adaptationLabel?: string;
  generated?: boolean;
  coverage: CoverageResult;
  deliveryGate: DeliveryGate;
  startEnabled: boolean;
  t1GapCount: number;
};

function cacheKeyForSource(source: Source, targetLevel: string): AdaptationCacheKey {
  return {
    sourceId: source.id,
    languageCode: source.languageCode,
    targetLevel,
    tier: "T2",
    promptVersion: DEFAULT_T2_PROMPT_VERSION,
  };
}

export function resolveCatalogueShownBody(
  source: Source,
  lexicon: Lexicon,
  heldLemmas: ReadonlySet<string>,
  cache: AdaptationCacheStore,
): CatalogueShownBody {
  const originalBody = sourceText(source);
  const originalCoverage = computeCoverage(originalBody, lexicon, heldLemmas);
  const targetLevel = inferTargetLevelFromHeldCount(heldLemmas.size);
  const sourceUrl = source.sourceUrl ?? source.licence?.sourceUrl;

  if (isGeneratedCatalogueSource(source)) {
    const gate = deliveryGateForCoverage(originalCoverage.coveragePercent);
    return {
      body: originalBody,
      adapted: false,
      targetLevel,
      coverage: originalCoverage,
      deliveryGate: gate,
      startEnabled: startEnabledForGate(gate),
      t1GapCount: 0,
      generated: true,
    };
  }

  if (meetsAdaptationCoverage(originalCoverage.coveragePercent)) {
    const gate = deliveryGateForCoverage(originalCoverage.coveragePercent);
    return {
      body: originalBody,
      adapted: false,
      targetLevel,
      sourceUrl,
      coverage: originalCoverage,
      deliveryGate: gate,
      startEnabled: startEnabledForGate(gate),
      t1GapCount: 0,
    };
  }

  const cachedBody = readCachedAdaptationBody(cache, cacheKeyForSource(source, targetLevel));
  const shownBody = cachedBody ?? originalBody;
  const adapted = Boolean(cachedBody);
  const coverage = computeCoverage(shownBody, lexicon, heldLemmas);
  const deliveryGate = deliveryGateForCoverage(coverage.coveragePercent);
  const gapView = computeGapSet(shownBody, lexicon, heldLemmas);
  const t1GapCount =
    gapView.kind === "list"
      ? gapView.gapCount
      : gapView.kind === "too-large"
        ? gapView.gapCount
        : 0;

  return {
    body: shownBody,
    adapted,
    targetLevel,
    sourceUrl,
    adaptationLabel: adapted ? adaptationLabelForLevel(targetLevel) : undefined,
    coverage,
    deliveryGate,
    startEnabled: startEnabledForGate(deliveryGate),
    t1GapCount,
  };
}

export function sourceWithShownBody(source: Source, shownBody: string): Source {
  if (source.kind !== "text") return source;
  return { ...source, body: shownBody };
}

export type MaterialPreviewLabels = {
  unitLabel: (unitId: MaterialUnitId, durationSec?: number) => string;
  demandingLine: (coveragePercent: number, wordsToComfortable: number) => string;
  t1SupportLine: (coveragePercent: number, gapCount: number) => string;
  blockedLine: (coveragePercent: number, targetLevel: string) => string;
  materialInsufficientLine: (sentences: number, minSentences: number, minutes: number) => string;
  adaptationLabel: (targetLevel: string) => string;
  generatedLabel: () => string;
  adaptationFailed: (targetLevel: string) => string;
};

function wordsToComfortable(coverage: CoverageResult): number {
  if (coverage.coveragePercent >= 95) return 0;
  const targetKnown = Math.ceil(coverage.tokenCount * 0.95);
  return Math.max(0, targetKnown - coverage.knownCount);
}

export function buildCatalogueMaterialPreview(
  source: Source,
  method: MethodEntry,
  unitId: MaterialUnitId,
  lexicon: Lexicon,
  heldLemmas: ReadonlySet<string>,
  labels: MaterialPreviewLabels,
  cache: AdaptationCacheStore,
  options?: { budgetMinutes?: number },
): import("@/lib/methods/method-material-setup").MaterialSetupPreview {
  const shown = resolveCatalogueShownBody(source, lexicon, heldLemmas, cache);
  const unitDeclaration = method.materialUnits?.find((unit) => unit.id === unitId);
  const budgetMinutes = options?.budgetMinutes;
  const windowDurationSec =
    unitId === "window" && budgetMinutes !== undefined
      ? timedReadDurationSec(method.id, budgetMinutes)
      : unitDeclaration?.durationSec ?? DEFAULT_WINDOW_DURATION_SEC;
  const resolved = resolveMaterialUnit(sourceWithShownBody(source, shown.body), unitId, {
    durationSec: windowDurationSec,
    lexicon,
    heldLemmas,
  });
  const coverage = computeCoverage(resolved.text, lexicon, heldLemmas);
  const wordsGap = wordsToComfortable(coverage);
  const timeLabel = formatReadingTimeLabel(coverage.tokenCount);
  const gate = shown.deliveryGate;
  const attribution = attributionForSource(source);
  const sufficiency =
    budgetMinutes !== undefined && isReadWindowMethod(method.id)
      ? assessReadMaterialSufficiency(resolved.text, budgetMinutes, unitId)
      : null;
  const materialInsufficient = sufficiency !== null && !sufficiency.sufficient;
  const startEnabled = shown.startEnabled && !materialInsufficient;

  return {
    sourceId: source.id,
    title: source.title,
    coverage,
    unitId,
    unitLabel: labels.unitLabel(unitId, unitId === "window" ? windowDurationSec : unitDeclaration?.durationSec),
    timeLabel,
    adapted: shown.adapted,
    targetLevel: shown.targetLevel,
    sourceUrl: shown.sourceUrl,
    adaptationLabel: shown.adaptationLabel
      ? labels.adaptationLabel(shown.targetLevel)
      : undefined,
    generatedLabel: shown.generated ? labels.generatedLabel() : undefined,
    attributionText: attribution?.text,
    attributionUrl: attribution?.url,
    deliveryGate: gate,
    startEnabled,
    t1GapCount: shown.t1GapCount,
    materialInsufficient,
    demandingCopy:
      materialInsufficient && sufficiency && budgetMinutes !== undefined
        ? labels.materialInsufficientLine(
            sufficiency.sentenceCount,
            sufficiency.minSentences,
            budgetMinutes,
          )
        : gate === "t1-support"
        ? labels.t1SupportLine(coverage.coveragePercent, shown.t1GapCount)
        : gate === "blocked"
          ? labels.blockedLine(coverage.coveragePercent, shown.targetLevel)
          : coverage.comfortBand === "demanding" && wordsGap > 0
            ? labels.demandingLine(coverage.coveragePercent, wordsGap)
            : undefined,
  };
}
