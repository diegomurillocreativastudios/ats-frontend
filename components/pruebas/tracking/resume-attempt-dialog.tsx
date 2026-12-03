"use client"

import { useCallback, useEffect, useState } from "react"
import { useTranslations } from "next-intl"

import Modal from "@/components/ui/Modal"
import {
  getAssessmentResumeOptions,
  getAssessmentTrackingApiErrorCode,
  grantAssessmentResume,
} from "@/lib/api/recruiter-assessments-tracking"
import {
  KNOWN_RESUME_REASONS,
  type ResumeGrant,
  type ResumeOptions,
} from "@/lib/pruebas/integrity"

const FIELD =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
const BUTTON =
  "inline-flex h-11 items-center justify-center rounded-md px-4 font-sans text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

interface ResumeAttemptDialogProps {
  assignmentId: string | null
  candidateName: string
  onClose: () => void
  /** Se concedió la reanudación: el seguimiento debe recargarse. */
  onGranted: () => void
}

type Step =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "form"; options: ResumeOptions }
  | { kind: "done"; grant: ResumeGrant }

/** Clamp al rango permitido; vacío o no numérico cae al mínimo. */
export function clampResumeMinutes(raw: string, min: number, max: number): number {
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n)) return min
  return Math.min(Math.max(n, min), max)
}

export function ResumeAttemptDialog({
  assignmentId,
  candidateName,
  onClose,
  onGranted,
}: ResumeAttemptDialogProps) {
  const t = useTranslations("PruebasPortal.tracking.resume")
  const [step, setStep] = useState<Step>({ kind: "loading" })
  const [minutes, setMinutes] = useState("")
  const [sendEmail, setSendEmail] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const loadOptions = useCallback(async (id: string) => {
    setStep({ kind: "loading" })
    try {
      const options = await getAssessmentResumeOptions(id)
      setMinutes(String(options.suggestedMinutes ?? options.maxMinutes))
      setStep({ kind: "form", options })
    } catch {
      setStep({ kind: "error" })
    }
  }, [])

  useEffect(() => {
    if (!assignmentId) return
    setSendEmail(true)
    setSubmitError(null)
    setCopied(false)
    void loadOptions(assignmentId)
  }, [assignmentId, loadOptions])

  const reasonText = (reason: string | null) =>
    reason && KNOWN_RESUME_REASONS.has(reason) ? t(`reasons.${reason}`) : t("reasons.unknown")

  const handleSubmit = async (options: ResumeOptions) => {
    if (!assignmentId) return
    const min = options.suggestedMinutes ?? 1
    setIsSubmitting(true)
    setSubmitError(null)
    try {
      const grant = await grantAssessmentResume(assignmentId, {
        minutes: clampResumeMinutes(minutes, min, options.maxMinutes),
        sendEmail,
      })
      setStep({ kind: "done", grant })
      onGranted()
    } catch (error) {
      if (getAssessmentTrackingApiErrorCode(error) === "resume_not_allowed") {
        // Otra persona ya la concedió u otra condición cambió: se muestra el motivo vigente.
        await loadOptions(assignmentId)
      } else {
        setSubmitError(t("errors.generic"))
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const options = step.kind === "form" ? step.options : null
  const min = options?.suggestedMinutes ?? 1

  return (
    <Modal
      isOpen={assignmentId !== null}
      onClose={onClose}
      title={t("title")}
      description={candidateName}
      size="md"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className={`${BUTTON} border border-border bg-background text-foreground hover:bg-muted`}
          >
            {step.kind === "done" ? t("close") : t("cancel")}
          </button>
          {options ? (
            <button
              type="button"
              data-testid="resume-confirm"
              disabled={!options.canResume || isSubmitting}
              onClick={() => void handleSubmit(options)}
              className={`${BUTTON} bg-vo-purple text-white`}
            >
              {t("confirm")}
            </button>
          ) : null}
        </div>
      }
    >
      {step.kind === "loading" ? (
        <p role="status" className="font-sans text-sm text-muted-foreground">
          {t("loading")}
        </p>
      ) : null}

      {step.kind === "error" ? (
        <div className="flex flex-col gap-3">
          <p role="alert" className="font-sans text-sm text-destructive">
            {t("errors.load")}
          </p>
          <button
            type="button"
            onClick={() => assignmentId && void loadOptions(assignmentId)}
            className={`${BUTTON} w-fit border border-border bg-background text-foreground hover:bg-muted`}
          >
            {t("retry")}
          </button>
        </div>
      ) : null}

      {options ? (
        <div className="flex flex-col gap-4">
          <p className="font-sans text-sm text-foreground">
            {t("pending", { pending: options.pendingQuestions, total: options.totalQuestions })}
          </p>
          {!options.canResume ? (
            <p
              role="alert"
              data-testid="resume-blocked"
              className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 font-sans text-sm text-orange-950"
            >
              {reasonText(options.reason)}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="resume-minutes" className="font-sans text-sm font-medium text-foreground">
              {t("minutes")}
            </label>
            <input
              id="resume-minutes"
              data-testid="resume-minutes"
              type="number"
              inputMode="numeric"
              min={min}
              max={options.maxMinutes}
              value={minutes}
              disabled={!options.canResume || isSubmitting}
              onChange={(event) => setMinutes(event.target.value)}
              aria-describedby="resume-minutes-help"
              className={FIELD}
            />
            <p id="resume-minutes-help" className="font-sans text-xs text-muted-foreground">
              {t("minutesHelp", {
                suggested: options.suggestedMinutes ?? min,
                duration: options.durationMinutes ?? options.maxMinutes,
              })}
            </p>
          </div>
          <label className="flex min-h-11 items-center gap-2 font-sans text-sm text-foreground">
            <input
              type="checkbox"
              data-testid="resume-send-email"
              checked={sendEmail}
              disabled={!options.canResume || isSubmitting}
              onChange={(event) => setSendEmail(event.target.checked)}
              className="size-4"
            />
            {t("sendEmail")}
          </label>
          {submitError ? (
            <p role="alert" className="font-sans text-sm text-destructive">
              {submitError}
            </p>
          ) : null}
        </div>
      ) : null}

      {step.kind === "done" ? (
        <div className="flex flex-col gap-3" data-testid="resume-done">
          <p role="status" className="font-sans text-sm text-foreground">
            {step.grant.emailRequested ? t("done.emailed") : t("done.noEmail")}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              readOnly
              aria-label={t("done.linkLabel")}
              value={step.grant.takeUrl}
              onFocus={(event) => event.currentTarget.select()}
              className={FIELD}
            />
            <button
              type="button"
              data-testid="resume-copy"
              onClick={() => void handleCopy(step.grant.takeUrl)}
              className={`${BUTTON} shrink-0 border border-border bg-background text-foreground hover:bg-muted`}
            >
              {copied ? t("done.copied") : t("done.copy")}
            </button>
          </div>
          <p className="font-sans text-xs text-muted-foreground">{t("done.oldLink")}</p>
        </div>
      ) : null}
    </Modal>
  )
}
