"use client"

import { useState } from "react"
import { ClipboardList } from "lucide-react"
import { useTranslations } from "next-intl"
import { AssessmentStageSendDialog } from "@/components/rrhh/assessment-stage/assessment-stage-send-dialog"
import {
  fetchAssessmentOptions,
  type AssessmentPrompt,
} from "@/lib/api/recruiter-assessment-stage-send"

const BUTTON_CLASS =
  "inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:opacity-60"

/**
 * Abre el diálogo de envío de evaluaciones para una postulación que ya está en la
 * etapa de pruebas (sin mover la tarjeta). Permite enviar, reenviar o copiar el enlace.
 */
export function AssessmentStageOpenButton({
  applicationId,
  candidateName,
  vacancyId = null,
  candidateProfileId = null,
  targetStageId = null,
}: {
  applicationId: string
  candidateName: string
  vacancyId?: string | null
  candidateProfileId?: string | null
  targetStageId?: string | null
}) {
  const t = useTranslations("RecruiterPortal.assessmentStageSend")
  const [isLoading, setIsLoading] = useState(false)
  const [prompt, setPrompt] = useState<AssessmentPrompt | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const handleOpen = async () => {
    setIsLoading(true)
    setMessage(null)
    try {
      const result = await fetchAssessmentOptions(applicationId)
      if (result) setPrompt(result)
      else setMessage(t("open.noTests"))
    } catch {
      setMessage(t("open.loadFailed"))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          void handleOpen()
        }}
        onMouseDown={(e) => e.stopPropagation()}
        disabled={isLoading}
        className={BUTTON_CLASS}
        aria-label={t("open.aria", { name: candidateName })}
      >
        <ClipboardList className="h-3.5 w-3.5" aria-hidden />
        {t("open.button")}
      </button>
      {message ? (
        <p role="alert" className="text-xs text-muted-foreground">
          {message}
        </p>
      ) : null}
      {prompt ? (
        <AssessmentStageSendDialog
          prompt={prompt}
          onClose={() => setPrompt(null)}
          vacancyId={vacancyId}
          candidateProfileId={candidateProfileId}
          targetStageId={targetStageId}
        />
      ) : null}
    </>
  )
}
