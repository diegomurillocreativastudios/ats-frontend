"use client"

import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { evaluationHeadingStyle } from "@/lib/rrhh/evaluation-dashboard"
import type { CandidateEvaluationFindings } from "@/lib/rrhh/candidate-evaluation-report"

export interface EvaluationOverviewFindingsProps {
  findings: CandidateEvaluationFindings | null
  isLoading: boolean
  className?: string
  forPdf?: boolean
}

const FINDING_KEYS = [
  "withAdditionalEvaluations",
  "testsCompleted",
  "withoutTests",
  "unranked",
  "rankUp",
  "rankDown",
  "rankSame",
] as const

export function EvaluationOverviewFindings({
  findings,
  isLoading,
  className = "",
  forPdf = false,
}: EvaluationOverviewFindingsProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.findings")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
      aria-busy={isLoading || undefined}
      {...(forPdf ? { "data-pdf-block": "true" } : {})}
    >
      <h2
        className="font-display text-base font-semibold text-foreground"
        style={forPdf ? evaluationHeadingStyle : undefined}
      >
        {t("heading")}
      </h2>
      {isLoading ? (
        <LoadingSkeleton variant="list" rows={3} className="mt-4" />
      ) : !findings ? (
        <p className="mt-6 text-center font-sans text-sm text-muted-foreground">
          {tOverview("noData")}
        </p>
      ) : (
        <table
          className="mt-3 w-full border-collapse text-left"
          style={{ width: "100%", borderCollapse: "collapse" }}
        >
          <tbody>
            {FINDING_KEYS.map((key) => {
              const count = findings[key]
              return (
                <tr key={key} className="border-b border-border">
                  <td className="py-3 pr-3 font-sans text-sm font-medium text-foreground">
                    {t(key, { count })}
                  </td>
                  <td className="w-16 py-3 text-right font-sans text-xs font-semibold tabular-nums text-foreground">
                    {count}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
