"use client"

import { useState } from "react"
import { useLocale, useTranslations } from "next-intl"

import { AlignmentGroup } from "@/components/pruebas/results/psychometric-interpretation"
import { IntegrityTimelineToggle } from "@/components/pruebas/results/integrity-timeline"
import { IntegrityChip } from "@/components/pruebas/shared/integrity-risk"
import {
  classifyAiSummaryError,
  generateAssignmentAiSummary,
  type AiSummaryErrorKind,
  type AssignmentResultSession,
  type PsychometricAiSummary,
  type TechnicalIntegrityQuestion,
} from "@/lib/api/recruiter-assessments-results"
import { formatIntegrityDuration } from "@/lib/pruebas/integrity"
import { pastedSharePercent } from "@/lib/pruebas/integrity-timeline"

/**
 * T2799 fase 3: resumen con IA de una prueba técnica (mismo endpoint que el resumen IPIP).
 * Solo para RRHH; no cambia la nota ni el estado del candidato. Todo texto va como texto plano.
 */

const BUTTON_PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-vo-purple bg-vo-purple px-4 font-sans text-sm font-medium text-white shadow-sm hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
const BUTTON_SECONDARY =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

export function TechnicalAiSummary({
  assignmentId,
  session,
  canGenerateSummary,
  onSummaryChange,
}: {
  assignmentId: string
  session: AssignmentResultSession
  /** Solo el último intento enviado puede generar o regenerar. */
  canGenerateSummary: boolean
  onSummaryChange: (sessionId: string, summary: PsychometricAiSummary) => void
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.technicalSummary")
  const [isGenerating, setIsGenerating] = useState(false)
  const [errorKind, setErrorKind] = useState<AiSummaryErrorKind | null>(null)
  const summary = session.aiSummary
  // Con respuestas pendientes de revisión el resultado es provisional: el back respondería 409.
  const isFinal = session.globalStatus != null ? session.globalStatus === "final" : session.scoringStatus === "scored"
  const canUseAi = canGenerateSummary && isFinal

  if (!summary && !canGenerateSummary) return null

  async function handleGenerate() {
    setIsGenerating(true)
    setErrorKind(null)
    try {
      onSummaryChange(session.sessionId, await generateAssignmentAiSummary(assignmentId))
    } catch (error) {
      // El resumen anterior (si lo hay) se queda en pantalla.
      setErrorKind(classifyAiSummaryError(error))
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm"
      data-testid="technical-ai-section"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-sans text-sm font-semibold text-foreground">{t("title")}</h4>
        <span className="inline-flex w-fit items-center rounded-full border border-border bg-muted px-2.5 py-0.5 font-sans text-xs font-medium text-foreground">
          {t("aiLabel")}
        </span>
      </div>

      {isGenerating ? (
        <div className="flex flex-col gap-2" aria-busy="true" data-testid="technical-generating">
          <div className="flex items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3">
            <span
              aria-hidden
              className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-vo-purple border-t-transparent motion-reduce:animate-none"
            />
            <p role="status" className="font-sans text-sm font-medium text-foreground">
              {t("generating")}
            </p>
          </div>
          <div className="h-3 w-full animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
        </div>
      ) : summary ? (
        <SummaryView
          assignmentId={assignmentId}
          sessionId={session.sessionId}
          summary={summary}
          canRegenerate={canUseAi}
          onRegenerate={() => void handleGenerate()}
        />
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="font-sans text-sm text-muted-foreground">{t("empty")}</p>
          <button
            type="button"
            disabled={!isFinal}
            aria-describedby={isFinal ? undefined : "technical-ai-finish-review"}
            onClick={() => void handleGenerate()}
            className={BUTTON_PRIMARY}
            data-testid="technical-generate"
          >
            {t("generate")}
          </button>
          {isFinal ? null : (
            <p
              id="technical-ai-finish-review"
              data-testid="technical-finish-review"
              className="font-sans text-sm text-muted-foreground"
            >
              {t("finishReview")}
            </p>
          )}
        </div>
      )}

      {errorKind ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="font-sans text-sm text-red-700">{t(`errors.${errorKind}`)}</p>
          {errorKind === "ai_failed" || errorKind === "generic" ? (
            <button
              type="button"
              disabled={isGenerating || !canUseAi}
              onClick={() => void handleGenerate()}
              className={BUTTON_SECONDARY}
              data-testid="technical-retry"
            >
              {t("retry")}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function SummaryView({
  assignmentId,
  sessionId,
  summary,
  canRegenerate,
  onRegenerate,
}: {
  assignmentId: string
  sessionId: string
  summary: PsychometricAiSummary
  canRegenerate: boolean
  onRegenerate: () => void
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.technicalSummary")
  const locale = useLocale()
  const [isConfirming, setIsConfirming] = useState(false)
  const paragraphs = summary.overview
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
  const generatedAt = new Date(summary.generatedAtUtc)
  const hasDate = !Number.isNaN(generatedAt.getTime())
  const integrityQuestions = summary.integrityQuestions ?? []
  const hasIntegrity = Boolean(summary.integrityNote) || integrityQuestions.length > 0

  return (
    <div className="flex flex-col gap-4" data-testid="technical-summary">
      <div className="flex flex-col gap-2">
        <h5 className="font-sans text-sm font-semibold text-foreground">{t("overview")}</h5>
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="font-sans text-sm text-foreground">
            {paragraph}
          </p>
        ))}
      </div>

      {/* Primero lo que hay que verificar y luego las fortalezas. */}
      <AlignmentGroup
        title={t("explore")}
        kind="explore"
        points={summary.alignment.filter((p) => p.kind === "explore")}
      />
      <AlignmentGroup
        title={t("strengths")}
        kind="strength"
        points={summary.alignment.filter((p) => p.kind === "strength")}
      />

      {hasIntegrity ? (
        <div className="flex flex-col gap-3" data-testid="technical-integrity">
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="font-sans text-sm font-semibold text-foreground">{t("integrity.title")}</h5>
            <IntegrityChip level={summary.integrityLevel} />
          </div>
          {summary.integrityNote ? (
            <p
              className="whitespace-pre-line rounded-lg border border-border bg-muted/40 p-3 font-sans text-sm text-foreground"
              data-testid="technical-integrity-note"
            >
              {summary.integrityNote}
            </p>
          ) : null}
          {integrityQuestions.length > 0 ? <IntegrityTable questions={integrityQuestions} /> : null}
          <p className="font-sans text-xs text-muted-foreground">{t("integrity.disclaimer")}</p>
          <IntegrityTimelineToggle
            assignmentId={assignmentId}
            sessionId={sessionId}
            buttonLabel={t("integrity.timelineButton")}
          />
        </div>
      ) : null}

      {summary.interviewQuestions.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h5 className="font-sans text-sm font-semibold text-foreground">{t("questions")}</h5>
          <ol className="list-decimal pl-5 font-sans text-sm text-foreground">
            {summary.interviewQuestions.map((question, index) => (
              <li key={index}>{question}</li>
            ))}
          </ol>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <p className="font-sans text-xs text-muted-foreground">{t("footer")}</p>
        {hasDate ? (
          <p className="font-sans text-xs text-muted-foreground">
            {t("generatedAt", {
              date: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(generatedAt),
            })}
          </p>
        ) : null}
      </div>

      {canRegenerate ? (
        isConfirming ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center" data-testid="technical-regenerate-confirm">
            <p className="font-sans text-sm text-foreground">{t("regenerateConfirm")}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsConfirming(false)
                  onRegenerate()
                }}
                className={BUTTON_PRIMARY}
              >
                {t("confirm")}
              </button>
              <button type="button" onClick={() => setIsConfirming(false)} className={BUTTON_SECONDARY}>
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirming(true)}
            className={`${BUTTON_SECONDARY} w-fit`}
            data-testid="technical-regenerate"
          >
            {t("regenerate")}
          </button>
        )
      ) : null}
    </div>
  )
}

function IntegrityTable({ questions }: { questions: TechnicalIntegrityQuestion[] }) {
  const t = useTranslations("PruebasPortal.resultsComparison.technicalSummary.integrity")
  const th = "px-3 py-2 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground"
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[560px] border-collapse text-left" data-testid="technical-integrity-table">
        <caption className="sr-only">{t("table.caption")}</caption>
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th scope="col" className={th}>{t("table.question")}</th>
            <th scope="col" className={th}>{t("table.points")}</th>
            <th scope="col" className={th}>{t("table.away")}</th>
            <th scope="col" className={th}>{t("table.copies")}</th>
            <th scope="col" className={th}>{t("table.pastes")}</th>
            <th scope="col" className={th}>{t("table.pastedShare")}</th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q) => (
            <tr
              key={q.order}
              data-testid="technical-integrity-row"
              data-flagged={q.flagged ? "true" : "false"}
              className={`border-b border-border last:border-b-0 ${q.flagged ? "bg-amber-50" : ""}`}
            >
              <th scope="row" className="px-3 py-2 align-top font-sans text-sm font-medium text-foreground">
                <span>{t("table.questionNumber", { order: q.order })}</span>
                {q.flagged ? (
                  <span className="ml-2 inline-flex rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    {t("flagged")}
                  </span>
                ) : null}
                {q.prompt ? (
                  <span className="mt-0.5 line-clamp-2 block whitespace-pre-wrap break-words text-xs font-normal text-muted-foreground">
                    {q.prompt}
                  </span>
                ) : null}
              </th>
              <td className="px-3 py-2 align-top font-sans text-sm tabular-nums text-foreground">
                {q.earned != null && q.max != null ? `${q.earned} / ${q.max}` : "—"}
              </td>
              <td className="px-3 py-2 align-top font-sans text-sm text-foreground">
                {q.awayCount > 0
                  ? t("table.awayValue", { count: q.awayCount, duration: formatIntegrityDuration(q.awaySeconds) })
                  : "—"}
              </td>
              <td className="px-3 py-2 align-top font-sans text-sm tabular-nums text-foreground">
                {q.copies > 0 ? q.copies : "—"}
              </td>
              <td className="px-3 py-2 align-top font-sans text-sm text-foreground">
                {q.pastes > 0 ? t("table.pastesValue", { count: q.pastes, chars: q.pastedChars }) : "—"}
              </td>
              <td className="px-3 py-2 align-top font-sans text-sm tabular-nums text-foreground">
                {pastedSharePercent(q.pastedShare) > 0 ? `${pastedSharePercent(q.pastedShare)} %` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
