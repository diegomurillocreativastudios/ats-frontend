"use client"

import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/Button"
import type {
  EvaluationFollowUpDetail,
  EvaluationFollowUpOutcome,
  EvaluationFollowUpVerdict,
} from "@/lib/recruiter/evaluation-follow-up"
import { formatScoreRatio } from "@/lib/pruebas/formatters"

export interface AssessmentFollowUpResultsLabels {
  loading: string
  retry: string
  noAssignmentTitle: string
  versionLabel: (version: number) => string
  statusLabel: string
  outcomeLabel: (outcome: EvaluationFollowUpOutcome) => string
  assignedAt: (date: string) => string
  expiresAt: (date: string) => string
  submittedAt: (date: string) => string
  scoreLabel: (score: number, maxScore: number) => string
  questionsAria: string
  selectedAnswer: string
  correctAnswer: string
  emptyValue: string
  pendingHint: string
  verdictLabel: (verdict: EvaluationFollowUpVerdict) => string
}

export interface AssessmentFollowUpResultsBodyProps {
  isLoading: boolean
  error: string | null
  detail: EvaluationFollowUpDetail | null
  locale: string
  labels: AssessmentFollowUpResultsLabels
  onRetry: () => void
  /** When false, hides the assignment meta block (used when the host already shows it). */
  showAssignmentMeta?: boolean
}

function formatFollowUpDate(
  iso: string | null | undefined,
  locale: string,
): string | null {
  if (iso == null || String(iso).trim() === "") return null
  const ms = Date.parse(String(iso))
  if (!Number.isFinite(ms)) return null
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms))
  } catch {
    return String(iso)
  }
}

function verdictBadgeClass(verdict: EvaluationFollowUpVerdict): string {
  if (verdict === "correct") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800"
  }
  if (verdict === "incorrect") {
    return "border-red-200 bg-red-50 text-red-800"
  }
  if (verdict === "unanswered") {
    return "border-amber-200 bg-amber-50 text-amber-900"
  }
  return "border-border bg-muted text-muted-foreground"
}

function verdictBorderClass(verdict: EvaluationFollowUpVerdict): string {
  if (verdict === "correct") return "border-l-emerald-500"
  if (verdict === "incorrect") return "border-l-red-500"
  if (verdict === "unanswered") return "border-l-amber-500"
  return "border-l-border"
}

