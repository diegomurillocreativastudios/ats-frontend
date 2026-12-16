"use client"

import { useTranslations } from "next-intl"
import { BadgeCheck } from "lucide-react"

export interface HiredCandidateBadgeProps {
  /** Renders nothing unless exactly `true`. */
  hired?: boolean | null
  className?: string
}

/**
 * Informational "Contratado" chip shown next to a candidate name. It never
 * hides or blocks anything; the tooltip explains how to clear the flag.
 */
export function HiredCandidateBadge({ hired, className = "" }: HiredCandidateBadgeProps) {
  const t = useTranslations("RecruiterPortal.candidates.hiredBadge")
  if (hired !== true) return null
  return (
    <span className={`group relative inline-flex shrink-0 ${className}`}>
      <span
        tabIndex={0}
        data-testid="hired-candidate-badge"
        aria-label={`${t("label")}. ${t("tooltip")}`}
        className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-medium leading-4 text-emerald-800 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-1"
      >
        <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden />
        {t("label")}
      </span>
      <span
        role="tooltip"
        className="invisible absolute left-0 top-full z-30 pt-1.5 opacity-0 transition-[opacity,visibility] delay-300 duration-150 group-focus-within:visible group-focus-within:opacity-100 group-focus-within:delay-0 group-hover:visible group-hover:opacity-100 group-hover:delay-0"
      >
        <span className="block w-64 rounded-md bg-emerald-800 px-2.5 py-1.5 text-left font-sans text-xs font-normal leading-snug text-white shadow-lg">
          {t("tooltip")}
        </span>
      </span>
    </span>
  )
}
