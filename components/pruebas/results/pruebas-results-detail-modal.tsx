"use client"

import { useCallback, useEffect, useState } from "react"
import { useTranslations } from "next-intl"

import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import Modal from "@/components/ui/Modal"
import {
  fetchAssignmentResult,
  resolveResultsComparisonErrorMessage,
  reviewOpenAnswer,
  type AssignmentOpenAnswer,
  type AssignmentResult,
} from "@/lib/api/recruiter-assessments-results"
import { fractionToPercent } from "@/lib/pruebas/results-comparison"

const INPUT_CLASS =
  "h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-3 shadow-sm font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

export interface PruebasResultsDetailModalProps {
  assignmentId: string | null
  candidateName: string
  onClose: () => void
  /** Called after an open answer was graded so the comparison can refresh. */
  onReviewed: () => void
}

function parsePoints(raw: string, max: number): number | null {
  const normalized = raw.trim().replace(",", ".")
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null
  const value = Number(normalized)
  return value >= 0 && value <= max ? value : null
}

function OpenAnswerRow({
  answer,
  onGrade,
}: {
  answer: AssignmentOpenAnswer
  onGrade: (answerId: string, points: number) => Promise<string | null>
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  const [value, setValue] = useState(
    answer.manualPoints != null ? String(answer.manualPoints) : "",
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit() {
    const points = parsePoints(value, answer.maxPoints)
    if (points == null) {
      setError(t("invalidPoints", { max: answer.maxPoints }))
      return
    }
    setError(null)
    setSaving(true)
    const failure = await onGrade(answer.answerId, points)
    setSaving(false)
    if (failure) setError(failure)
  }

  const inputId = `answer-points-${answer.answerId}`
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
          data-reviewed={answer.reviewed}
          className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${
            answer.reviewed
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-amber-300 bg-amber-50 text-amber-800"
          }`}
        >
          {answer.reviewed ? t("reviewed") : t("notReviewed")}
        </span>
      </div>
      <p className="whitespace-pre-wrap rounded-md border border-slate-200 bg-slate-50 p-3 font-sans text-sm text-foreground">
        {answer.text || t("noAnswerText")}
      </p>
      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <label
          htmlFor={inputId}
          className="font-sans text-xs font-medium text-muted-foreground"
        >
          {t("pointsLabel", { max: answer.maxPoints })}
        </label>
        <div className="flex items-center gap-2">
          <input
            id={inputId}
            inputMode="decimal"
            className={INPUT_CLASS}
            value={value}
            disabled={saving}
            aria-invalid={error ? true : undefined}
            onChange={(event) => setValue(event.target.value)}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void submit()}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-vo-purple bg-vo-purple px-4 font-sans text-sm font-medium text-white shadow-sm hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {answer.reviewed ? t("regrade") : t("grade")}
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="font-sans text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </li>
  )
}

export function PruebasResultsDetailModal({
  assignmentId,
  candidateName,
  onClose,
  onReviewed,
}: PruebasResultsDetailModalProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  const tErrors = useTranslations("PruebasPortal.resultsComparison.errors")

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

  // Resolves to an error message, or null when the grade was saved.
  const handleGrade = useCallback(
    async (answerId: string, points: number): Promise<string | null> => {
      try {
        // The review endpoint returns the recalculated /result.
        setResult(await reviewOpenAnswer(answerId, points))
        onReviewed()
        return null
      } catch (error) {
        return resolveResultsComparisonErrorMessage(error, tErrors("generic"))
      }
    },
    [onReviewed, tErrors],
  )

  return (
    <Modal
      isOpen={assignmentId != null}
      onClose={onClose}
      title={t("title", { name: candidateName })}
      size="lg"
    >
      <div className="flex flex-col gap-4" data-testid="results-comparison-detail">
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
          const percent = fractionToPercent(session.normalizedScore)
          return (
            <section
              key={session.sessionId}
              className="flex flex-col gap-3 rounded-xl border border-border p-4"
              data-testid="results-comparison-session"
            >
              <header className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <h3 className="font-display text-base font-semibold text-foreground">
                  {t("attempt", { number: session.attemptNumber })}
                </h3>
                <span className="font-sans text-sm text-muted-foreground">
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
              {session.openAnswers.length === 0 ? (
                <p className="font-sans text-sm text-muted-foreground">
                  {t("noOpenAnswers")}
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {session.openAnswers.map((answer) => (
                    <OpenAnswerRow
                      key={answer.answerId}
                      answer={answer}
                      onGrade={handleGrade}
                    />
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </Modal>
  )
}
