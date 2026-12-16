"use client"

import { AlertTriangle, Clock } from "lucide-react"
import { useTranslations } from "next-intl"

import type { AssessmentDurationEstimate } from "@/lib/pruebas/duration-estimate"

export interface DurationEstimateBannerProps {
  estimate: AssessmentDurationEstimate | null | undefined
  compact?: boolean
}

export function DurationEstimateBanner({
  estimate,
  compact = false,
}: DurationEstimateBannerProps) {
  const t = useTranslations("PruebasPortal.durationEstimate")
  if (!estimate) return null

  const hasWarnings = estimate.warnings.length > 0
  const exceedsMax = estimate.warnings.includes("exceeds_max_duration")
  const referenceMinutes =
    estimate.configuredMinutes !== null && estimate.configuredMinutes > 0
      ? estimate.configuredMinutes
      : estimate.maxMinutes
  const fillPercent = Math.min(
    100,
    Math.round((estimate.estimatedMinutes / Math.max(1, referenceMinutes)) * 100),
  )

  const containerClass = exceedsMax
    ? "border-destructive/40 bg-destructive/5"
    : hasWarnings
      ? "border-orange-300 bg-orange-50/80"
      : "border-emerald-200/80 bg-ats-arena/60"

  const iconClass = exceedsMax
    ? "text-destructive"
    : hasWarnings
      ? "text-orange-700"
      : "text-emerald-800"

  const barClass = exceedsMax
    ? "bg-destructive"
    : hasWarnings
      ? "bg-orange-500"
      : "bg-emerald-700"

  const warningTextClass = exceedsMax ? "text-destructive" : "text-orange-950"

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border ${containerClass} ${compact ? "px-3.5 py-2.5" : "px-4 py-3.5"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {hasWarnings ? (
            <AlertTriangle
              className={`size-4 shrink-0 ${iconClass}`}
              aria-hidden
            />
          ) : (
            <Clock
              className={`size-4 shrink-0 ${iconClass}`}
              aria-hidden
            />
          )}
          <span className="font-sans text-sm font-semibold text-foreground">
            {t("estimatedLabel")}{" "}
            <span className="tabular-nums">
              {t("minutesValue", { minutes: estimate.estimatedMinutes })}
            </span>
          </span>
        </div>
        <span className="font-sans text-xs tabular-nums text-muted-foreground">
          {estimate.configuredMinutes !== null
            ? t("configuredAndMax", {
                configured: estimate.configuredMinutes,
                max: estimate.maxMinutes,
              })
            : t("maxOnly", { max: estimate.maxMinutes })}
        </span>
      </div>

      <div
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10"
        aria-hidden
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${fillPercent}%` }}
        />
      </div>

      {hasWarnings ? (
        <ul className={`mt-2.5 flex flex-col gap-1 font-sans text-xs ${warningTextClass}`}>
          {estimate.warnings.map((warning) => (
            <li key={warning}>
              {warning === "exceeds_configured_duration"
                ? t("warnings.exceeds_configured_duration", {
                    estimated: estimate.estimatedMinutes,
                    configured: estimate.configuredMinutes ?? 0,
                  })
                : t("warnings.exceeds_max_duration", {
                    estimated: estimate.estimatedMinutes,
                    max: estimate.maxMinutes,
                  })}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
