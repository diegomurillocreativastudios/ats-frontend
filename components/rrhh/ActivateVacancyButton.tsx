"use client"

import { useState } from "react"
import { CirclePlay, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { activateVacancy, type ActivateVacancyResponse } from "@/lib/api/recruiter-vacancies"
import { extractStructuredApiErrorMessage } from "@/lib/api-error"

export interface ActivateVacancyButtonProps {
  vacancyId: string
  /** Called after a 200 (also when `changed: false`). */
  onActivated: (result: ActivateVacancyResponse) => void
  onSnackbar: (message: string, variant?: "success" | "error") => void
  variant?: "default" | "list"
  disabled?: boolean
}

/** Moves a draft vacancy to Open via `POST /api/recruiter/vacancies/{id}/activate`. */
export function ActivateVacancyButton({
  vacancyId,
  onActivated,
  onSnackbar,
  variant = "default",
  disabled = false,
}: ActivateVacancyButtonProps) {
  const t = useTranslations("RecruiterPortal.vacancies.activate")
  const [loading, setLoading] = useState(false)

  const handleClick = async () => {
    if (loading || disabled) return
    setLoading(true)
    try {
      const result = await activateVacancy(vacancyId)
      onSnackbar(t("toastSuccess"), "success")
      onActivated(result)
    } catch (err) {
      onSnackbar(extractStructuredApiErrorMessage(err) || t("toastError"), "error")
    } finally {
      setLoading(false)
    }
  }

  const sizeClass =
    variant === "list" ? "h-10 flex-1 px-5 sm:flex-none" : "px-4 py-2.5"

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading || disabled}
      aria-busy={loading}
      aria-label={t("aria")}
      className={`inline-flex items-center justify-center gap-2 rounded-md bg-vo-purple font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple/90 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClass}`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <CirclePlay className="h-4 w-4" aria-hidden />
      )}
      {loading ? t("loading") : t("label")}
    </button>
  )
}
