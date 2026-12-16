"use client"

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import {
  assignAssessmentToStage,
  fetchEligibleCandidates,
  getSendErrorCode,
  setVacancyAssessmentAutoAssign,
  type AssignStageResult,
  type AutoAssignInput,
  type AutoAssignStageRef,
  type EligibleCandidates,
} from "@/lib/api/recruiter-assessment-stage-send"

import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import { autoAssignErrorKey } from "@/lib/pruebas/auto-assign-stage"
import { AutoAssignStageControl } from "./auto-assign-stage-control"

const NS = "RecruiterPortal.assessmentStageSend"

/** Envío automático (apagado por defecto) y etapa de envío para una prueba vinculada. */
export function AutoAssignToggle({
  vacancyId,
  linkId,
  initial,
  stages,
  disabled = false,
}: {
  vacancyId: string
  linkId: string
  initial: {
    autoAssign: boolean
    autoAssignStageId: string | null
    effectiveAutoAssignStage: AutoAssignStageRef | null
  }
  stages: readonly RecruiterStageOption[]
  disabled?: boolean
}) {
  const t = useTranslations("RecruiterPortal.autoAssignStage")
  const [value, setValue] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (input: AutoAssignInput) => {
    const previous = value
    setValue({
      ...value,
      autoAssign: input.autoAssign,
      autoAssignStageId: input.stageId === undefined ? value.autoAssignStageId : input.stageId,
    })
    setSaving(true)
    setError(null)
    try {
      const res = await setVacancyAssessmentAutoAssign(vacancyId, linkId, input)
      setValue({
        autoAssign: res.autoAssign,
        autoAssignStageId: res.autoAssignStageId,
        effectiveAutoAssignStage: res.effectiveStage,
      })
    } catch (err) {
      setValue(previous)
      setError(t(`errors.${autoAssignErrorKey(err)}`))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AutoAssignStageControl
      autoAssign={value.autoAssign}
      stageId={value.autoAssignStageId}
      effectiveStage={value.effectiveAutoAssignStage}
      stages={stages}
      disabled={disabled || saving}
      error={error}
      onAutoAssignChange={(autoAssign) => void save({ autoAssign })}
      onStageChange={(stageId) => void save({ autoAssign: true, stageId })}
    />
  )
}

/** Vista previa de elegibles y envío a toda la etapa de pruebas. */
export function SendToStageButton({
  vacancyId,
  linkId,
  testTitle,
}: {
  vacancyId: string
  linkId: string
  testTitle: string
}) {
  const t = useTranslations(NS)
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<EligibleCandidates | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [date, setDate] = useState("")
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AssignStageResult | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setData(null)
    setLoadFailed(false)
    setResult(null)
    fetchEligibleCandidates(linkId)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setLoadFailed(true))
    return () => {
      cancelled = true
    }
  }, [open, linkId])

  const reason = (code: string | null) => {
    if (!code) return ""
    try {
      return t(`reasons.${code}`)
    } catch {
      return code
    }
  }

  const send = async () => {
    setSending(true)
    setError(null)
    try {
      const expires = date ? new Date(date).toISOString() : undefined
      setResult(await assignAssessmentToStage(vacancyId, linkId, expires))
      setData(await fetchEligibleCandidates(linkId))
    } catch (err) {
      const code = getSendErrorCode(err)
      setError(code ? t(`errors.${code}`) : t("errors.generic"))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        {t("bulk.open")}
      </Button>
      {open ? (
        <Modal
          isOpen
          onClose={() => setOpen(false)}
          title={t("bulk.title", { test: testTitle })}
          size="lg"
          footer={
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t("bulk.close")}
              </Button>
              <Button
                type="button"
                onClick={() => void send()}
                loading={sending}
                disabled={sending || !data || data.eligibleCount === 0}
              >
                {t("bulk.send", { count: data?.eligibleCount ?? 0 })}
              </Button>
            </>
          }
        >
          {loadFailed ? (
            <p role="alert" className="text-sm text-destructive">{t("bulk.loadFailed")}</p>
          ) : !data ? (
            <p className="text-sm text-muted-foreground">{t("bulk.loading")}</p>
          ) : data.candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("bulk.empty")}</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                {t("bulk.summary", { eligible: data.eligibleCount, skipped: data.skippedCount })}
              </p>
              <ul className="mb-4 divide-y divide-border rounded-xl border border-border">
                {data.candidates.map((c) => (
                  <li key={c.applicationId} className="px-4 py-2 text-sm">
                    <p className="font-medium">{c.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.email}
                      {!c.isEligible ? ` · ${t("bulk.notEligible", { reason: reason(c.reason) })}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
              <label className="block text-sm">
                {t("bulk.expiry")}
                <input
                  type="datetime-local"
                  className="mt-1 block rounded-md border border-border bg-background px-2 py-1"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            </>
          )}
          {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
          {result ? (
            <div role="status" className="mt-3 text-sm">
              <p>{t("bulk.result", { sent: result.sentCount, skipped: result.skipped.length })}</p>
              <ul className="mt-1 text-xs text-muted-foreground">
                {result.skipped.map((s) => (
                  <li key={s.applicationId}>{reason(s.reason)}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </>
  )
}
