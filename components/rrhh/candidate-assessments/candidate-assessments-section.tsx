"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { CheckCircle2, ClipboardList } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import Link from "next/link"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import { getCandidateApplicationHistory } from "@/lib/api/candidate-application-history"
import {
  fetchAssessmentOptions,
  getSendErrorCode,
  regenerateAssignmentAccessLink,
  sendStageAssessment,
  type AssessmentOption,
  type AssessmentPrompt,
} from "@/lib/api/recruiter-assessment-stage-send"
import {
  cancelAssessmentAssignment,
  retryAssessmentAssignment,
} from "@/lib/api/recruiter-assessments-tracking"
import { authorizeAssessmentRetry } from "@/lib/api/recruiter-assessment-authorize-retry"
import { InvitationDeliveryBadge } from "@/components/pruebas/shared/invitation-delivery-badge"
import { InvitationLanguageSelect } from "@/components/rrhh/assessment-stage/invitation-language-select"
import {
  DEFAULT_INVITATION_LANGUAGE,
  type InvitationLanguage,
} from "@/lib/pruebas/invitation-delivery"

/**
 * T2848 · sección Pruebas de la ficha del candidato.
 * Las filas muestran solo lo que manda el backend (`action` y `availableActions`).
 */

interface ApplicationGroup {
  applicationId: string
  vacancyTitle: string
  appliedAt: string
  options: AssessmentOption[]
}

type ConfirmKind = "send" | "resend" | "resendWithExpiry" | "cancel" | "retry" | "copyLink"

interface ConfirmState {
  kind: ConfirmKind
  applicationId: string
  option: AssessmentOption
}

const KNOWN_REASONS = new Set([
  "stage_not_evaluation",
  "application_closed",
  "vacancy_closed",
  "already_completed",
  "timed_out",
  "action_not_allowed",
  "duplicate_assignment",
  "link_inactive",
  "test_not_published",
])
const FIELD_ERROR_CODES = new Set(["invalid_expires_at", "expires_at_required"])

function httpStatus(err: unknown): number | null {
  const s = (err as { status?: unknown } | null)?.status
  return typeof s === "number" ? s : null
}

function isNotFound(err: unknown): boolean {
  return httpStatus(err) === 404
}

/** `code` del contrato si aplica; 5xx o sin `code` → null (mensaje genérico). */
function contractCode(err: unknown): string | null {
  const status = httpStatus(err)
  if (status != null && status >= 500) return null
  return getSendErrorCode(err)
}

