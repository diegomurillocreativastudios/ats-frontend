"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"

import { TextAreaField } from "@/components/pruebas/wizard/wizard-fields"
import { Button } from "@/components/ui/Button"
import type { ProfileLimits, ProfileVersion } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import type { PsychometricProfileBusyAction } from "@/hooks/use-vacancy-psychometric-profile"
import { ProfileOutOfScopeList, ProfileTraitList } from "./profile-trait-list"

export interface PsychometricProfileDraftPreviewProps {
  draft: ProfileVersion
  limits: ProfileLimits
  busy: PsychometricProfileBusyAction | null
  onConfirm: () => void
  onCancel: () => void
  onRegenerate: () => void
  onRequestChanges: (feedback: string) => Promise<boolean>
  onEdit: () => void
}

/** Vista previa del borrador: confirmar, cancelar, regenerar, pedir cambios o editar a mano. */
export function PsychometricProfileDraftPreview({
  draft,
  limits,
  busy,
  onConfirm,
  onCancel,
  onRegenerate,
  onRequestChanges,
  onEdit,
}: PsychometricProfileDraftPreviewProps) {
  const t = useTranslations("PsychometricProfile.draft")
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [feedback, setFeedback] = useState("")
  const isBusy = busy !== null

  const sendFeedback = async () => {
    const text = feedback.trim()
    if (!text) return
    const ok = await onRequestChanges(text)
    if (ok) {
      setFeedback("")
      setFeedbackOpen(false)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="psychometric-draft-preview">
      <div>
        <h3 className="font-sans text-sm font-semibold text-foreground">{t("heading", { version: draft.version })}</h3>
        <p className="mt-0.5 font-sans text-xs text-muted-foreground">
          {draft.isAiGenerated ? t("aiLegend") : t("manualLegend")}
        </p>
      </div>

      <p className="whitespace-pre-line font-sans text-sm text-foreground">{draft.description}</p>

      <ProfileTraitList traits={draft.traits} />
      <ProfileOutOfScopeList items={draft.outOfScope} />

      {feedbackOpen ? (
        <div className="flex flex-col gap-2">
          <TextAreaField
            id="psychometric-feedback"
            label={t("feedbackLabel")}
            value={feedback}
            onChange={setFeedback}
            rows={2}
            maxLength={limits.feedbackMaxLength}
            showCount
            hint={t("feedbackHint")}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              loading={busy === "requestChanges"}
              disabled={isBusy || feedback.trim() === ""}
              onClick={() => void sendFeedback()}
            >
              {t("feedbackSend")}
            </Button>
            <Button variant="ghost" disabled={isBusy} onClick={() => setFeedbackOpen(false)}>
              {t("feedbackCancel")}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button loading={busy === "confirm"} disabled={isBusy} onClick={onConfirm}>
          {t("confirm")}
        </Button>
        <Button variant="outline" loading={busy === "regenerate"} disabled={isBusy} onClick={onRegenerate}>
          {t("regenerate")}
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={() => setFeedbackOpen((open) => !open)}>
          {t("requestChanges")}
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={onEdit}>
          {t("edit")}
        </Button>
        <Button variant="ghost" loading={busy === "discard"} disabled={isBusy} onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </div>
  )
}
