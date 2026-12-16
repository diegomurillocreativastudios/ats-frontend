"use client"

import { useEffect, useId, useMemo, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"
import { CalendarX2, EyeOff } from "lucide-react"

import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import {
  createCandidateRestriction,
  listActiveRestrictionReasons,
  readRestrictionErrorCode,
  restrictCandidatesBulk,
  type BulkRestrictionResult,
  type RestrictionEffect,
  type RestrictionReason,
} from "@/lib/api/candidate-restrictions"
import { todayIsoDate } from "@/components/rrhh/restrictions/restriction-format"

export interface RestrictCandidateTarget {
  id: string
  name: string
}

export interface RestrictCandidateResult extends BulkRestrictionResult {
  effect?: RestrictionEffect
}

export interface RestrictCandidateModalProps {
  open: boolean
  /** Candidatos registrados a restringir. Vacío + `allowUnregistered` = persona sin cuenta (CA-35). */
  candidates: RestrictCandidateTarget[]
  allowUnregistered?: boolean
  onClose: () => void
  onRestricted: (result: RestrictCandidateResult) => void
}

type FieldErrors = Partial<Record<"reason" | "endsOn" | "identifiers", string>>

const FIELD_CLASS =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:border-vo-purple focus:outline-none focus:ring-2 focus:ring-vo-purple/30 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-destructive"
const LABEL_CLASS = "mb-1.5 block font-sans text-sm font-medium text-foreground"
const ERROR_CLASS = "mt-1.5 font-sans text-xs text-destructive"

const KNOWN_ERROR_CODES = new Set([
  "restriction_reason_required",
  "restriction_reason_not_found",
  "restriction_end_date_required",
  "restriction_end_date_in_past",
  "restriction_identifier_required",
  "restriction_candidate_not_found",
  "restriction_already_active",
])

/**
 * Modal único para restringir (CA-34 a CA-37, CA-39): lo usan la ficha, el pipeline,
 * la lista (fila y lote) y la vista Restringidos.
 */
export default function RestrictCandidateModal({
  open,
  candidates,
  allowUnregistered = false,
  onClose,
  onRestricted,
}: RestrictCandidateModalProps) {
  const t = useTranslations("CandidateRestrictions")
  const baseId = useId()
  const formId = `${baseId}-form`
  const unregistered = candidates.length === 0 && allowUnregistered

  const [reasons, setReasons] = useState<RestrictionReason[]>([])
  const [reasonsError, setReasonsError] = useState(false)
  const [reasonId, setReasonId] = useState("")
  const [note, setNote] = useState("")
  const [endsOn, setEndsOn] = useState("")
  const [email, setEmail] = useState("")
  const [nationalId, setNationalId] = useState("")
  const [phone, setPhone] = useState("")
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setReasonId("")
    setNote("")
    setEndsOn("")
    setEmail("")
    setNationalId("")
    setPhone("")
    setFieldErrors({})
    setSubmitError(null)
    setReasonsError(false)
    let cancelled = false
    listActiveRestrictionReasons()
      .then((list) => {
        if (!cancelled) setReasons(list.filter((r) => r.isActive))
      })
      .catch(() => {
        if (!cancelled) setReasonsError(true)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const reason = useMemo(() => reasons.find((r) => r.id === reasonId) ?? null, [reasons, reasonId])

  const errorMessage = (err: unknown) => {
    const code = readRestrictionErrorCode(err)
    return code && KNOWN_ERROR_CODES.has(code) ? t(`errors.${code}`) : t("errors.generic")
  }

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {}
    if (!reason) {
      errors.reason = t("modal.reasonRequired")
      return errors
    }
    if (reason.requiresEndDate && !endsOn) errors.endsOn = t("modal.endsOnRequired")
    else if (endsOn && endsOn < todayIsoDate()) errors.endsOn = t("modal.endsOnPast")
    if (unregistered && !email.trim() && !nationalId.trim() && !phone.trim()) {
      errors.identifiers = t("modal.identifierRequired")
    }
    return errors
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const errors = validate()
    setFieldErrors(errors)
    setSubmitError(null)
    if (Object.keys(errors).length > 0 || !reason) return

    const common = {
      reasonId: reason.id,
      note: note.trim() || null,
      endsOn: reason.requiresEndDate || endsOn ? endsOn || null : null,
    }

    setSubmitting(true)
    try {
      if (candidates.length > 1) {
        const result = await restrictCandidatesBulk(
          candidates.map((c) => c.id),
          common,
        )
        onRestricted({ ...result, effect: reason.effect })
        return
      }
      const target = candidates[0]
      await createCandidateRestriction({
        ...common,
        candidateProfileId: target?.id ?? null,
        email: unregistered ? email.trim() || null : null,
        nationalId: unregistered ? nationalId.trim() || null : null,
        phone: unregistered ? phone.trim() || null : null,
      })
      onRestricted({ succeeded: target ? [target.id] : [], failed: [], effect: reason.effect })
    } catch (err) {
      setSubmitError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const subject =
    candidates.length > 1
      ? t("modal.selectedCount", { count: candidates.length })
      : candidates[0]?.name ?? null

  const reasonFieldId = `${baseId}-reason`
  const reasonHintId = `${baseId}-reason-hint`
  const endsOnId = `${baseId}-ends-on`
  const noteId = `${baseId}-note`

  return (
    <Modal
      isOpen={open}
      onClose={() => !submitting && onClose()}
      title={unregistered ? t("modal.titleUnregistered") : t("modal.title")}
      description={subject ? <span className="font-medium text-foreground">{subject}</span> : undefined}
      size="md"
      closeOnEscape={!submitting}
      closeOnOverlayClick={!submitting}
      overlayZIndexClass="z-[100]"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {t("modal.cancel")}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={submitting}>
            {t("modal.submit")}
          </Button>
        </div>
      }
    >
      <form id={formId} className="space-y-5" onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor={reasonFieldId} className={LABEL_CLASS}>
            {t("modal.reason")}
          </label>
          <select
            id={reasonFieldId}
            value={reasonId}
            onChange={(e) => {
              setReasonId(e.target.value)
              setFieldErrors((cur) => ({ ...cur, reason: undefined, endsOn: undefined }))
            }}
            disabled={submitting}
            aria-invalid={fieldErrors.reason ? true : undefined}
            aria-describedby={fieldErrors.reason ? `${reasonFieldId}-error` : reason ? reasonHintId : undefined}
            className={FIELD_CLASS}
          >
            <option value="">{t("modal.reasonPlaceholder")}</option>
            {reasons.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          {fieldErrors.reason ? (
            <p id={`${reasonFieldId}-error`} className={ERROR_CLASS}>
              {fieldErrors.reason}
            </p>
          ) : reasonsError ? (
            <p className={ERROR_CLASS}>{t("modal.reasonsError")}</p>
          ) : reason ? (
            <p
              id={reasonHintId}
              className="mt-2 flex items-start gap-2 font-sans text-xs leading-relaxed text-muted-foreground"
            >
              {reason.effect === "Hide" ? (
                <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-700" aria-hidden />
              ) : (
                <CalendarX2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden />
              )}
              {reason.effect === "Hide" ? t("modal.hideHint") : t("modal.labelHint")}
            </p>
          ) : null}
        </div>

        {reason?.requiresEndDate ? (
          <div>
            <label htmlFor={endsOnId} className={LABEL_CLASS}>
              {t("modal.endsOn")}
            </label>
            <input
              id={endsOnId}
              type="date"
              value={endsOn}
              min={todayIsoDate()}
              onChange={(e) => {
                setEndsOn(e.target.value)
                setFieldErrors((cur) => ({ ...cur, endsOn: undefined }))
              }}
              disabled={submitting}
              aria-invalid={fieldErrors.endsOn ? true : undefined}
              aria-describedby={fieldErrors.endsOn ? `${endsOnId}-error` : undefined}
              className={`${FIELD_CLASS} tabular-nums sm:max-w-[14rem]`}
            />
            {fieldErrors.endsOn ? (
              <p id={`${endsOnId}-error`} className={ERROR_CLASS}>
                {fieldErrors.endsOn}
              </p>
            ) : null}
          </div>
        ) : null}

        {unregistered ? (
          <fieldset aria-describedby={fieldErrors.identifiers ? `${baseId}-ids-error` : undefined}>
            <legend className={LABEL_CLASS}>{t("modal.identifiersLegend")}</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["email", t("modal.email"), email, setEmail, "email"],
                  ["national-id", t("modal.nationalId"), nationalId, setNationalId, "text"],
                  ["phone", t("modal.phone"), phone, setPhone, "tel"],
                ] as const
              ).map(([key, label, value, setter, type]) => (
                <div key={key}>
                  <label htmlFor={`${baseId}-${key}`} className="mb-1 block font-sans text-xs font-medium text-muted-foreground">
                    {label}
                  </label>
                  <input
                    id={`${baseId}-${key}`}
                    type={type}
                    value={value}
                    onChange={(e) => {
                      setter(e.target.value)
                      setFieldErrors((cur) => ({ ...cur, identifiers: undefined }))
                    }}
                    disabled={submitting}
                    autoComplete="off"
                    className={FIELD_CLASS}
                  />
                </div>
              ))}
            </div>
            {fieldErrors.identifiers ? (
              <p id={`${baseId}-ids-error`} className={ERROR_CLASS}>
                {fieldErrors.identifiers}
              </p>
            ) : null}
          </fieldset>
        ) : null}

        <div>
          <label htmlFor={noteId} className={LABEL_CLASS}>
            {t("modal.note")}
          </label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={submitting}
            rows={3}
            maxLength={1000}
            className={`${FIELD_CLASS} resize-y`}
          />
        </div>

        {submitError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 font-sans text-sm text-destructive"
          >
            {submitError}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}
