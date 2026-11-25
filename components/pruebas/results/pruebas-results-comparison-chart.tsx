"use client"

import { useId, useMemo, useSyncExternalStore } from "react"
import { useFormatter, useTranslations } from "next-intl"
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts"

import type { ResultsComparisonItem } from "@/lib/api/recruiter-assessments-results"
import {
  CHART_MAX_VISIBLE_HEIGHT,
  chartHeightForBars,
} from "@/lib/pruebas/results-comparison"

const COLOR_SCORED = "#6EB940"
const COLOR_PROVISIONAL = "#D97706"
const LABEL_MAX_CHARS = 26
const LABEL_MAX_CHARS_NARROW = 14
const AXIS_WIDTH = 200
const AXIS_WIDTH_NARROW = 118
const NARROW_QUERY = "(max-width: 639px)"

function subscribeNarrow(onChange: () => void) {
  const media = window.matchMedia(NARROW_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}

/** Phones get shorter candidate labels so the bars keep room. */
function useIsNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  )
}

interface ChartPoint {
  key: string
  label: string
  item: ResultsComparisonItem
  percent: number
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

export interface PruebasResultsComparisonChartProps {
  items: readonly ResultsComparisonItem[]
}

export function PruebasResultsComparisonChart({
  items,
}: PruebasResultsComparisonChartProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.chart")
  const format = useFormatter()
  const isNarrow = useIsNarrow()
  const labelMax = isNarrow ? LABEL_MAX_CHARS_NARROW : LABEL_MAX_CHARS
  const patternId = `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`

  // Same order as the backend returned them.
  const points = useMemo<ChartPoint[]>(
    () =>
      items.map((item) => ({
        key: item.candidateProfileId,
        label: `${truncate(item.candidateName, labelMax)} · ${t("attempts", { count: item.attempts })}`,
        item,
        percent: item.bestScorePercent,
      })),
    [items, t, labelMax],
  )
  const hasProvisional = items.some((item) => item.provisional)
  const totalHeight = chartHeightForBars(points.length)

  function renderTooltip({ active, payload }: TooltipContentProps) {
    if (!active || !payload?.length) return null
    const point = payload[0]?.payload as ChartPoint | undefined
    if (!point) return null
    const { item } = point
    return (
      <div className="rounded-md border border-border bg-card p-3 font-sans text-xs text-foreground shadow-md">
        <p className="mb-1 text-sm font-semibold">{item.candidateName}</p>
        <p>
          {t("tooltipScore", {
            percent: item.bestScorePercent,
            raw: item.rawScore,
            max: item.maxScore,
          })}
        </p>
        <p>
          {t("tooltipDate", {
            date: item.bestSubmittedAt
              ? format.dateTime(new Date(item.bestSubmittedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              : "—",
          })}
        </p>
        <p>{t("tooltipVersion", { version: item.versionNumber })}</p>
        {item.provisional ? (
          <p className="mt-1 font-medium text-amber-800">
            {t("provisionalLegend")}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <section
      className="glass-card rounded-2xl p-4 sm:p-5"
      aria-labelledby="results-comparison-chart-heading"
      data-testid="results-comparison-chart"
    >
      <h2
        id="results-comparison-chart-heading"
        className="mb-3 font-display text-base font-semibold text-foreground"
      >
        {t("title")}
      </h2>
      <div
        className="overflow-y-auto"
        style={{ maxHeight: CHART_MAX_VISIBLE_HEIGHT }}
        data-testid="results-comparison-chart-scroll"
        role="img"
        aria-label={t("ariaLabel", { count: points.length })}
      >
        <div style={{ height: totalHeight }} className="w-full min-w-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points}
              layout="vertical"
              margin={{ top: 4, right: 24, bottom: 4, left: 8 }}
              barCategoryGap={8}
            >
              <defs>
                <pattern
                  id={patternId}
                  patternUnits="userSpaceOnUse"
                  width="8"
                  height="8"
                  patternTransform="rotate(45)"
                >
                  <rect width="8" height="8" fill={COLOR_PROVISIONAL} opacity="0.25" />
                  <rect width="4" height="8" fill={COLOR_PROVISIONAL} />
                </pattern>
              </defs>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(value: number) => `${value}%`}
                tick={{ fontSize: 12 }}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={isNarrow ? AXIS_WIDTH_NARROW : AXIS_WIDTH}
                interval={0}
                tick={{ fontSize: isNarrow ? 11 : 12 }}
              />
              <Tooltip content={renderTooltip} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Bar
                dataKey="percent"
                barSize={22}
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
              >
                {points.map((point) => (
                  <Cell
                    key={point.key}
                    fill={
                      point.item.provisional
                        ? `url(#${patternId})`
                        : COLOR_SCORED
                    }
                    stroke={point.item.provisional ? COLOR_PROVISIONAL : undefined}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {hasProvisional ? (
        <p
          className="mt-3 flex items-center gap-2 font-sans text-xs text-amber-800"
          data-testid="results-comparison-provisional-legend"
        >
          <span
            aria-hidden="true"
            className="inline-block h-3 w-5 rounded-sm border border-amber-600 bg-amber-200"
          />
          {t("provisionalLegend")}
        </p>
      ) : null}
    </section>
  )
}
