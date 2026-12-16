"use client"

import { useCallback, useState } from "react"
import { CheckCircle2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { InvitationDeliveryBadge } from "@/components/pruebas/shared/invitation-delivery-badge"
import { ResumeAttemptDialog } from "@/components/pruebas/tracking/resume-attempt-dialog"
import { InvitationLanguageSelect } from "@/components/rrhh/assessment-stage/invitation-language-select"
import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import {
  fetchAssessmentOptions,
  getSendErrorCode,
  regenerateAssignmentAccessLink,
  sendStageAssessment,
  type AssessmentOption,
  type AssessmentPrompt,
} from "@/lib/api/recruiter-assessment-stage-send"
import { KNOWN_RESUME_REASONS } from "@/lib/pruebas/integrity"
import {
  DEFAULT_INVITATION_LANGUAGE,
  type InvitationLanguage,
} from "@/lib/pruebas/invitation-delivery"
import { buildApplicationSuitePath } from "@/lib/rrhh/application-suite-path"
import { currentRelativeUrl } from "@/lib/navigation/return-to"

/**
 * Una prueba terminada con asignación tiene resultado que mostrar. Un intento vencido que el
 * back aún no cerró sigue en `timed_out`, pero igual se califica con lo respondido (T2799):
 * se usa `lastAttemptTimedOut` y no solo `state`.
 */
function hasResults(o: AssessmentOption): boolean {
  return (o.state === "completed" || o.lastAttemptTimedOut) && o.assignmentId !== null
}

function canRegenerate(o: AssessmentOption): boolean {
  return (o.state === "pending" || o.state === "in_progress") && o.assignmentId !== null
}

/** `datetime-local` (hora del usuario) → ISO UTC. */
function localInputToUtcIso(value: string): string | undefined {
  if (!value) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

function isForTargetStage(option: AssessmentOption, targetStageId: string | null): boolean {
  return targetStageId !== null && option.effectiveAutoAssignStage?.id === targetStageId
}

/** Pruebas de la etapa destino primero; el resto conserva el orden del backend. */
function sortOptionsForStage(
  options: readonly AssessmentOption[],
  targetStageId: string | null,
): AssessmentOption[] {
  if (targetStageId === null) return [...options]
  return [
    ...options.filter((o) => isForTargetStage(o, targetStageId)),
    ...options.filter((o) => !isForTargetStage(o, targetStageId)),
  ]
}

export function AssessmentStageSendDialog({
  prompt: initial,
  onClose,
  vacancyId = null,
  candidateProfileId = null,
  targetStageId = null,
}: {
  prompt: AssessmentPrompt
  onClose: () => void
  /** Para enlazar "Ver resultados" a la suite; sin ellos el enlace no se muestra. */
  vacancyId?: string | null
  candidateProfileId?: string | null
  /** Etapa destino del movimiento: sus pruebas (etapa efectiva = esta) se destacan y van primero. */
  targetStageId?: string | null
}) {
  const t = useTranslations("RecruiterPortal.assessmentStageSend")
  const tResume = useTranslations("PruebasPortal.tracking.resume")
  const locale = useLocale()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const suiteReturnTo = currentRelativeUrl(pathname ?? "", searchParams)
  const [prompt, setPrompt] = useState(initial)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dates, setDates] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [links, setLinks] = useState<
    Record<string, { url: string; expires: string | null }>
  >({})
  const [copied, setCopied] = useState<string | null>(null)
  const [notices, setNotices] = useState<Record<string, "sent" | "resent">>({})
  /** T2799: asignación para la que se está permitiendo retomar. */
  const [resumeFor, setResumeFor] = useState<AssessmentOption | null>(null)
  /** T2850 CA-2: idioma del correo para enviar y reenviar. */
  const [language, setLanguage] = useState<InvitationLanguage>(DEFAULT_INVITATION_LANGUAGE)

  const setError = useCallback((id: string, msg: string | null) => {
    setErrors((p) => {
      const n = { ...p }
      if (msg) n[id] = msg
      else delete n[id]
      return n
    })
  }, [])

  const act = useCallback(
    async (opt: AssessmentOption) => {
      let expiresAtUtc: string | undefined
      if (opt.action === "resend_with_expiry") {
        expiresAtUtc = localInputToUtcIso(dates[opt.linkId] ?? "")
        if (!expiresAtUtc) {
          setError(opt.linkId, t("errors.expires_at_required"))
          return
        }
      }
      setBusyId(opt.linkId)
      setError(opt.linkId, null)
      setNotices((p) => {
        const n = { ...p }
        delete n[opt.linkId]
        return n
      })
      try {
        const res = await sendStageAssessment(
          prompt.applicationId,
          opt.linkId,
          expiresAtUtc,
          language,
        )
        if (res.takeUrl) {
          const url = res.takeUrl
          setLinks((p) => ({
            ...p,
            [opt.linkId]: { url, expires: res.expiresAtUtc },
          }))
          setCopied(null)
        }
        setNotices((p) => ({
          ...p,
          [opt.linkId]: opt.action === "send" ? "sent" : "resent",
        }))
        const fresh = await fetchAssessmentOptions(prompt.applicationId)
        if (fresh) setPrompt(fresh)
      } catch (err) {
        const code = getSendErrorCode(err)
        setError(opt.linkId, code ? t(`errors.${code}`) : t("errors.generic"))
      } finally {
        setBusyId(null)
      }
    },
    [dates, language, prompt.applicationId, setError, t],
  )

  const copy = async (linkId: string) => {
    const url = links[linkId]?.url
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(linkId)
    } catch {
      setError(linkId, t("errors.copyFailed"))
    }
  }

  const regenerate = async (opt: AssessmentOption) => {
    if (!opt.assignmentId) return
    setBusyId(opt.linkId)
    setError(opt.linkId, null)
    try {
      const res = await regenerateAssignmentAccessLink(opt.assignmentId)
      if (!res.takeUrl) throw new Error("no url")
      const url = res.takeUrl
      setLinks((p) => ({ ...p, [opt.linkId]: { url, expires: opt.expiresAtUtc } }))
      setCopied(null)
    } catch (err) {
      const code = getSendErrorCode(err)
      setError(opt.linkId, code ? t(`errors.${code}`) : t("errors.generic"))
    } finally {
      setBusyId(null)
    }
  }

  /** T2799: tras conceder, llega `canResume: false` y `resume_pending`. */
  const refreshOptions = useCallback(async () => {
    try {
      const fresh = await fetchAssessmentOptions(prompt.applicationId)
      if (fresh) setPrompt(fresh)
    } catch {
      // El diálogo de reanudación ya mostró el resultado; la lista se actualiza al reabrir.
    }
  }, [prompt.applicationId])

  const resumeBlockedText = (o: AssessmentOption) => {
    if (o.resumeReason === "resume_pending") return t("resumePending")
    return o.resumeReason && KNOWN_RESUME_REASONS.has(o.resumeReason)
      ? tResume(`reasons.${o.resumeReason}`)
      : tResume("reasons.unknown")
  }

  const fmt = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso))

  const actionLabel = (o: AssessmentOption) =>
    o.action === "send"
      ? t("actions.send")
      : o.action === "resend_with_expiry"
        ? t("actions.resendWithExpiry")
        : o.state === "in_progress"
          ? t("actions.resendLink")
          : t("actions.resend")

  const warning = (o: AssessmentOption) =>
    o.action === "resend" && o.state === "pending"
      ? t("warnings.pending")
      : o.action === "resend" && o.state === "in_progress"
        ? t("warnings.inProgress")
        : null

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("title", { name: prompt.candidateName })}
      size="lg"
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          {t("notNow")}
        </Button>
      }
    >
      <p className="mb-4 text-sm text-muted-foreground">{t("description")}</p>
      {prompt.options.some((o) => o.action !== "none") ? (
        <div className="mb-4">
          <InvitationLanguageSelect
            id="stage-send-language"
            value={language}
            onChange={setLanguage}
            disabled={busyId !== null}
          />
        </div>
      ) : null}
      <ul className="space-y-3">
        {sortOptionsForStage(prompt.options, targetStageId).map((o) => {
          const link = links[o.linkId]
          const warn = warning(o)
          const busy = busyId === o.linkId
          return (
            <li key={o.linkId} className="rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{o.testTitle}</p>
                  <p className="text-sm text-muted-foreground">
                    {t(`states.${o.state}`)}
                    {o.autoAssigned ? ` · ${t("autoAssigned")}` : ""}
                  </p>
                  {isForTargetStage(o, targetStageId) ? (
                    <span
                      data-testid="stage-target-badge"
                      className="mt-1 inline-flex w-fit items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900"
                    >
                      {t("forThisStage")}
                    </span>
                  ) : null}
                  <InvitationDeliveryBadge invitation={o.invitation} className="mt-1" />
                  {o.lastAttemptTimedOut ? (
                    <span
                      data-testid="stage-timed-out-badge"
                      className="mt-1 inline-flex w-fit items-center rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-900"
                    >
                      {o.resumeReason === "no_pending_questions" ? t("autoSubmitted") : t("timedOut")}
                    </span>
                  ) : null}
                </div>
                {o.action !== "none" ? (
                  <Button
                    type="button"
                    onClick={() => void act(o)}
                    disabled={busy}
                    loading={busy}
                  >
                    {actionLabel(o)}
                  </Button>
                ) : null}
                {hasResults(o) && o.assignmentId && vacancyId && candidateProfileId ? (
                  <Link
                    href={buildApplicationSuitePath(vacancyId, candidateProfileId, prompt.applicationId, o.assignmentId, suiteReturnTo)}
                    aria-label={t("viewResultsAria", { test: o.testTitle })}
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                  >
                    {t("viewResults")}
                  </Link>
                ) : null}
                {o.canResume && o.assignmentId ? (
                  <Button
                    type="button"
                    variant="outline"
                    data-testid="stage-allow-resume"
                    aria-label={t("allowResumeAria", { test: o.testTitle })}
                    onClick={() => setResumeFor(o)}
                  >
                    {t("allowResume")}
                  </Button>
                ) : null}
              </div>
              {o.lastAttemptTimedOut && !o.canResume && o.resumeReason !== "no_pending_questions" ? (
                <p
                  data-testid="stage-resume-blocked"
                  className="mt-2 text-sm text-muted-foreground"
                >
                  {resumeBlockedText(o)}
                </p>
              ) : null}
              {warn ? (
                <p className="mt-2 text-xs text-muted-foreground">{warn}</p>
              ) : null}
              {o.action === "resend_with_expiry" ? (
                <label className="mt-2 block text-sm">
                  {t("newExpiry")}
                  <input
                    type="datetime-local"
                    required
                    className="mt-1 block rounded-md border border-border bg-background px-2 py-1"
                    value={dates[o.linkId] ?? ""}
                    onChange={(e) =>
                      setDates((p) => ({ ...p, [o.linkId]: e.target.value }))
                    }
                  />
                </label>
              ) : null}
              {notices[o.linkId] ? (
                <p
                  role="status"
                  className="mt-2 flex items-start gap-1.5 text-sm font-medium text-emerald-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {t(`notices.${notices[o.linkId]}`, { name: prompt.candidateName })}
                </p>
              ) : null}
              {errors[o.linkId] ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {errors[o.linkId]}
                </p>
              ) : null}
              {!link && canRegenerate(o) ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void regenerate(o)}
                    disabled={busy}
                  >
                    {t("regenerateLink")}
                  </Button>
                  <span className="text-xs text-muted-foreground">{t("regenerateWarning")}</span>
                </div>
              ) : null}
              {link ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void copy(o.linkId)}
                  >
                    {copied === o.linkId ? t("copied") : t("copyLink")}
                  </Button>
                  {link.expires ? (
                    <span className="text-muted-foreground">
                      {t("expiresAt", { date: fmt(link.expires) })}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
      <ResumeAttemptDialog
        assignmentId={resumeFor?.assignmentId ?? null}
        candidateName={prompt.candidateName}
        onClose={() => setResumeFor(null)}
        onGranted={() => void refreshOptions()}
      />
    </Modal>
  )
}
