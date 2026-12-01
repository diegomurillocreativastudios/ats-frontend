"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import ProductBrand from "@/components/branding/ProductBrand"
import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { Button } from "@/components/ui/Button"
import {
  getCandidateAssessmentErrorCode,
  getMyAssessmentTake,
  saveMyAssessmentSessionAnswers,
  startOrResumeMyAssessmentSession,
  submitMyAssessmentSession,
  type CandidateAssessmentErrorCode,
} from "@/lib/api/candidate-assessments"
import {
  answersMapFromSession,
  canStartOrContinue,
  isCandidateSafeAnswerComplete,
  type CandidateAssessmentSession,
  type CandidateAssessmentTakePayload,
} from "@/lib/candidato/candidate-assessments"
import {
  isModifiedOrNonPrimaryClick,
  returnToOpener,
} from "@/lib/candidato/return-to-opener"
import {
  formatDurationMinutes,
  formatMockDate,
} from "@/lib/pruebas/formatters"

type Phase = "welcome" | "taking" | "done" | "gate"
type GateKind =
  | "not_found"
  | "expired"
  | "cancelled"
  | "completed"
  | "attempts_exhausted"
  | "time_up"
  | "application_closed"
  | "session_closed"
  | "retry_not_authorized"
  | "validation"

const LIST_HREF = "/portal-candidato/evaluaciones"
const LINK_PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-vo-purple px-6 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
const LINK_TEXT =
  "inline-flex min-h-11 items-center justify-center font-sans text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const GATE_CODES = new Set<GateKind>([
  "not_found",
  "expired",
  "cancelled",
  "completed",
  "attempts_exhausted",
  "time_up",
  "application_closed",
  "session_closed",
  "retry_not_authorized",
  "validation",
])

function toGateKind(code: CandidateAssessmentErrorCode | null): GateKind {
  if (code && GATE_CODES.has(code as GateKind)) {
    return code as GateKind
  }
  return "not_found"
}

function gateDescriptionKey(gate: GateKind): string {
  if (gate === "not_found") return "notFound"
  return gate
}

/**
 * Milliseconds left using the server clock (T2849 CA-6): the device clock may be skewed,
 * so the countdown starts from the server's remainingSeconds, or from deadline − serverNow.
 */
function serverRemainingMs(session: CandidateAssessmentSession): number {
  if (session.remainingSeconds != null) return session.remainingSeconds * 1000
  const serverNow = session.serverNowUtc ? Date.parse(session.serverNowUtc) : Date.now()
  return Date.parse(session.deadlineAt) - serverNow
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

type CandidateAssessmentTakeProps = {
  assignmentId: string
}

function AssessmentExamChrome({
  children,
  takingMeta,
}: {
  children: ReactNode
  takingMeta?: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <ProductBrand
            layout="inline"
            tone="onLight"
            density="topbarMobile"
          />
          {takingMeta ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
              {takingMeta}
            </div>
          ) : null}
        </div>
      </header>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10 md:py-12">
          {children}
        </div>
      </main>
    </div>
  )
}

