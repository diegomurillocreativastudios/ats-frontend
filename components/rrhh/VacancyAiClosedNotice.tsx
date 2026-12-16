import { Info } from "lucide-react"
import { useTranslations } from "next-intl"

/** Informational (not error) notice shown where AI actions are disabled on a closed vacancy. */
export function VacancyAiClosedNotice() {
  const t = useTranslations("RecruiterPortal.vacancies.detail.aiClosed")
  return (
    <div
      className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950"
      role="status"
    >
      <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden />
      <p className="font-sans text-sm">{t("notice")}</p>
    </div>
  )
}
