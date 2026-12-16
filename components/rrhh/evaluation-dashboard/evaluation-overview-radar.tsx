"use client"

import { useId, useMemo } from "react"
import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import {
  evaluationHeadingStyle,
  evaluationPercentStyle,
  formatEvaluationPercent,
  renderEvaluationPercent,
} from "@/lib/rrhh/evaluation-dashboard"
import {
  CANDIDATE_EVALUATION_AXES,
  buildRadarSeries,
  type CandidateEvaluationAxes,
  type CandidateEvaluationAxisKey,
} from "@/lib/rrhh/candidate-evaluation-report"

export interface EvaluationOverviewRadarProps {
  axesRadar: CandidateEvaluationAxes
  selectedScores: CandidateEvaluationAxes | null
  selectedLabel: string | null
  isLoading: boolean
  className?: string
  forPdf?: boolean
}

const LABEL_KEY: Record<CandidateEvaluationAxisKey, string> = {
  cv: "cv",
  tecnica: "technical",
  psicometrica: "psychometric",
  entrevista: "interview",
}

const SIZE = 280
const CENTER = 140
const RADIUS = 92

function polar(index: number, total: number, value: number): [number, number] {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / total
  const distance = (Math.min(100, Math.max(0, value)) / 100) * RADIUS
  return [
    CENTER + distance * Math.cos(angle),
    CENTER + distance * Math.sin(angle),
  ]
}

function ringPoint(index: number, total: number, ratio: number): [number, number] {
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / total
  const distance = ratio * RADIUS
  return [
    CENTER + distance * Math.cos(angle),
    CENTER + distance * Math.sin(angle),
  ]
}

function polygonPoints(
  values: readonly (number | null)[],
): string | null {
  const placed = values.flatMap((value, index) => {
    if (value === null) return []
    const [x, y] = polar(index, values.length, value)
    return [`${x.toFixed(1)},${y.toFixed(1)}`]
  })
  if (placed.length < 3) return null
  return placed.join(" ")
}

export function EvaluationOverviewRadar({
  axesRadar,
  selectedScores,
  selectedLabel,
  isLoading,
  className = "",
  forPdf = false,
}: EvaluationOverviewRadarProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.radar")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")
  const titleId = useId()
  const series = useMemo(
    () => buildRadarSeries(axesRadar, selectedScores),
    [axesRadar, selectedScores],
  )
  const averageLabel = t("average")
  const candidateLabel = selectedLabel ?? t("candidate")
  const omitted = CANDIDATE_EVALUATION_AXES.filter((key) => axesRadar[key] === null).map(
    (key) => tAxes(LABEL_KEY[key]),
  )

  const summary = CANDIDATE_EVALUATION_AXES.map((key) => {
    const value = axesRadar[key]
    const label = tAxes(LABEL_KEY[key])
    return value === null ? `${label} ${tOverview("emDash")}` : `${label} ${formatEvaluationPercent(value)}`
  }).join(", ")

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card ${
        forPdf ? "p-2 shadow-none" : "p-4 shadow-xs md:p-5"
      } ${className}`}
      style={
        forPdf
          ? { breakInside: "avoid", pageBreakInside: "avoid", boxShadow: "none" }
          : undefined
      }
      {...(forPdf ? { "data-pdf-block": "true" } : {})}
    >
      <h2
        id={titleId}
        className="font-display text-base font-semibold text-foreground"
        style={forPdf ? evaluationHeadingStyle : undefined}
      >
        {t("heading")}
      </h2>
      <div className={forPdf ? "mt-1" : "mt-3"}>
        {isLoading ? (
          <LoadingSkeleton variant="card" rows={2} className="h-72" />
        ) : series.isEmpty ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="font-sans text-sm text-foreground">{t("empty")}</p>
            <AxisReadout axes={axesRadar} />
          </div>
        ) : (
          <div className={`flex flex-col items-center ${forPdf ? "gap-1" : "gap-3"}`}>
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className={forPdf ? "h-[300px] w-[300px]" : "h-72 w-full max-w-md"}
              role="img"
              aria-labelledby={titleId}
              aria-label={`${t("heading")}. ${summary}`}
              data-pdf-chart="true"
            >
              {[0.25, 0.5, 0.75, 1].map((ratio) => (
                <polygon
                  key={ratio}
                  fill="none"
                  stroke="#D4EDCC"
                  strokeWidth="1"
                  points={series.points
                    .map((_, index) => ringPoint(index, series.points.length, ratio).join(","))
                    .join(" ")}
                />
              ))}
              {series.points.map((point, index) => {
                const [x, y] = ringPoint(index, series.points.length, 1)
                return (
                  <line
                    key={point.key}
                    x1={CENTER}
                    y1={CENTER}
                    x2={x}
                    y2={y}
                    stroke="#D4EDCC"
                  />
                )
              })}
              {series.drawAverage
                ? (() => {
                    const points = polygonPoints(series.points.map((point) => point.average))
                    return points ? (
                      <polygon
                        data-radar="average"
                        fill="rgba(110, 185, 64, 0.18)"
                        stroke="#256D35"
                        strokeWidth="2"
                        points={points}
                      />
                    ) : null
                  })()
                : null}
              {series.drawCandidate
                ? (() => {
                    const points = polygonPoints(series.points.map((point) => point.candidate))
                    return points ? (
                      <polygon
                        data-radar="candidate"
                        fill="rgba(87, 88, 91, 0.12)"
                        stroke="#57585B"
                        strokeWidth="2"
                        points={points}
                      />
                    ) : null
                  })()
                : null}
              {series.points.map((point, index) => {
                const [x, y] = ringPoint(index, series.points.length, 1.18)
                return (
                  <text
                    key={point.key}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#57585B"
                    fontSize={forPdf ? "12" : "11"}
                    fontFamily="sans-serif"
                  >
                    {tAxes(LABEL_KEY[point.key])}
                  </text>
                )
              })}
            </svg>
            <div
              className={`flex flex-wrap items-center justify-center font-sans text-foreground ${
                forPdf ? "gap-3 text-[11px]" : "gap-4 text-xs"
              }`}
            >
              {series.drawAverage ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-sm bg-[color:var(--color-green-deep)]" aria-hidden />
                  {averageLabel}
                </span>
              ) : null}
              {series.drawCandidate ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-sm bg-[#57585B]" aria-hidden />
                  {candidateLabel}
                </span>
              ) : null}
            </div>
            <AxisReadout axes={axesRadar} />
            {omitted.length > 0 ? (
              <p className="font-sans text-xs text-foreground">
                {t("omitted", { axes: omitted.join(", ") })}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

function AxisReadout({ axes }: { axes: CandidateEvaluationAxes }) {
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")
  return (
    <dl className="flex flex-wrap justify-center gap-x-4 gap-y-1 font-sans text-xs text-foreground">
      {CANDIDATE_EVALUATION_AXES.map((key) => {
        const value = axes[key]
        return (
          <div key={key} className="flex items-baseline gap-1">
            <dt>{tAxes(LABEL_KEY[key])}</dt>
            <dd className="font-medium" style={evaluationPercentStyle}>
              {value === null ? tOverview("emDash") : renderEvaluationPercent(value)}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