export function CandidateAssessmentTake({
  assignmentId,
}: CandidateAssessmentTakeProps) {
  const t = useTranslations("CandidatePortal.evaluations")
  const tDemo = useTranslations("PruebasPortal.candidate")
  const locale = useLocale()
  const router = useRouter()
  const detailHref = `${LIST_HREF}/${assignmentId}`

  const handleReturnClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (isModifiedOrNonPrimaryClick(event)) return
      event.preventDefault()
      returnToOpener(href, (path) => {
        router.push(path)
      })
    },
    [router],
  )

  const [payload, setPayload] = useState<CandidateAssessmentTakePayload | null>(
    null,
  )
  const [session, setSession] = useState<CandidateAssessmentSession | null>(
    null,
  )
  const [phase, setPhase] = useState<Phase>("welcome")
  const [gate, setGate] = useState<GateKind | null>(null)
  const [loading, setLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [questionIndex, setQuestionIndex] = useState(0)
  const [requiredError, setRequiredError] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [remainingMs, setRemainingMs] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setSaveError(null)
    try {
      const data = await getMyAssessmentTake(assignmentId)
      setPayload(data)
      setSession(data.session)
      setAnswers(answersMapFromSession(data.session))

      if (!canStartOrContinue(data.assignment.status)) {
        setGate(data.assignment.status as GateKind)
        setPhase("gate")
        return
      }

      if (data.session?.status === "in_progress") {
        const left = serverRemainingMs(data.session)
        if (left <= 0) {
          setGate("time_up")
          setPhase("gate")
          return
        }
        setRemainingMs(left)
        setPhase("welcome")
        setGate(null)
        return
      }

      setPhase("welcome")
      setGate(null)
    } catch (error) {
      setPayload(null)
      setGate(toGateKind(getCandidateAssessmentErrorCode(error)))
      setPhase("gate")
    } finally {
      setLoading(false)
    }
  }, [assignmentId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (phase !== "taking" || remainingMs == null) return
    if (remainingMs <= 0) {
      setGate("time_up")
      setPhase("gate")
      return
    }
    const id = window.setInterval(() => {
      setRemainingMs((prev) => {
        if (prev == null) return prev
        const next = prev - 1000
        if (next <= 0) {
          setGate("time_up")
          setPhase("gate")
          return 0
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, remainingMs])

  const questions = payload?.questions ?? []
  const currentQuestion = questions[questionIndex]
  const isLastQuestion = questionIndex >= questions.length - 1
  const progressPercent = useMemo(() => {
    if (questions.length === 0) return 0
    return Math.round(((questionIndex + 1) / questions.length) * 100)
  }, [questionIndex, questions.length])
  const progressLabel = useMemo(
    () =>
      tDemo("taking.progress", {
        current: questionIndex + 1,
        total: Math.max(questions.length, 1),
      }),
    [questionIndex, questions.length, tDemo],
  )

  const persistAnswers = async (
    active: CandidateAssessmentSession,
  ): Promise<boolean> => {
    try {
      const rows = Object.entries(answers).map(([questionId, value]) => ({
        questionId,
        value,
      }))
      const saved = await saveMyAssessmentSessionAnswers(active.id, rows)
      setSession(saved)
      setSaveError(null)
      return true
    } catch (error) {
      const code = getCandidateAssessmentErrorCode(error)
      if (code === "time_up" || code === "session_closed") {
        setGate(toGateKind(code))
        setPhase("gate")
        return false
      }
      setSaveError(t("taking.saveFailed"))
      return false
    }
  }

  const handleStart = async () => {
    if (!payload) return
    if (session && session.status === "in_progress") {
      setPhase("taking")
      setRemainingMs(Math.max(0, remainingMs ?? serverRemainingMs(session)))
      return
    }
    setIsBusy(true)
    try {
      const created = await startOrResumeMyAssessmentSession(assignmentId)
      setSession(created)
      setAnswers({})
      setQuestionIndex(0)
      setPhase("taking")
      setRemainingMs(serverRemainingMs(created))
    } catch (error) {
      setGate(toGateKind(getCandidateAssessmentErrorCode(error)))
      setPhase("gate")
    } finally {
      setIsBusy(false)
    }
  }

  const handleNext = async () => {
    if (!currentQuestion || !session) return
    if (
      !isCandidateSafeAnswerComplete(
        currentQuestion,
        answers[currentQuestion.id],
      )
    ) {
      setRequiredError(true)
      return
    }
    setRequiredError(false)
    setIsBusy(true)
    const ok = await persistAnswers(session)
    setIsBusy(false)
    if (!ok) return
    if (isLastQuestion) {
      setIsConfirmOpen(true)
      return
    }
    setQuestionIndex((index) => index + 1)
  }

  const handlePrev = () => {
    setRequiredError(false)
    setQuestionIndex((index) => Math.max(0, index - 1))
  }

  const handleConfirmSubmit = async () => {
    if (!session) {
      setIsConfirmOpen(false)
      return
    }
    setIsBusy(true)
    const ok = await persistAnswers(session)
    if (!ok) {
      setIsBusy(false)
      setIsConfirmOpen(false)
      return
    }
    try {
      await submitMyAssessmentSession(session.id)
      setIsConfirmOpen(false)
      setPhase("done")
    } catch (error) {
      const code = getCandidateAssessmentErrorCode(error)
      if (
        code === "time_up" ||
        code === "session_closed" ||
        code === "application_closed"
      ) {
        setGate(toGateKind(code))
        setPhase("gate")
      } else {
        setSaveError(t("taking.submitFailed"))
      }
      setIsConfirmOpen(false)
    } finally {
      setIsBusy(false)
    }
  }

  if (loading) {
    return (
      <AssessmentExamChrome>
        <p className="font-sans text-sm text-muted-foreground">{t("loading")}</p>
      </AssessmentExamChrome>
    )
  }

  if (phase === "gate" && gate) {
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-6"
          data-testid={`candidate-assessment-gate-${gate}`}
        >
          <EmptyState
            title={t(`gateTitle.${gate}`)}
            description={t(`gate.${gateDescriptionKey(gate)}`)}
          />
          <Link
            href={gate === "not_found" ? LIST_HREF : detailHref}
            className={LINK_PRIMARY}
            onClick={(event) =>
              handleReturnClick(
                event,
                gate === "not_found" ? LIST_HREF : detailHref,
              )
            }
          >
            {gate === "not_found" ? t("backToList") : t("backToDetail")}
          </Link>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "done") {
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-6"
          data-testid="candidate-assessment-done"
        >
          <EmptyState
            title={t("done.title")}
            description={t("done.description")}
          />
          <Link
            href={detailHref}
            className={LINK_PRIMARY}
            onClick={(event) => handleReturnClick(event, detailHref)}
          >
            {t("backToDetail")}
          </Link>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "welcome" && payload) {
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-8"
          data-testid="candidate-assessment-welcome"
        >
          <header className="flex flex-col gap-3 text-center sm:text-left">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
              {payload.assignment.testTitle}
            </h1>
            <p className="font-sans text-base text-muted-foreground">
              {tDemo("welcome.vacancy", {
                title: payload.assignment.vacancyTitle,
              })}
            </p>
          </header>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tDemo("welcome.duration")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {tDemo("welcome.durationValue", {
                  minutes: formatDurationMinutes(
                    payload.assignment.durationMinutes,
                  ),
                })}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tDemo("welcome.expires")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {formatMockDate(payload.assignment.expiresAt, locale)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("fields.questions")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {t("questionCount", { count: payload.questions.length })}
              </dd>
            </div>
          </dl>

          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h2 className="mb-3 font-display text-lg font-semibold text-foreground">
              {tDemo("welcome.instructions")}
            </h2>
            <p className="font-sans text-sm leading-6 text-foreground whitespace-pre-wrap md:text-base">
              {payload.assignment.instructions}
            </p>
          </section>

          <p className="rounded-2xl border border-vo-purple/30 bg-vo-purple/10 px-5 py-4 font-sans text-sm leading-6 text-foreground">
            {t("privacy")}
          </p>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Button
              onClick={() => void handleStart()}
              loading={isBusy}
              className="min-h-11 w-full sm:w-auto"
              data-testid="candidate-assessment-start"
            >
              {session ? tDemo("welcome.resume") : tDemo("welcome.start")}
            </Button>
            <Link
              href={detailHref}
              className={LINK_TEXT}
              onClick={(event) => handleReturnClick(event, detailHref)}
            >
              {t("backToDetail")}
            </Link>
          </div>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "taking" && payload) {
    return (
      <AssessmentExamChrome
        takingMeta={
          <>
            <p className="font-sans text-xs font-medium text-muted-foreground sm:text-sm">
              {progressLabel}
            </p>
            <p
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground tabular-nums sm:px-4"
              aria-live="polite"
            >
              {tDemo("taking.timer", {
                time: formatRemaining(remainingMs ?? 0),
              })}
            </p>
          </>
        }
      >
        <div
          className="flex flex-col gap-6"
          data-testid="candidate-assessment-taking"
        >
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {payload.assignment.testTitle}
            </h1>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={progressLabel}
            >
              <div
                className="h-full rounded-full bg-vo-purple transition-[width] duration-300 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {currentQuestion ? (
            <CandidateQuestionForm
              question={currentQuestion}
              value={answers[currentQuestion.id]}
              onChange={(value) => {
                setRequiredError(false)
                setAnswers((prev) => ({
                  ...prev,
                  [currentQuestion.id]: value,
                }))
              }}
              disabled={isBusy}
            />
          ) : null}

          {requiredError ? (
            <p className="font-sans text-sm text-destructive" role="alert">
              {tDemo("taking.required")}
            </p>
          ) : null}
          {saveError ? (
            <p className="font-sans text-sm text-destructive" role="alert">
              {saveError}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              onClick={handlePrev}
              disabled={questionIndex === 0 || isBusy}
              className="min-h-11"
            >
              {tDemo("taking.prev")}
            </Button>
            <Button
              onClick={() => void handleNext()}
              loading={isBusy}
              className="min-h-11"
            >
              {isLastQuestion
                ? tDemo("taking.submit")
                : tDemo("taking.next")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setPhase("welcome")}
              disabled={isBusy}
              className="min-h-11"
            >
              {tDemo("actions.back")}
            </Button>
          </div>

          <ConfirmDialog
            isOpen={isConfirmOpen}
            onClose={() => setIsConfirmOpen(false)}
            title={t("confirm.title")}
            description={t("confirm.description")}
            confirmLabel={t("confirm.submit")}
            cancelLabel={t("confirm.cancel")}
            onConfirm={() => void handleConfirmSubmit()}
            isConfirmLoading={isBusy}
          />
        </div>
      </AssessmentExamChrome>
    )
  }

  return (
    <AssessmentExamChrome>
      <p className="font-sans text-sm text-muted-foreground">{t("loading")}</p>
    </AssessmentExamChrome>
  )
}
