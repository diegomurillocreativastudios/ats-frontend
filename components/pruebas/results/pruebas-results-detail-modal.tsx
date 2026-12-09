"use client"

import { IntegrityChip, IntegrityPanel } from "@/components/pruebas/shared/integrity-risk"
import { IntegrityTimelineToggle } from "@/components/pruebas/results/integrity-timeline"
import { WebcamSection } from "@/components/pruebas/results/webcam-section"
import { TechnicalAiSummary } from "@/components/pruebas/results/technical-ai-summary"
import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"

import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { PsychometricInterpretation } from "@/components/pruebas/results/psychometric-interpretation"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import Modal from "@/components/ui/Modal"
import {
  fetchAssignmentResult,
  resolveResultsComparisonErrorMessage,
  type AssignmentOpenAnswer,
  type AssignmentResult,
  type PsychometricAiSummary,
} from "@/lib/api/recruiter-assessments-results"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import type { AssessmentKind } from "@/lib/pruebas/types"
import { fractionToPercent } from "@/lib/pruebas/results-comparison"

export interface PruebasResultsDetailModalProps {
  assignmentId: string | null
  candidateName: string
  /** Type of the selected test, shown as a pill so the result reads in context. */
  kind?: AssessmentKind | null
  /** Name of the test, shown as the title of each attempt card. */
  testTitle?: string | null
  onClose: () => void
}

/**
 * Results only shows. Grading happens in Review (one link per attempt, below
 * the answers), so there are no inputs here.
 */
