"use client"

import { useId, useMemo } from "react"
import { useTranslations } from "next-intl"
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import type {
  EvaluationAxisKey,
  EvaluationDashboardAxisAverageDto,
  EvaluationDashboardDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  EVALUATION_AXIS_ORDER,
  formatEvaluationPercent,
  hasAxisData,
  orderEvaluationAxes,
} from "@/lib/rrhh/evaluation-dashboard"

export interface EvaluationOverviewRadarProps {
  axisAverages: readonly EvaluationDashboardAxisAverageDto[]
  selected: EvaluationDashboardDto | null
  singleVacancy: boolean
  isLoading: boolean
  className?: string
}

export function EvaluationOverviewRadar({
  axisAverages,
  selected,
  singleVacancy,
  isLoading,
  className = "",
}: EvaluationOverviewRadarProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.radar")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes")
  const averageId = useId().replace(/[^a-zA-Z0-9_-]/g, "")
  const candidateId = useId().replace(/[^a-zA-Z0-9_-]/g, "")

  const averages = useMemo(() => {
    const map = new Map<EvaluationAxisKey, number | null>()
    for (const axis of axisAverages) {
      map.set(axis.key, axis.averagePercent)
    }
    return map
  }, [axisAverages])

  const hasAverages = useMemo(
    () => axisAverages.some((axis) => axis.averagePercent !== null),
    [axisAverages],
  )

  const averageLabel = singleVacancy ? t("averageVacancy") : t("average")
  const candidateLabel = selected?.candidateName ?? t("candidate")

  const chartData = useMemo(
    () =>
      EVALUATION_AXIS_ORDER.map((key) => {
        const selectedAxis = selected
          ? orderEvaluationAxes(selected.axes).find((axis) => axis.key === key)
          : null
        return {
          key,
          label: tAxes(`labels.${key}`),
          average: averages.get(key) ?? null,
          candidate:
            selectedAxis && hasAxisData(selectedAxis)
              ? selectedAxis.percent
              : null,
        }
      }),
    [averages, selected, tAxes],
  )

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
    >
      <h2 className="font-display text-base font-semibold text-foreground">
        {t("heading")}
      </h2>
      <div className="mt-3 flex min-h-72 w-full min-w-0 flex-1 items-center">
        <div
          className="h-72 w-full min-w-0"
          role="img"
          aria-label={t("heading")}
        >
          {isLoading ? (
            <LoadingSkeleton variant="card" rows={2} className="h-full" />
          ) : !hasAverages && !selected ? (
            <p className="flex h-full items-center justify-center font-sans text-sm text-muted-foreground">
              {tAxes("noData")}
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <RadarChart data={chartData} cx="50%" cy="50%" outerRadius="68%">
                <defs>
                  <radialGradient id={averageId} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--eval-axis-technical)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--eval-axis-cv)" stopOpacity={0.12} />
                  </radialGradient>
                  <radialGradient id={candidateId} cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--eval-axis-candidate)" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="var(--eval-axis-candidate)" stopOpacity={0.06} />
                  </radialGradient>
                </defs>
                <PolarGrid stroke="#D4EDCC" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: "var(--eval-axis-candidate)", fontSize: 12, fontWeight: 500 }}
                />
                <PolarRadiusAxis
                  angle={135}
                  domain={[0, 100]}
                  tickCount={5}
                  tick={{ fill: "var(--eval-axis-interview)", fontSize: 10 }}
                />
                <Tooltip
                  formatter={(value) =>
                    typeof value === "number"
                      ? formatEvaluationPercent(value)
                      : tAxes("noData")
                  }
                />
                <Legend />
                <Radar
                  name={averageLabel}
                  dataKey="average"
                  stroke="var(--eval-axis-cv)"
                  strokeWidth={2}
                  fill={`url(#${averageId})`}
                  connectNulls={false}
                  isAnimationActive={false}
                />
                {selected ? (
                  <Radar
                    name={candidateLabel}
                    dataKey="candidate"
                    stroke="var(--eval-axis-candidate)"
                    strokeWidth={2}
                    fill={`url(#${candidateId})`}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                ) : null}
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  )
}
