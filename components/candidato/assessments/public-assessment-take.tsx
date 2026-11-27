"use client"

import { useCallback, useEffect, useState, type ReactNode } from "react"
import { useLocale, useTranslations } from "next-intl"
import ProductBrand from "@/components/branding/ProductBrand"
import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import { Button } from "@/components/ui/Button"
import {
  getPublicTake,
  getPublicTakeErrorCode,
  savePublicTakeAnswer,
  startPublicTake,
  submitPublicTake,
  type PublicTake,
  type PublicTakeErrorCode,
} from "@/lib/api/public-assessment-take"
import { isCandidateSafeAnswerComplete } from "@/lib/candidato/candidate-assessments"

type Phase = "loading" | "welcome" | "taking" | "confirm" | "done" | "gate"

/** Errores que cierran la prueba (se muestra una pantalla de estado). */
const CLOSING_CODES = new Set<PublicTakeErrorCode>([
  "link_invalid",
  "assessment_expired",
  "assessment_completed",
  "assessment_cancelled",
  "application_closed",
  "vacancy_closed",
  "assessment_unavailable",
  "candidate_inactive",
  "time_up",
  "no_attempts_left",
  "retry_requires_authorization",
  "not_writable",
  "rate_limited",
])

/**
 * Toma anónima de una prueba desde el enlace del correo (`/assessments/take/{token}`).
 * No requiere sesión: el token del enlace identifica la asignación.
 */