/** `datetime-local` (hora del navegador) → ISO UTC. */
function localInputToUtcIso(value: string): string | undefined {
  if (!value) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

function typeKey(testType: string): "technical" | "psychometric" | "unknown" {
  const v = testType.toLowerCase()
  if (v === "technical") return "technical"
  if (v === "psychometric") return "psychometric"
  return "unknown"
}

const SEND_KINDS: ReadonlySet<ConfirmKind> = new Set<ConfirmKind>(["send", "resend", "resendWithExpiry"])
const isSendKind = (kind: ConfirmKind) => SEND_KINDS.has(kind)

const rowKey = (applicationId: string, linkId: string) => `${applicationId}:${linkId}`

function sortGroups(groups: ApplicationGroup[]): ApplicationGroup[] {
  return [...groups].sort((a, b) => {
    const diff = Date.parse(b.appliedAt) - Date.parse(a.appliedAt)
    if (Number.isFinite(diff) && diff !== 0) return diff
    return b.applicationId.localeCompare(a.applicationId)
  })
}

async function loadOptions(applicationId: string): Promise<AssessmentPrompt | null> {
  try {
    return await fetchAssessmentOptions(applicationId)
  } catch (err) {
    // CA-2: vacante borrada o sin acceso → se omite esa postulación.
    if (isNotFound(err)) return null
    throw err
  }
}

export function CandidateAssessmentsSection({ candidateId }: { candidateId: string }) {
  const t = useTranslations("RecruiterPortal.candidateAssessments")
  const locale = useLocale()
  const [status, setStatus] = useState<"loading" | "error" | "ready">("loading")
  const [groups, setGroups] = useState<ApplicationGroup[]>([])
  const [busyRow, setBusyRow] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  const [manualLinks, setManualLinks] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const lastConfirm = useRef<ConfirmState | null>(null)
  if (confirm) lastConfirm.current = confirm
  const [expiryValue, setExpiryValue] = useState("")
  /** T2850 CA-2: idioma del correo al enviar o reenviar. */
  const [language, setLanguage] = useState<InvitationLanguage>(DEFAULT_INVITATION_LANGUAGE)
  const [dialogError, setDialogError] = useState<{ message: string; field: boolean } | null>(null)

  const load = useCallback(async () => {
    setStatus("loading")
    try {
      const history = await getCandidateApplicationHistory(candidateId)
      const prompts = await Promise.all(
        history.map(async (h) => ({ h, prompt: await loadOptions(h.applicationId) })),
      )
      const next = prompts.flatMap(({ h, prompt }): ApplicationGroup[] =>
        prompt && prompt.options.length > 0
          ? [{
              applicationId: h.applicationId,
              vacancyTitle: h.vacancyTitle,
              appliedAt: h.appliedAt,
              options: prompt.options,
            }]
          : [],
      )
      setGroups(sortGroups(next))
      setStatus("ready")
    } catch {
      setStatus("error")
    }
  }, [candidateId])

  useEffect(() => {
    void load()
  }, [load])

  /** Recarga solo la postulación afectada; si falla, la fila queda como estaba. */
  const reloadApplication = useCallback(async (applicationId: string) => {
    try {
      const prompt = await loadOptions(applicationId)
      setGroups((prev) =>
        prev.flatMap((g) => {
          if (g.applicationId !== applicationId) return [g]
          return prompt && prompt.options.length > 0 ? [{ ...g, options: prompt.options }] : []
        }),
      )
    } catch {
      // Se conserva la fila; la próxima carga completa la corrige.
    }
  }, [])

  const setRowError = useCallback((key: string, message: string | null) => {
    setRowErrors((prev) => {
      const next = { ...prev }
      if (message) next[key] = message
      else delete next[key]
      return next
    })
  }, [])

  const errorMessage = useCallback(
    (err: unknown) => {
      const code = contractCode(err)
      return code && t.has(`errors.${code}`) ? t(`errors.${code}`) : t("errors.generic")
    },
    [t],
  )

  /** Envuelve una acción de fila: bloquea la fila, limpia mensajes y recarga al terminar bien. */
  const runRowAction = useCallback(
    async (
      applicationId: string,
      option: AssessmentOption,
      action: () => Promise<string | null>,
      onError: (err: unknown) => void,
    ) => {
      const key = rowKey(applicationId, option.linkId)
      setBusyRow(key)
      setRowError(key, null)
      setNotice(null)
      try {
        const message = await action()
        if (message) setNotice(message)
        await reloadApplication(applicationId)
        return true
      } catch (err) {
        onError(err)
        return false
      } finally {
        setBusyRow(null)
      }
    },
    [reloadApplication, setRowError],
  )

  const openConfirm = (kind: ConfirmKind, applicationId: string, option: AssessmentOption) => {
    setExpiryValue("")
    setLanguage(DEFAULT_INVITATION_LANGUAGE)
    setDialogError(null)
    setConfirm({ kind, applicationId, option })
  }

  const closeConfirm = () => {
    if (busyRow) return
    setConfirm(null)
    setDialogError(null)
  }

  const copyLink = async (applicationId: string, option: AssessmentOption) => {
    const key = rowKey(applicationId, option.linkId)
    const assignmentId = option.assignmentId
    if (!assignmentId) return
    setManualLinks((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    await runRowAction(
      applicationId,
      option,
      async () => {
        const res = await regenerateAssignmentAccessLink(assignmentId)
        if (!res.takeUrl) throw new Error("take_url_missing")
        const url = res.takeUrl
        try {
          await navigator.clipboard.writeText(url)
          return t("notices.copied")
        } catch {
          // CA-9: portapapeles denegado → campo seleccionable.
          setManualLinks((prev) => ({ ...prev, [key]: url }))
          return null
        }
      },
      (err) =>
        setRowError(
          key,
          err instanceof Error && err.message === "take_url_missing"
            ? t("errors.takeUrlMissing")
            : errorMessage(err),
        ),
    )
  }

  const onConfirm = async () => {
    if (!confirm) return
    const { kind, applicationId, option } = confirm
    const key = rowKey(applicationId, option.linkId)

    if (kind === "resendWithExpiry") {
      const expiresAtUtc = localInputToUtcIso(expiryValue)
      if (!expiresAtUtc) {
        setDialogError({ message: t("errors.expires_at_required"), field: true })
        return
      }
      setDialogError(null)
      const ok = await runRowAction(
        applicationId,
        option,
        async () => {
          await sendStageAssessment(applicationId, option.linkId, expiresAtUtc, language)
          return t("notices.resent")
        },
        (err) => {
          const code = contractCode(err)
          setDialogError({
            message: errorMessage(err),
            field: code != null && FIELD_ERROR_CODES.has(code),
          })
        },
      )
      if (ok) setConfirm(null)
      return
    }

    setConfirm(null)
    const onError = (err: unknown) => setRowError(key, errorMessage(err))
    switch (kind) {
      case "send":
      case "resend":
        await runRowAction(applicationId, option, async () => {
          await sendStageAssessment(applicationId, option.linkId, undefined, language)
          return t(kind === "send" ? "notices.sent" : "notices.resent")
        }, onError)
        return
      case "cancel":
        if (!option.assignmentId) return
        await runRowAction(applicationId, option, async () => {
          await cancelAssessmentAssignment(option.assignmentId!)
          return t("notices.cancelled")
        }, onError)
        return
      case "retry":
        if (!option.assignmentId) return
        await runRowAction(applicationId, option, async () => {
          await retryAssessmentAssignment(option.assignmentId!)
          return t("notices.retried")
        }, onError)
        return
      case "copyLink":
        await copyLink(applicationId, option)
        return
    }
  }

  const authorizeRetry = async (applicationId: string, option: AssessmentOption) => {
    const assignmentId = option.assignmentId
    if (!assignmentId) return
    const key = rowKey(applicationId, option.linkId)
    await runRowAction(
      applicationId,
      option,
      async () => {
        await authorizeAssessmentRetry(assignmentId)
        return t("notices.authorized")
      },
      (err) => {
        const s = httpStatus(err)
        setRowError(
          key,
          s != null && s >= 500 ? t("errors.generic") : t("errors.authorizeRetryFailed"),
        )
      },
    )
  }

  const fmtDate = (iso: string | null) => {
    if (!iso) return null
    const ms = Date.parse(iso)
    if (!Number.isFinite(ms)) return null
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(ms),
    )
  }
  const fmtDay = (iso: string) => {
    const ms = Date.parse(iso)
    return Number.isFinite(ms)
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(ms))
      : iso
  }

  const primaryLabel = (o: AssessmentOption) =>
    o.action === "send"
      ? t("actions.send")
      : o.action === "resend_with_expiry"
        ? t("actions.resendWithExpiry")
        : t("actions.resend")

  const primaryKind = (o: AssessmentOption): ConfirmKind =>
    o.action === "send" ? "send" : o.action === "resend_with_expiry" ? "resendWithExpiry" : "resend"

  const shown = confirm ?? lastConfirm.current
  const dialogBusy =
    confirm != null && busyRow === rowKey(confirm.applicationId, confirm.option.linkId)

  const actionButtonClass = "min-h-11 w-full px-4 py-2.5 sm:w-auto"

  let body: ReactNode
  if (status === "loading") {
    body = (
      <div
        data-testid="candidate-assessments-skeleton"
        aria-busy="true"
        aria-label={t("loading")}
        className="space-y-3"
      >
        {[0, 1].map((i) => (
          <div key={i} className="animate-pulse rounded-xl border border-border p-4">
            <div className="h-4 w-1/3 rounded bg-muted" />
            <div className="mt-3 h-3 w-2/3 rounded bg-muted" />
            <div className="mt-2 h-3 w-1/2 rounded bg-muted" />
          </div>
        ))}
      </div>
    )
  } else if (status === "error") {
    body = (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-muted/30 p-4">
        <p className="font-sans text-sm text-foreground">{t("loadError")}</p>
        <Button type="button" variant="outline" className="min-h-11 px-4 py-2.5" onClick={() => void load()}>
          {t("retry")}
        </Button>
      </div>
    )
  } else if (groups.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
        <ClipboardList className="h-6 w-6 text-muted-foreground" aria-hidden />
        <p className="max-w-md font-sans text-sm text-muted-foreground">{t("empty")}</p>
      </div>
    )
  } else {
    body = (
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.applicationId} aria-labelledby={`ca-vac-${g.applicationId}`} className="min-w-0">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id={`ca-vac-${g.applicationId}`} className="min-w-0 break-words font-sans text-base font-semibold text-foreground">
                {g.vacancyTitle}
              </h3>
              <span className="font-sans text-xs text-muted-foreground">
                {t("appliedAt", { date: fmtDay(g.appliedAt) })}
              </span>
            </div>
            <ul className="space-y-3">
              {g.options.map((o) => {
                const key = rowKey(g.applicationId, o.linkId)
                const busy = busyRow === key
                const locked = busyRow !== null
                const actions = new Set(o.availableActions)
                const expires = fmtDate(o.expiresAtUtc)
                const cancelled = fmtDate(o.cancelledAtUtc)
                const showAttempts =
                  o.state !== "not_sent" && o.attemptsUsed != null && o.allowedAttempts != null
                const reasonText =
                  o.action === "none" && o.reason
                    ? t(`reasons.${KNOWN_REASONS.has(o.reason) ? o.reason : "unknown"}`)
                    : null
                const manual = manualLinks[key]
                return (
                  <li
                    key={o.linkId}
                    aria-label={o.testTitle}
                    aria-busy={busy || undefined}
                    className="min-w-0 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p className="min-w-0 break-words font-sans text-sm font-semibold text-foreground">
                        {o.testTitle}
                      </p>
                      <span className="inline-flex rounded-full border border-border bg-muted/40 px-2 py-0.5 font-sans text-xs text-muted-foreground">
                        {t(`types.${typeKey(o.testType)}`)}
                      </span>
                      <span className="inline-flex rounded-full border border-vo-purple/30 bg-vo-purple/5 px-2 py-0.5 font-sans text-xs font-medium text-foreground">
                        {t(`states.${o.state}`)}
                      </span>
                      <InvitationDeliveryBadge invitation={o.invitation} />
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-sans text-xs text-muted-foreground">
                      {expires ? <span>{t("expiresAt", { date: expires })}</span> : null}
                      {showAttempts ? (
                        <span>{t("attempts", { used: o.attemptsUsed!, allowed: o.allowedAttempts! })}</span>
                      ) : null}
                      {cancelled ? <span>{t("cancelledAt", { date: cancelled })}</span> : null}
                    </div>
                    {reasonText ? (
                      <p className="mt-2 font-sans text-sm text-muted-foreground">{reasonText}</p>
                    ) : null}
                    <div
                      role="group"
                      aria-label={t("actionsAria", { test: o.testTitle })}
                      className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap"
                    >
                      {o.action !== "none" ? (
                        <Button
                          type="button"
                          className={actionButtonClass}
                          disabled={locked}
                          loading={busy}
                          onClick={() => openConfirm(primaryKind(o), g.applicationId, o)}
                        >
                          {primaryLabel(o)}
                        </Button>
                      ) : null}
                      {actions.has("view_result") && o.assignmentId ? (
                        <Link
                          href={`${PRUEBAS_HOME_HREF}/resultados/${o.assignmentId}`}
                          className={`inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 glass-button text-foreground focus-visible:ring-vo-purple ${actionButtonClass}`}
                        >
                          {t("actions.viewResult")}
                        </Link>
                      ) : null}
                      {actions.has("copy_link") && o.assignmentId ? (
                        <Button
                          type="button"
                          variant="outline"
                          className={actionButtonClass}
                          disabled={locked}
                          onClick={() => openConfirm("copyLink", g.applicationId, o)}
                        >
                          {t("actions.copyLink")}
                        </Button>
                      ) : null}
                      {actions.has("authorize_retry") && o.assignmentId ? (
                        <Button
                          type="button"
                          variant="outline"
                          className={actionButtonClass}
                          disabled={locked}
                          onClick={() => void authorizeRetry(g.applicationId, o)}
                        >
                          {t("actions.authorizeRetry")}
                        </Button>
                      ) : null}
                      {actions.has("retry") && o.assignmentId ? (
                        <Button
                          type="button"
                          variant="outline"
                          className={actionButtonClass}
                          disabled={locked}
                          onClick={() => openConfirm("retry", g.applicationId, o)}
                        >
                          {t("actions.retry")}
                        </Button>
                      ) : null}
                      {actions.has("cancel") && o.assignmentId ? (
                        <Button
                          type="button"
                          variant="ghost"
                          className={`${actionButtonClass} text-destructive hover:bg-destructive/10`}
                          disabled={locked}
                          onClick={() => openConfirm("cancel", g.applicationId, o)}
                        >
                          {t("actions.cancel")}
                        </Button>
                      ) : null}
                    </div>
                    {manual ? (
                      <div className="mt-3 min-w-0">
                        <label htmlFor={`ca-link-${key}`} className="block font-sans text-xs font-medium text-foreground">
                          {t("manualCopyLabel")}
                        </label>
                        <input
                          id={`ca-link-${key}`}
                          type="text"
                          readOnly
                          value={manual}
                          onFocus={(e) => e.currentTarget.select()}
                          className="mt-1 block w-full min-w-0 rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"
                        />
                        <p className="mt-1 font-sans text-xs text-muted-foreground">{t("manualCopyHint")}</p>
                      </div>
                    ) : null}
                    {rowErrors[key] ? (
                      <p role="alert" className="mt-2 font-sans text-sm text-destructive">
                        {rowErrors[key]}
                      </p>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    )
  }

  const confirmTexts = shown ? (t.raw(`confirm.${shown.kind}`) as Record<string, string>) : null

  return (
    <section
      aria-labelledby="candidate-assessments-title"
      className="mt-6 min-w-0 rounded-xl border border-border bg-card p-4 md:p-6"
    >
      <h2 id="candidate-assessments-title" className="font-sans text-lg font-semibold text-foreground">
        {t("title")}
      </h2>
      <p className="mb-4 mt-1 font-sans text-sm text-muted-foreground">{t("description")}</p>
      {notice ? (
        <p role="status" className="mb-4 flex items-start gap-1.5 font-sans text-sm font-medium text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {notice}
        </p>
      ) : null}
      {body}

      <Modal
        isOpen={confirm != null}
        onClose={closeConfirm}
        title={shown && confirmTexts ? t(`confirm.${shown.kind}.title`, { test: shown.option.testTitle }) : ""}
        size="md"
        closeOnOverlayClick={!dialogBusy}
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="min-h-11 px-4 py-2.5" onClick={closeConfirm} disabled={dialogBusy}>
              {t("confirm.back")}
            </Button>
            <Button
              type="button"
              className="min-h-11 px-4 py-2.5"
              onClick={() => void onConfirm()}
              loading={dialogBusy}
              disabled={shown?.kind === "resendWithExpiry" && !expiryValue}
            >
              {confirmTexts?.confirm ?? ""}
            </Button>
          </div>
        }
      >
        {shown && confirmTexts ? (
          <div className="space-y-3">
            <p className="font-sans text-sm text-foreground">{confirmTexts.body}</p>
            {isSendKind(shown.kind) ? (
              <InvitationLanguageSelect id="ca-language" value={language} onChange={setLanguage} />
            ) : null}
            {shown.kind === "resendWithExpiry" ? (
              <div>
                <label htmlFor="ca-expiry" className="block font-sans text-sm font-medium text-foreground">
                  {confirmTexts.dateLabel}
                </label>
                <input
                  id="ca-expiry"
                  type="datetime-local"
                  required
                  value={expiryValue}
                  aria-invalid={dialogError?.field ? true : undefined}
                  aria-describedby={dialogError ? "ca-expiry-error" : undefined}
                  onChange={(e) => {
                    setExpiryValue(e.target.value)
                    setDialogError(null)
                  }}
                  className="mt-1 block min-h-11 w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm"
                />
              </div>
            ) : null}
            {dialogError ? (
              <p id="ca-expiry-error" role="alert" className="font-sans text-sm text-destructive">
                {dialogError.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

    </section>
  )
}