function OpenAnswerRow({ answer }: { answer: AssignmentOpenAnswer }) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  return (
    <li
      className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm"
      data-testid="results-comparison-open-answer"
      data-answer-id={answer.answerId}
    >
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <p className="min-w-0 font-sans text-sm font-semibold text-foreground">
          {answer.prompt}
        </p>
        <span
          data-testid="results-comparison-answer-status"
          data-reviewed={answer.graded}
          className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${
            answer.graded
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-amber-300 bg-amber-50 text-amber-800"
          }`}
        >
          {answer.graded ? t("reviewed") : t("notReviewed")}
        </span>
      </div>
      <p className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 font-sans text-sm text-foreground">
        {answer.text || t("noAnswerText")}
      </p>
      {!answer.reviewed && answer.aiSuggestion?.status === "accepted" && answer.aiSuggestion.points != null ? (
        <p
          className="font-sans text-sm text-foreground"
          data-testid="results-comparison-answer-ai-points"
        >
          {t("aiAwardedPoints", {
            points: answer.aiSuggestion.points,
            max: answer.maxPoints,
          })}
        </p>
      ) : null}
      {answer.reviewed && answer.manualPoints != null ? (
        <p
          className="font-sans text-sm text-foreground"
          data-testid="results-comparison-answer-points"
        >
          {t("awardedPoints", {
            points: answer.manualPoints,
            max: answer.maxPoints,
          })}
        </p>
      ) : null}
    </li>
  )
}

/**
 * Resultado de un assignment (intentos, integridad, cámara, interpretación). Lo usan el modal de
 * resultados y la vista de evaluaciones de una postulación.
 */
export function AssignmentResultSessions({
  assignmentId,
  kind = null,
  testTitle = null,
  hideKindBadge = false,
}: {
  assignmentId: string | null
  kind?: AssessmentKind | null
  testTitle?: string | null
  /** Cuando el contexto ya dice el tipo de prueba (p. ej. la pestaña de la suite). */
  hideKindBadge?: boolean
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  const tErrors = useTranslations("PruebasPortal.resultsComparison.errors")
  const tKind = useTranslations("PruebasPortal.results.kind")
  const tInterpretation = useTranslations(
    "PruebasPortal.resultsComparison.interpretation",
  )

  const [result, setResult] = useState<AssignmentResult | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(
    async (id: string) => {
      setIsLoading(true)
      setLoadError(null)
      setResult(null)
      try {
        setResult(await fetchAssignmentResult(id))
      } catch (error) {
        setLoadError(
          resolveResultsComparisonErrorMessage(error, tErrors("generic")),
        )
      } finally {
        setIsLoading(false)
      }
    },
    [tErrors],
  )

  useEffect(() => {
    if (assignmentId) void load(assignmentId)
  }, [assignmentId, load])

  const handleSummaryChange = useCallback(
    (sessionId: string, aiSummary: PsychometricAiSummary) => {
      setResult((current) =>
        current
          ? {
              ...current,
              sessions: current.sessions.map((session) =>
                session.sessionId === sessionId
                  ? { ...session, aiSummary }
                  : session,
              ),
            }
          : current,
      )
    },
    [],
  )

  return (
      <div className="flex flex-col gap-4" data-testid="results-comparison-detail">
        {kind && !hideKindBadge ? (
          <AssessmentTypeBadge kind={kind} label={tKind(kind)} />
        ) : null}
        {isLoading ? <LoadingSkeleton rows={3} /> : null}
        {loadError ? (
          <ErrorState
            title={tErrors("title")}
            description={loadError}
            action={
              assignmentId ? (
                <button
                  type="button"
                  onClick={() => void load(assignmentId)}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                >
                  {tErrors("retry")}
                </button>
              ) : null
            }
          />
        ) : null}
        {result && result.sessions.length === 0 ? (
          <p className="font-sans text-sm text-muted-foreground" role="status">
            {t("noSessions")}
          </p>
        ) : null}
        {result?.sessions.map((session) => {
          const latestAttempt = Math.max(
            ...result.sessions.map((s) => s.attemptNumber),
          )
          const percent = fractionToPercent(session.normalizedScore)
          return (
            <section
              key={session.sessionId}
              className="flex flex-col gap-4 rounded-xl border border-slate-300 bg-white p-4 shadow-sm"
              data-testid="results-comparison-session"
            >
              <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 pb-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    {testTitle ?? t("attempt", { number: session.attemptNumber })}
                  </h3>
                  {testTitle ? (
                    <p className="font-sans text-xs text-muted-foreground">
                      {t("attempt", { number: session.attemptNumber })}
                    </p>
                  ) : null}
                </div>
                <span
                  className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 font-sans text-xs font-medium text-slate-800"
                  data-testid="results-comparison-scoring"
                >
                  {t(`scoring.${session.scoringStatus}`)}
                </span>
                {session.rawScore != null && session.maxScore != null ? (
                  <span className="font-sans text-sm text-foreground">
                    {t("score", {
                      raw: session.rawScore,
                      max: session.maxScore,
                    })}
                    {percent != null ? ` · ${percent}%` : ""}
                  </span>
                ) : null}
              </header>
              <ConsentStatus
                consentAtUtc={session.consentAtUtc ?? null}
                consentTextVersion={session.consentTextVersion ?? null}
              />
              {session.integrity ? (
                <IntegrityPanel integrity={session.integrity} />
              ) : session.integrityLevel ? (
                <IntegrityChip level={session.integrityLevel} />
              ) : null}
              {assignmentId ? <WebcamSection assignmentId={assignmentId} sessionId={session.sessionId} /> : null}
              {assignmentId && kind === "technical" && (session.integrity || session.integrityLevel) ? (
                <IntegrityTimelineToggle
                  assignmentId={assignmentId}
                  sessionId={session.sessionId}
                />
              ) : null}
              {assignmentId &&
              (kind === "technical" ||
                session.aiSummary?.kind === "technical" ||
                // Sin el tipo de prueba (p. ej. desde la etapa de evaluación): solo las técnicas traen globalResult.
                (kind == null && session.globalStatus != null)) ? (
                <TechnicalAiSummary
                  assignmentId={assignmentId}
                  session={session}
                  canGenerateSummary={session.attemptNumber === latestAttempt}
                  onSummaryChange={handleSummaryChange}
                />
              ) : null}
              {assignmentId ? (
                <PsychometricInterpretation
                  assignmentId={assignmentId}
                  session={session}
                  canGenerateSummary={session.attemptNumber === latestAttempt}
                  onSummaryChange={handleSummaryChange}
                />
              ) : null}
              {session.openAnswers.length === 0 ? (
                session.interpretation ? null : kind === "psychometric" ? (
                  <p
                    className="font-sans text-sm text-muted-foreground"
                    data-testid="results-comparison-legacy-note"
                  >
                    {tInterpretation("legacyNote")}
                  </p>
                ) : (
                  <p className="font-sans text-sm text-muted-foreground">
                    {t("noOpenAnswers")}
                  </p>
                )
              ) : (
                <ul className="flex flex-col gap-3">
                  {session.openAnswers.map((answer) => (
                    <OpenAnswerRow key={answer.answerId} answer={answer} />
                  ))}
                </ul>
              )}
              {session.openAnswers.some((answer) => !answer.graded) ? (
                <Link
                  href={`${PRUEBAS_HOME_HREF}/revision/${encodeURIComponent(session.sessionId)}`}
                  className="inline-flex min-h-11 w-fit items-center font-sans text-sm font-medium text-slate-700 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                  data-testid="results-comparison-go-review"
                >
                  {t("goToReview")}
                </Link>
              ) : null}
            </section>
          )
        })}
      </div>
  )
}

/** T2800: cuándo aceptó el consentimiento el candidato (hora local) o aviso de que no hay registro. */
function ConsentStatus({
  consentAtUtc,
  consentTextVersion,
}: {
  consentAtUtc: string | null
  consentTextVersion: string | null
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  const locale = useLocale()
  const at = consentAtUtc ? new Date(consentAtUtc) : null
  const isAccepted = at != null && !Number.isNaN(at.getTime())
  return (
    <p
      data-testid="results-comparison-consent"
      className="font-sans text-xs text-muted-foreground"
    >
      {isAccepted
        ? t("consentAccepted", {
            date: new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(at),
            version: consentTextVersion ?? "",
          })
        : t("consentMissing")}
    </p>
  )
}

export function PruebasResultsDetailModal({
  assignmentId,
  candidateName,
  kind = null,
  testTitle = null,
  onClose,
}: PruebasResultsDetailModalProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  return (
    <Modal
      isOpen={assignmentId != null}
      onClose={onClose}
      title={t("title", { name: candidateName })}
      size="lg"
    >
      <AssignmentResultSessions assignmentId={assignmentId} kind={kind} testTitle={testTitle} />
    </Modal>
  )
}
