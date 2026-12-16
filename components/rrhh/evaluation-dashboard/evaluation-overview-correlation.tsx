"use client"

import { useMemo } from "react"
import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import type { EvaluationDashboardCorrelationDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  findStrongestCorrelationPair,
  hasCorrelationData,
  resolveCorrelationBand,
} from "@/lib/rrhh/evaluation-overview"

export interface EvaluationOverviewCorrelationProps {
  correlation: EvaluationDashboardCorrelationDto | null
  isLoading: boolean
  className?: string
  guideClassName?: string
  forPdf?: boolean
}

const BAND_STYLE = {
  strong: { backgroundColor: "rgba(37, 109, 53, 0.28)", color: "#256D35" },
  moderate: { backgroundColor: "rgba(110, 185, 64, 0.28)", color: "#438C39" },
  weak: { backgroundColor: "rgba(168, 217, 138, 0.45)", color: "#337C37" },
  muted: {
    backgroundColor: "var(--muted)",
    color: "var(--muted-foreground)",
  },
} as const

const DEFAULT_MIN_SAMPLE = 10

export function EvaluationOverviewCorrelation({
  correlation,
  isLoading,
  className = "",
  guideClassName = "",
  forPdf = false,
}: EvaluationOverviewCorrelationProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")

  const ready = hasCorrelationData(correlation)
  const strongest = useMemo(
    () => findStrongestCorrelationPair(correlation),
    [correlation],
  )
  const minSample = correlation?.minSample ?? DEFAULT_MIN_SAMPLE
  const variables = correlation?.variables ?? []
  const matrix = correlation?.matrix ?? []

  return (
    <>
      <section
        className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
        {...(forPdf ? { "data-pdf-block": "true" } : {})}
      >
        <h2 className="font-display text-base font-semibold text-foreground">
          {t("correlation")}
        </h2>
        {ready && correlation ? (
          <p className="mt-1 font-sans text-xs text-muted-foreground">
            {t("correlationN", { n: correlation.sampleCount })}
          </p>
        ) : null}

        {isLoading ? (
          <LoadingSkeleton variant="list" rows={5} className="mt-4" />
        ) : !ready ? (
          <div className="mt-3 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-10 text-center">
            <p className="font-sans text-sm font-medium text-foreground">
              {t("correlationEmptyTitle")}
            </p>
            <p className="mt-1 font-sans text-sm text-muted-foreground">
              {t("correlationEmptyDescription", { min: minSample })}
            </p>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[24rem] border-collapse text-center">
              <thead>
                <tr className="font-sans text-xs text-muted-foreground">
                  <th className="p-2" />
                  {variables.map((variable) => (
                    <th key={variable.key} className="p-2 font-medium">
                      {variable.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {variables.map((rowVariable, rowIndex) => (
                  <tr key={rowVariable.key}>
                    <th className="p-2 text-left font-sans text-xs font-medium text-muted-foreground">
                      {rowVariable.label}
                    </th>
                    {variables.map((colVariable, colIndex) => {
                      const value = matrix[rowIndex]?.[colIndex] ?? null
                      const band = resolveCorrelationBand(value)
                      const showDash =
                        value === null || !Number.isFinite(value)
                      return (
                        <td key={colVariable.key} className="p-1.5">
                          <div
                            className="flex min-h-12 items-center justify-center rounded-md px-1 py-2"
                            style={BAND_STYLE[band]}
                          >
                            <span className="font-sans text-sm font-semibold tabular-nums">
                              {showDash
                                ? tOverview("emDash")
                                : value.toFixed(2)}
                            </span>
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${guideClassName}`}
        {...(forPdf ? { "data-pdf-block": "true" } : {})}
      >
        <h2 className="font-display text-base font-semibold text-foreground">
          {t("guide")}
        </h2>
        <ul className="mt-3 space-y-2 font-sans text-sm text-muted-foreground">
          <li>{t("guideStrong")}</li>
          <li>{t("guideModerate")}</li>
          <li>{t("guideWeak")}</li>
          <li>{t("guideMuted")}</li>
          <li>{t("guideSample")}</li>
        </ul>
        {strongest ? (
          <p className="mt-4 font-sans text-sm text-foreground">
            {t("guideStrongest", {
              a: strongest.rowLabel,
              b: strongest.colLabel,
              r: strongest.r.toFixed(2),
            })}
          </p>
        ) : null}
      </section>
    </>
  )
}
