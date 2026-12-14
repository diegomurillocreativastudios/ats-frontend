"use client"

import { useId, useMemo } from "react"
import { useTranslations } from "next-intl"
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
} from "recharts"

import type { EvaluationAxisDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  formatEvaluationPercent,
  hasAxisData,
  orderEvaluationAxes,
} from "@/lib/rrhh/evaluation-dashboard"

export interface EvaluationAxesRadarProps {
  axes: readonly EvaluationAxisDto[]
}

interface EvaluationRadarPoint {
  key: EvaluationAxisDto["key"]
  label: string
  percent: number | null
  provisional: boolean
  weight: number
}

function renderAxisTooltip({
  active,
  payload,
  noDataLabel,
  provisionalLabel,
  formatWeight,
}: TooltipContentProps & {
  noDataLabel: string
  provisionalLabel: string
  formatWeight: (weight: number) => string
}) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload as EvaluationRadarPoint | undefined
  if (!point) return null

  return (
    <div className="rounded-lg border border-border bg-card p-3 font-sans text-xs text-foreground shadow-md">
      <p className="font-semibold">{point.label}</p>
      <p className="mt-1 tabular-nums">
        {point.percent !== null
          ? formatEvaluationPercent(point.percent)
          : noDataLabel}
      </p>
      <p className="text-muted-foreground tabular-nums">
        {formatWeight(point.weight)}
      </p>
      {point.provisional ? (
        <p className="mt-1 font-medium text-amber-800">{provisionalLabel}</p>
      ) : null}
    </div>
  )
}

export function EvaluationAxesRadar({ axes }: EvaluationAxesRadarProps) {
  const t = useTranslations("PruebasPortal.evaluationDashboard.axes")
  const gradientId = `eval-radar-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`

  const orderedAxes = useMemo(() => orderEvaluationAxes(axes), [axes])

  const chartData = useMemo<EvaluationRadarPoint[]>(
    () =>
      orderedAxes.map((axis) => ({
        key: axis.key,
        label: t(`labels.${axis.key}`),
        percent: hasAxisData(axis) ? axis.percent : null,
        provisional: axis.provisional,
        weight: axis.weight,
      })),
    [orderedAxes, t],
  )

  const ariaSummary = useMemo(
    () =>
      chartData
        .map((point) => {
          const valueText =
            point.percent !== null
              ? formatEvaluationPercent(point.percent)
              : t("noData")
          return point.provisional
            ? `${point.label} ${valueText} (${t("provisional")})`
            : `${point.label} ${valueText}`
        })
        .join(", "),
    [chartData, t],
  )

  return (
    <div
      data-testid="evaluation-axes-radar"
      role="img"
      aria-label={t("radarAria", { summary: ariaSummary })}
      className="h-72 w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={chartData} cx="50%" cy="50%" outerRadius="72%">
          <defs>
            <radialGradient id={gradientId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#6EB940" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#256D35" stopOpacity={0.18} />
            </radialGradient>
          </defs>
          <PolarGrid stroke="#D4EDCC" />
          <PolarAngleAxis
            dataKey="label"
            tick={{ fill: "#57585B", fontSize: 12, fontWeight: 500 }}
          />
          <PolarRadiusAxis
            angle={90}
            domain={[0, 100]}
            tickCount={5}
            tick={{ fill: "#75767A", fontSize: 10 }}
          />
          <Tooltip
            content={(props) =>
              renderAxisTooltip({
                ...props,
                noDataLabel: t("noData"),
                provisionalLabel: t("provisional"),
                formatWeight: (weight) => t("weight", { weight }),
              })
            }
          />
          <Radar
            dataKey="percent"
            stroke="#256D35"
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            connectNulls={false}
            dot={{ r: 4, fill: "#256D35", stroke: "#FFFFFF", strokeWidth: 1.5 }}
            isAnimationActive={false}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
