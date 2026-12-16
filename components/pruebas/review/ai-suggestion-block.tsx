"use client"

import { useTranslations } from "next-intl"

import {
  truncateCriterion,
  type ReviewAiSuggestion,
} from "@/lib/api/recruiter-assessments-reviews"

/**
 * T2855: calificación con IA de una respuesta abierta. Solo para RRHH, nunca para el candidato.
 * Todo texto de la IA (justificación, criterios) se muestra como texto plano.
 */

const KNOWN_REASONS: ReadonlySet<string> = new Set([
  "empty_answer",
  "low_confidence",
  "model_flagged",
  "ai_unavailable",
  "ai_invalid_response",
  "missing_rubric",
  "disabled",
])

const STATUS_STYLES: Record<ReviewAiSuggestion["status"], string> = {
  accepted: "border-emerald-300 bg-emerald-50 text-emerald-900",
  needs_review: "border-amber-300 bg-amber-50 text-amber-900",
  not_graded: "border-border bg-muted text-foreground",
}

const USE_BUTTON_CLASS =
  "inline-flex min-h-11 w-fit items-center justify-center rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 font-sans text-sm font-semibold text-emerald-900 hover:bg-vo-purple/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

export function AiSuggestionBlock({
  answerId,
  suggestion,
  maxPoints,
  hasHumanPoints,
  humanPointsRaw,
  isReadOnly,
  onUse,
}: {
  answerId: string
  suggestion: ReviewAiSuggestion
  maxPoints: number | null
  /** Hay puntos de una persona (guardados o escritos en pantalla). */
  hasHumanPoints: boolean
  humanPointsRaw: string
  isReadOnly: boolean
  onUse: (points: number) => void
}) {
  const t = useTranslations("PruebasPortal.review.ai")
  const { status, points } = suggestion
  const canUse =
    status === "needs_review" && points != null && !isReadOnly && humanPointsRaw.trim() !== String(points)

  return (
    <section
      aria-label={t("heading")}
      data-testid={`review-ai-${answerId}`}
      data-ai-status={status}
      className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("heading")}
        </h4>
        <span
          className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium ${STATUS_STYLES[status]}`}
        >
          {t(`status.${status}`)}
        </span>
      </div>

      {points != null ? (
        <p className="font-sans text-sm font-medium text-foreground" data-testid={`review-ai-points-${answerId}`}>
          {maxPoints != null ? t("suggests", { points, max: maxPoints }) : t("suggestsNoMax", { points })}
          {suggestion.confidence != null
            ? ` · ${t("confidence", { percent: Math.round(suggestion.confidence * 100) })}`
            : ""}
        </p>
      ) : null}

      {suggestion.reason && KNOWN_REASONS.has(suggestion.reason) ? (
        <p className="font-sans text-sm text-muted-foreground">{t(`reasons.${suggestion.reason}`)}</p>
      ) : null}

      {suggestion.justification ? (
        <div>
          <p className="font-sans text-xs font-semibold text-muted-foreground">{t("justification")}</p>
          <p className="mt-1 whitespace-pre-wrap break-words font-sans text-sm text-foreground">
            {suggestion.justification}
          </p>
        </div>
      ) : null}

      {suggestion.criteria.length > 0 ? (
        <div>
          <p className="font-sans text-xs font-semibold text-muted-foreground">{t("criteria")}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {suggestion.criteria.map((item, index) => (
              <li key={`${item.criterion}-${index}`} className="flex gap-2 font-sans text-sm text-foreground">
                <span className="shrink-0 font-medium">{t(`met.${item.met}`)}:</span>
                <span className="min-w-0 break-words" title={item.criterion}>
                  {truncateCriterion(item.criterion)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasHumanPoints ? (
        <p className="font-sans text-xs text-muted-foreground" data-testid={`review-ai-manual-${answerId}`}>
          {t("manualNote")}
        </p>
      ) : status === "accepted" ? (
        <p className="font-sans text-xs text-muted-foreground" data-testid={`review-ai-counts-${answerId}`}>
          {t("countsNote")}
        </p>
      ) : null}

      {canUse ? (
        <button
          type="button"
          data-testid={`review-ai-use-${answerId}`}
          className={USE_BUTTON_CLASS}
          onClick={() => onUse(points)}
        >
          {t("use", { points })}
        </button>
      ) : null}

      <p className="font-sans text-xs text-muted-foreground">{t("forRecruiters")}</p>
    </section>
  )
}
