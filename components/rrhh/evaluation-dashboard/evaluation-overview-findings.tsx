"use client"

import { useMemo } from "react"
import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { orderHighlightFindings } from "@/lib/rrhh/evaluation-overview"

export interface EvaluationOverviewFindingsProps {
  highlightCounts: Readonly<Record<string, number>>
  isLoading: boolean
  className?: string
}

export function EvaluationOverviewFindings({
  highlightCounts,
  isLoading,
  className = "",
}: EvaluationOverviewFindingsProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.findings")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const findings = useMemo(
    () => orderHighlightFindings(highlightCounts),
    [highlightCounts],
  )

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
      aria-busy={isLoading || undefined}
    >
      <h2 className="font-display text-base font-semibold text-foreground">
        {t("heading")}
      </h2>
      {isLoading ? (
        <LoadingSkeleton variant="list" rows={3} className="mt-4" />
      ) : findings.length === 0 ? (
        <p className="mt-6 text-center font-sans text-sm text-muted-foreground">
          {tOverview("noData")}
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {findings.map((finding) => (
            <li
              key={finding.code}
              className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <p className="font-sans text-sm font-medium text-foreground">
                {t(finding.code, { count: finding.count })}
              </p>
              <span className="rounded-full bg-ats-arena px-2.5 py-1 font-sans text-xs font-semibold tabular-nums text-[color:var(--color-green-deep)]">
                {finding.count}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
