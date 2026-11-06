"use client"

import { useEffect } from "react"
import { X } from "lucide-react"
import { useTranslations } from "next-intl"
import { TechnicalSheetPanel } from "@/components/rrhh/technical-sheet/technical-sheet-panel"
import type { TechnicalSheetPayload } from "@/lib/api/technical-sheet"
import type { RecruiterGuide } from "@/lib/vacancies/recruiter-guide"

export interface TechnicalSheetModalProps {
  isOpen: boolean
  onClose: () => void
  candidateProfileId: string
  /** Vacancy sheet. Omit when using `payload` from the candidate profile. */
  vacancyId?: string
  vacancyTitle?: string | null
  candidateLabel?: string | null
  /** Profile sheet: pre-built payload (preview). PDF re-fetches on the server. */
  payload?: TechnicalSheetPayload | null
  /** From vacancy applicant/match; merged into sheet context for interview guide. */
  recruiterGuide?: RecruiterGuide | null
  /** Fired when display-copy persisted corrections (`applied` / `partial`). */
  onDisplayCopySaved?: () => void
}

export function TechnicalSheetModal({
  isOpen,
  onClose,
  vacancyId,
  candidateProfileId,
  vacancyTitle,
  candidateLabel,
  payload = null,
  recruiterGuide = null,
  onDisplayCopySaved,
}: TechnicalSheetModalProps) {
  const t = useTranslations("RecruiterPortal.technicalSheet")

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="ui-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <TechnicalSheetPanel
        enabled={isOpen}
        vacancyId={vacancyId}
        candidateProfileId={candidateProfileId}
        vacancyTitle={vacancyTitle}
        candidateLabel={candidateLabel}
        payload={payload}
        recruiterGuide={recruiterGuide}
        onDisplayCopySaved={onDisplayCopySaved}
        variant="modal"
        headerEnd={
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            aria-label={t("aria.close")}
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        }
      />
    </div>
  )
}