export function PublicAssessmentTake({ token }: { token: string }) {
  const t = useTranslations("PublicAssessmentTake")
  const locale = useLocale()
  const [phase, setPhase] = useState<Phase>("loading")
  const [gate, setGate] = useState<PublicTakeErrorCode>("unknown")
  const [take, setTake] = useState<PublicTake | null>(null)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [index, setIndex] = useState(0)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [remainingMs, setRemainingMs] = useState<number | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [requiredError, setRequiredError] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const closeWith = useCallback((code: PublicTakeErrorCode) => {
    setGate(code)
    setPhase("gate")
  }, [])

  const handleError = useCallback(
    (error: unknown) => {
      const code = getPublicTakeErrorCode(error)
      if (CLOSING_CODES.has(code)) {
        closeWith(code)
        return
      }
      setSaveError(t("errors.generic"))
    },
    [closeWith, t],
  )

  useEffect(() => {
    let cancelled = false
    getPublicTake(token)
      .then((data) => {
        if (cancelled) return
        setTake(data)
        setAnswers(data.answers)
        if (data.assignmentStatus === "completed" || data.sessionStatus === "submitted") {
          closeWith("assessment_completed")
          return
        }
        if (data.assignmentStatus === "expired") return closeWith("assessment_expired")
        if (data.assignmentStatus === "cancelled") return closeWith("assessment_cancelled")
        if (data.questions.length === 0) return closeWith("assessment_unavailable")
        if (data.sessionStatus === "in_progress" && data.deadlineAtUtc) {
          const end = Date.parse(data.deadlineAtUtc)
          if (end <= Date.now()) return closeWith("time_up")
          setDeadline(end)
        }
        setPhase("welcome")
      })
      .catch((error: unknown) => {
        if (!cancelled) closeWith(getPublicTakeErrorCode(error))
      })
    return () => {
      cancelled = true
    }
  }, [token, closeWith])

  useEffect(() => {
    if (deadline == null || (phase !== "taking" && phase !== "confirm")) return
    const tick = () => {
      const left = deadline - Date.now()
      setRemainingMs(Math.max(0, left))
      if (left <= 0) closeWith("time_up")
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [deadline, phase, closeWith])

  const questions = take?.questions ?? []
  const current = questions[index]
  const isLast = index >= questions.length - 1
  const isResume = take?.sessionStatus === "in_progress"

  const handleStart = async () => {
    setIsBusy(true)
    setSaveError(null)
    try {
      const session = await startPublicTake(token)
      if (session.deadlineAtUtc) setDeadline(Date.parse(session.deadlineAtUtc))
      const firstUnanswered = questions.findIndex((q) => !isCandidateSafeAnswerComplete(q, answers[q.id]))
      setIndex(firstUnanswered >= 0 ? firstUnanswered : 0)
      setPhase("taking")
    } catch (error) {
      handleError(error)
    } finally {
      setIsBusy(false)
    }
  }

  const handleNext = async () => {
    if (!current) return
    const value = answers[current.id]
    if (!isCandidateSafeAnswerComplete(current, value)) {
      setRequiredError(true)
      return
    }
    setRequiredError(false)
    setSaveError(null)
    setIsBusy(true)
    try {
      await savePublicTakeAnswer(token, current.id, current.kind, value)
      if (isLast) setPhase("confirm")
      else setIndex((i) => i + 1)
    } catch (error) {
      handleError(error)
    } finally {
      setIsBusy(false)
    }
  }

  const handleSubmit = async () => {
    setIsBusy(true)
    setSaveError(null)
    try {
      await submitPublicTake(token)
      setPhase("done")
    } catch (error) {
      handleError(error)
    } finally {
      setIsBusy(false)
    }
  }

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(iso))

  const timer =
    remainingMs != null && (phase === "taking" || phase === "confirm") ? (
      <span
        className="rounded-full bg-muted px-3 py-1 font-sans text-sm font-medium tabular-nums text-foreground"
        aria-label={t("taking.timeLeftAria", { time: formatRemaining(remainingMs) })}
      >
        {formatRemaining(remainingMs)}
      </span>
    ) : null

  if (phase === "loading") {
    return (
      <Chrome>
        <p role="status" className="font-sans text-sm text-muted-foreground">
          {t("loading")}
        </p>
      </Chrome>
    )
  }

  if (phase === "gate") {
    return (
      <Chrome>
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6">
          <h1 className="font-display text-xl font-bold text-foreground">{t(`gate.${gateKey(gate)}.title`)}</h1>
          <p className="font-sans text-sm text-muted-foreground">{t(`gate.${gateKey(gate)}.description`)}</p>
        </section>
      </Chrome>
    )
  }

  if (phase === "done") {
    return (
      <Chrome>
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6">
          <h1 className="font-display text-xl font-bold text-foreground">{t("done.title")}</h1>
          <p className="font-sans text-sm text-muted-foreground">{t("done.description")}</p>
        </section>
      </Chrome>
    )
  }

  if (phase === "welcome" && take) {
    return (
      <Chrome>
        <section className="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
          <div className="flex flex-col gap-2">
            <h1 className="font-display text-2xl font-bold text-foreground">{take.title}</h1>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 font-sans text-sm text-muted-foreground">
              <li>{t("welcome.questions", { count: questions.length })}</li>
              {take.durationMinutes ? <li>{t("welcome.duration", { minutes: take.durationMinutes })}</li> : null}
              {take.expiresAtUtc ? <li>{t("welcome.expires", { date: formatDate(take.expiresAtUtc) })}</li> : null}
            </ul>
          </div>
          {take.instructions ? (
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <h2 className="mb-1 font-sans text-sm font-semibold text-foreground">{t("welcome.instructions")}</h2>
              <p className="whitespace-pre-line font-sans text-sm text-foreground">{take.instructions}</p>
            </div>
          ) : null}
          {take.durationMinutes ? (
            <p className="font-sans text-sm text-muted-foreground">{t("welcome.timerNotice")}</p>
          ) : null}
          {saveError ? (
            <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
          ) : null}
          <div>
            <Button onClick={() => void handleStart()} loading={isBusy} disabled={isBusy} className="min-h-11 px-6">
              {isResume ? t("welcome.resume") : t("welcome.start")}
            </Button>
          </div>
        </section>
      </Chrome>
    )
  }

  if (phase === "confirm") {
    return (
      <Chrome meta={timer}>
        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
          <h1 className="font-display text-xl font-bold text-foreground">{t("confirm.title")}</h1>
          <p className="font-sans text-sm text-muted-foreground">{t("confirm.description")}</p>
          {saveError ? (
            <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setPhase("taking")} disabled={isBusy} className="min-h-11">
              {t("confirm.review")}
            </Button>
            <Button onClick={() => void handleSubmit()} loading={isBusy} disabled={isBusy} className="min-h-11 px-6">
              {t("confirm.submit")}
            </Button>
          </div>
        </section>
      </Chrome>
    )
  }

  if (!current) return null

  return (
    <Chrome meta={timer}>
      <div className="flex flex-col gap-2">
        <p className="font-sans text-sm text-muted-foreground">
          {t("taking.progress", { current: index + 1, total: questions.length })}
        </p>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full bg-vo-purple transition-[width] motion-reduce:transition-none"
            style={{ width: `${Math.round(((index + 1) / questions.length) * 100)}%` }}
          />
        </div>
      </div>
      <CandidateQuestionForm
        question={current}
        value={answers[current.id]}
        onChange={(value) => {
          setRequiredError(false)
          setAnswers((prev) => ({ ...prev, [current.id]: value }))
        }}
        disabled={isBusy}
      />
      {requiredError ? (
        <p role="alert" className="font-sans text-sm text-destructive">{t("taking.required")}</p>
      ) : null}
      {saveError ? (
        <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
      ) : null}
      <div className="flex flex-wrap justify-between gap-3">
        <Button
          variant="outline"
          onClick={() => {
            setRequiredError(false)
            setIndex((i) => Math.max(0, i - 1))
          }}
          disabled={isBusy || index === 0}
          className="min-h-11"
        >
          {t("taking.previous")}
        </Button>
        <Button onClick={() => void handleNext()} loading={isBusy} disabled={isBusy} className="min-h-11 px-6">
          {isLast ? t("taking.finish") : t("taking.next")}
        </Button>
      </div>
    </Chrome>
  )
}

function gateKey(code: PublicTakeErrorCode): string {
  switch (code) {
    case "link_invalid":
    case "assessment_expired":
    case "assessment_completed":
    case "assessment_cancelled":
    case "time_up":
    case "no_attempts_left":
    case "rate_limited":
      return code
    case "application_closed":
    case "vacancy_closed":
    case "candidate_inactive":
      return "process_closed"
    default:
      return "unavailable"
  }
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, "0")
  const ss = String(seconds).padStart(2, "0")
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

function Chrome({ children, meta }: { children: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <ProductBrand layout="inline" tone="onLight" density="topbarMobile" />
          {meta}
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </div>
      </main>
    </div>
  )
}
