"use client"

import { useEffect, useId, useState, type FormEvent } from "react"
import { useTranslations } from "next-intl"

import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import { readRestrictionErrorCode, revokeCandidateRestriction } from "@/lib/api/candidate-restrictions"

export interface RevokeRestrictionDialogProps {
  restrictionId: string | null
  onClose: () => void
  /** La restricción se quitó. */
  onRevoked: () => void
  /** El servidor dijo que ya no estaba activa (o no existe): hay que refrescar. */
  onStale?: () => void
}

/** CA-33: confirmar antes de quitar una restricción, con nota opcional. */
export default function RevokeRestrictionDialog({
  restrictionId,
  onClose,
  onRevoked,
  onStale,
}: RevokeRestrictionDialogProps) {
  const t = useTranslations("CandidateRestrictions")
  const baseId = useId()
  const formId = `${baseId}-form`
  const [note, setNote] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (restrictionId) {
      setNote("")
      setError(null)
    }
  }, [restrictionId])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!restrictionId || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await revokeCandidateRestriction(restrictionId, note.trim() || null)
      onRevoked()
    } catch (err) {
      const code = readRestrictionErrorCode(err)
      if (code === "restriction_not_active" || code === "restriction_not_found") {
        setError(t(`errors.${code}`))
        onStale?.()
      } else {
        setError(t("errors.generic"))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={restrictionId != null}
      onClose={() => !submitting && onClose()}
      title={t("revoke.title")}
      description={t("revoke.description")}
      size="md"
      closeOnEscape={!submitting}
      closeOnOverlayClick={!submitting}
      overlayZIndexClass="z-[100]"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {t("revoke.cancel")}
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={submitting}>
            {t("revoke.confirm")}
          </Button>
        </div>
      }
    >
      <form id={formId} className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor={`${baseId}-note`} className="mb-1.5 block font-sans text-sm font-medium text-foreground">
            {t("modal.note")}
          </label>
          <textarea
            id={`${baseId}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={submitting}
            rows={3}
            maxLength={1000}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2.5 font-sans text-sm text-foreground focus:border-vo-purple focus:outline-none focus:ring-2 focus:ring-vo-purple/30"
          />
        </div>
        {error ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 font-sans text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  )
}