export function AssessmentFollowUpResultsBody({
  isLoading,
  error,
  detail,
  locale,
  labels,
  onRetry,
  showAssignmentMeta = true,
}: AssessmentFollowUpResultsBodyProps) {
  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 py-10"
        role="status"
        aria-live="polite"
        data-testid="assessment-follow-up-loading"
      >
        <Loader2
          className="h-8 w-8 animate-spin text-vo-purple"
          aria-hidden
        />
        <p className="font-sans text-sm text-muted-foreground">
          {labels.loading}
        </p>
      </div>
    )
  }

  if (error) {
    return (
      <div
        className="flex flex-col items-start gap-3 py-4"
        role="alert"
        data-testid="assessment-follow-up-error"
      >
        <p className="font-sans text-sm text-foreground">{error}</p>
        <Button type="button" variant="outline" onClick={onRetry}>
          {labels.retry}
        </Button>
      </div>
    )
  }

  if (!detail) {
    return null
  }

  const outcome = detail.outcome
  const assignment = detail.assignment
  const isCompleted = outcome === "completed"
  const assignedAtLabel = formatFollowUpDate(assignment?.assignedAt, locale)
  const expiresAtLabel = formatFollowUpDate(assignment?.expiresAt, locale)
  const submittedAtLabel = formatFollowUpDate(assignment?.submittedAt, locale)
  const score = detail.score ?? 0
  const maxScore = detail.maxScore ?? 0
  const scoreRatio = formatScoreRatio(score, maxScore)
  const scorePercent = scoreRatio
    ? Math.round(scoreRatio.ratio * 100)
    : null

  return (
    <div
      className="flex flex-col gap-4"
      data-testid="assessment-follow-up-results"
    >
      {showAssignmentMeta ? (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
          <p className="font-sans text-sm font-semibold text-foreground">
            {assignment?.testTitle ?? labels.noAssignmentTitle}
          </p>
          {assignment ? (
            <p className="mt-0.5 font-sans text-xs text-muted-foreground">
              {labels.versionLabel(assignment.versionNumber)}
            </p>
          ) : null}
          <p className="mt-2 font-sans text-sm text-foreground">
            <span className="text-muted-foreground">{labels.statusLabel}: </span>
            {outcome ? labels.outcomeLabel(outcome) : labels.emptyValue}
          </p>
          {assignedAtLabel ? (
            <p className="mt-1 font-sans text-xs text-muted-foreground">
              {labels.assignedAt(assignedAtLabel)}
            </p>
          ) : null}
          {expiresAtLabel ? (
            <p className="font-sans text-xs text-muted-foreground">
              {labels.expiresAt(expiresAtLabel)}
            </p>
          ) : null}
          {submittedAtLabel ? (
            <p className="font-sans text-xs text-muted-foreground">
              {labels.submittedAt(submittedAtLabel)}
            </p>
          ) : null}
        </div>
      ) : null}

      {isCompleted ? (
        <>
          <div
            className="flex items-center gap-4 rounded-xl border border-border bg-muted/30 px-4 py-3"
            data-testid="assessment-follow-up-score"
          >
            {scorePercent != null ? (
              <div
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-border"
                style={{
                  backgroundImage: `conic-gradient(var(--color-green-primary) ${scorePercent}%, var(--border) 0)`,
                }}
                aria-hidden
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-card">
                  <span className="font-sans text-xs font-semibold tabular-nums text-foreground">
                    {scorePercent}%
                  </span>
                </div>
              </div>
            ) : null}
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold tabular-nums text-foreground">
                {labels.scoreLabel(score, maxScore)}
              </p>
            </div>
          </div>
          <ul
            className="flex flex-col gap-3"
            aria-label={labels.questionsAria}
            data-testid="assessment-follow-up-questions"
          >
            {detail.questions.map((question) => {
              const selected =
                question.selectedAnswer?.trim() || labels.emptyValue
              const correct =
                question.correctAnswer?.trim() || labels.emptyValue
              const answersMatch =
                question.verdict === "correct" ||
                (question.verdict !== "not_applicable" &&
                  selected === correct)

              return (
                <li
                  key={question.id}
                  className={`rounded-lg border border-border border-l-4 bg-card px-3 py-2.5 ${verdictBorderClass(question.verdict)}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="min-w-0 flex-1 font-sans text-sm font-medium text-foreground">
                      <span className="text-muted-foreground">
                        {question.order}.{" "}
                      </span>
                      {question.prompt}
                    </p>
                    <span
                      className={`inline-flex shrink-0 rounded-md border px-2 py-0.5 font-sans text-[11px] font-medium ${verdictBadgeClass(question.verdict)}`}
                    >
                      {labels.verdictLabel(question.verdict)}
                    </span>
                  </div>
                  {question.verdict === "not_applicable" ? (
                    <p className="mt-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 font-sans text-xs text-foreground">
                      <span className="font-medium text-muted-foreground">
                        {labels.selectedAnswer}:{" "}
                      </span>
                      {selected}
                    </p>
                  ) : answersMatch && question.verdict === "correct" ? (
                    <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-sans text-xs text-emerald-900">
                      <span className="font-medium">{labels.selectedAnswer}: </span>
                      {selected}
                    </p>
                  ) : (
                    <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-md border border-red-200/80 bg-red-50/60 px-2.5 py-1.5">
                        <dt className="font-sans text-[11px] font-medium text-red-800/80">
                          {labels.selectedAnswer}
                        </dt>
                        <dd className="mt-0.5 font-sans text-xs font-medium text-foreground">
                          {selected}
                        </dd>
                      </div>
                      <div className="rounded-md border border-emerald-200/80 bg-emerald-50/60 px-2.5 py-1.5">
                        <dt className="font-sans text-[11px] font-medium text-emerald-800/80">
                          {labels.correctAnswer}
                        </dt>
                        <dd className="mt-0.5 font-sans text-xs font-medium text-foreground">
                          {correct}
                        </dd>
                      </div>
                    </dl>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      ) : (
        <p className="font-sans text-sm text-muted-foreground">
          {labels.pendingHint}
        </p>
      )}
    </div>
  )
}
