"use client"

import { useId, useMemo } from "react"
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
} from "recharts"

import type { AssessmentGlobalCompetency } from "@/lib/api/recruiter-application-assessments"

export interface CompetencyRadarChartProps {
  competencies: readonly AssessmentGlobalCompetency[]
  thresholdPercent: number
  thresholdLabel?: string
  candidateLabel?: string
}

interface RadarPoint {
  subject: string
  fullName: string
  score: number
  threshold: number
  weightPercent: number
  earned: number
  max: number
  hasPending: boolean
  meetsThreshold: boolean
}

const COLOR_PASS = "#256D35"
const COLOR_PASS_FILL = "#6EB940"
const COLOR_FAIL = "#DC2626"
const COLOR_THRESHOLD_STROKE = "#75767A"
const COLOR_GRID = "#D4EDCC"

function truncateAxisLabel(name: string, maxLength = 16): string {
  return name.length > maxLength ? `${name.slice(0, maxLength - 1)}…` : name
}

function renderRadarTooltip({ active, payload }: TooltipContentProps) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload as RadarPoint | undefined
  if (!point) return null

  return (
    <div className="rounded-lg border border-[#D4EDCC] bg-white p-3 font-sans text-xs text-[#57585B] shadow-md">
      <p
        className={`font-semibold ${point.meetsThreshold ? "text-[#256D35]" : "text-[#DC2626]"}`}
      >
        {point.fullName}
      </p>
      <p className="mt-1 tabular-nums">
        Resultado:{" "}
        <strong
          className={point.meetsThreshold ? "text-[#256D35]" : "text-[#DC2626]"}
        >
          {point.score.toFixed(1)}%
        </strong>{" "}
        ({point.earned}/{point.max} pts)
      </p>
      <p className="tabular-nums text-[#75767A]">
        Peso {point.weightPercent}% · Umbral {point.threshold}%
      </p>
      {point.hasPending ? (
        <p className="mt-1 font-medium text-amber-800">
          Incluye preguntas pendientes
        </p>
      ) : null}
    </div>
  )
}

interface AngleTickProps {
  x?: number | string
  y?: number | string
  textAnchor?: "start" | "middle" | "end" | "inherit"
  payload?: { value?: string }
  pointsBySubject: Map<string, RadarPoint>
}

function CustomAngleTick({
  x = 0,
  y = 0,
  textAnchor = "middle",
  payload,
  pointsBySubject,
}: AngleTickProps) {
  const subject = payload?.value ?? ""
  const point = pointsBySubject.get(subject)
  const scoreColor = point?.meetsThreshold ? COLOR_PASS : COLOR_FAIL

  return (
    <g transform={`translate(${Number(x)},${Number(y)})`}>
      <text
        x={0}
        y={-4}
        textAnchor={textAnchor}
        fill="#57585B"
        fontSize={12}
        fontWeight={600}
      >
        {subject}
      </text>
      {point ? (
        <text
          x={0}
          y={11}
          textAnchor={textAnchor}
          fill={scoreColor}
          fontSize={11}
          fontWeight={700}
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {point.score.toFixed(0)}%
        </text>
      ) : null}
    </g>
  )
}

interface RadarDotProps {
  cx?: number
  cy?: number
  payload?: RadarPoint
}

function CustomRadarDot({ cx, cy, payload }: RadarDotProps) {
  if (cx == null || cy == null || !payload) return null
  const fill = payload.meetsThreshold ? COLOR_PASS : COLOR_FAIL
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4.5}
      fill={fill}
      stroke="#FFFFFF"
      strokeWidth={2}
    />
  )
}

/**
 * Multi-axis competency radar chart (Evalart-style) with color-coded vertex
 * markers (green >= threshold, red < threshold) and inline spoke scores.
 */
export function CompetencyRadarChart({
  competencies,
  thresholdPercent,
  thresholdLabel = "Umbral",
  candidateLabel = "Candidato",
}: CompetencyRadarChartProps) {
  const gradientId = `radar-fill-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`

  const data = useMemo<RadarPoint[]>(
    () =>
      competencies.map((c) => ({
        subject: truncateAxisLabel(c.name),
        fullName: c.name,
        score: Number(c.percent.toFixed(1)),
        threshold: thresholdPercent,
        weightPercent: c.weightPercent,
        earned: c.earned,
        max: c.max,
        hasPending: c.hasPending,
        meetsThreshold: c.percent >= thresholdPercent,
      })),
    [competencies, thresholdPercent],
  )

  const pointsBySubject = useMemo(
    () => new Map(data.map((d) => [d.subject, d])),
    [data],
  )

  if (data.length === 0) {
    return (
      <p className="py-8 text-center font-sans text-sm text-[#75767A]">
        No hay competencias registradas para graficar.
      </p>
    )
  }

  if (data.length < 3) {
    return (
      <div
        className="flex flex-col gap-3 py-2"
        data-testid="competency-bars-fallback"
      >
        {data.map((item) => (
          <div key={item.fullName} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#57585B]">
                {item.fullName}{" "}
                <span className="text-[#75767A]">({item.weightPercent}%)</span>
              </span>
              <span
                className={`font-bold tabular-nums ${item.meetsThreshold ? "text-[#256D35]" : "text-[#DC2626]"}`}
              >
                {item.score.toFixed(0)}%
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#E8F5E0]">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${item.meetsThreshold ? "bg-[#6EB940]" : "bg-[#DC2626]"}`}
                style={{
                  width: `${Math.min(100, Math.max(0, item.score))}%`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div
      className="h-[340px] w-full min-w-0"
      role="img"
      aria-label={`Mapa radial de competencias: ${data.map((d) => `${d.fullName} ${d.score}%`).join(", ")}`}
      data-testid="competency-radar-chart"
    >
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="64%" data={data}>
          <defs>
            <radialGradient id={gradientId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={COLOR_PASS_FILL} stopOpacity={0.18} />
              <stop offset="100%" stopColor={COLOR_PASS} stopOpacity={0.42} />
            </radialGradient>
          </defs>
          <PolarGrid stroke={COLOR_GRID} gridType="polygon" />
          <PolarAngleAxis
            dataKey="subject"
            tick={(props) => (
              <CustomAngleTick
                {...props}
                pointsBySubject={pointsBySubject}
              />
            )}
          />
          <PolarRadiusAxis
            angle={54}
            domain={[0, 100]}
            tickCount={5}
            tick={{ fill: "#75767A", fontSize: 10 }}
          />
          <Radar
            name={thresholdLabel}
            dataKey="threshold"
            stroke={COLOR_THRESHOLD_STROKE}
            strokeDasharray="5 4"
            fill="transparent"
            strokeWidth={1.5}
            isAnimationActive
            animationDuration={450}
            animationEasing="ease-out"
          />
          <Radar
            name={candidateLabel}
            dataKey="score"
            stroke={COLOR_PASS}
            fill={`url(#${gradientId})`}
            strokeWidth={2.5}
            dot={<CustomRadarDot />}
            activeDot={{ r: 6, strokeWidth: 2, stroke: "#FFFFFF" }}
            isAnimationActive
            animationDuration={650}
            animationEasing="ease-out"
          />
          <Tooltip content={renderRadarTooltip} />
          <Legend
            wrapperStyle={{ fontSize: "12px", paddingTop: "12px" }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
