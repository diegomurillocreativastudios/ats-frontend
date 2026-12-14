"use client"

import { useMemo, useState, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import type {
  EvaluationDashboardDistributionBucketDto,
  EvaluationDashboardDto,
  EvaluationDashboardVacancyAggregateDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import {
  EVALUATION_AXIS_ORDER,
  formatEvaluationPercent,
} from "@/lib/rrhh/evaluation-dashboard"
import {
  OVERVIEW_VACANCY_PREVIEW_LIMIT,
  rankOverviewVacancies,
  splitEvaluationDistribution,
} from "@/lib/rrhh/evaluation-overview"

function Card({
  title,
  isLoading,
  children,
  className = "",
}: {
  title: string
  isLoading?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
      aria-busy={isLoading || undefined}
    >
      <h2 className="font-display text-base font-semibold text-foreground">
        {title}
      </h2>
      <div className="mt-3 min-h-0 flex-1">
        {isLoading ? <LoadingSkeleton variant="list" rows={4} /> : children}
      </div>
    </section>
  )
}

function EmptyHint() {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  return (
    <p className="py-8 text-center font-sans text-sm text-muted-foreground">
      {t("noData")}
    </p>
  )
}

/** Normalizes a free-form testsByStatus map into the fixed display buckets, tolerant of casing. */
function normalizeStatusCounts(record: Record<string, number>): {
  completed: number
  pending: number
  expired: number
  cancelled: number
} {
  const counts = { completed: 0, pending: 0, expired: 0, cancelled: 0 }
  for (const [rawKey, value] of Object.entries(record)) {
    const key = rawKey.toLowerCase().replace(/[^a-z]/g, "")
    if (key === "completed") counts.completed += value
    else if (key === "pending" || key === "inprogress") counts.pending += value
    else if (key === "expired") counts.expired += value
    else if (key === "cancelled" || key === "canceled") counts.cancelled += value
  }
  return counts
}

function HistogramChart({
  distribution,
}: {
  distribution: readonly EvaluationDashboardDistributionBucketDto[]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const { bins, noneCount } = useMemo(
    () => splitEvaluationDistribution(distribution),
    [distribution],
  )
  const hasData = bins.some((bin) => bin.count > 0) || noneCount > 0
  if (!hasData) return <EmptyHint />
  return (
    <div className="flex flex-col gap-3">
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bins}>
            <CartesianGrid strokeDasharray="3 3" stroke="#D4EDCC" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#75767A" }} />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 10, fill: "#75767A" }}
            />
            <Tooltip />
            <Bar dataKey="count" fill="#6EB940" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 font-sans text-xs text-muted-foreground">
        <span>{t("noData")}</span>
        <span className="font-semibold tabular-nums text-foreground">
          {noneCount}
        </span>
      </p>
    </div>
  )
}

function vacancyHasTestData(
  vacancy: EvaluationDashboardVacancyAggregateDto,
): boolean {
  return Object.values(vacancy.testsByStatus).some((count) => count > 0)
}

function vacancyHasAxisData(
  vacancy: EvaluationDashboardVacancyAggregateDto,
): boolean {
  return vacancy.axes.some(
    (axis) => axis.avgPercent !== null && Number.isFinite(axis.avgPercent),
  )
}

function VacancyExpandControl({
  total,
  expanded,
  onToggle,
}: {
  total: number
  expanded: boolean
  onToggle: () => void
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  if (total <= OVERVIEW_VACANCY_PREVIEW_LIMIT) return null
  return (
    <button
      type="button"
      className="mt-3 inline-flex min-h-11 items-center font-sans text-sm font-medium text-vo-purple hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {expanded
        ? t("viewFewerVacancies")
        : t("viewAllVacancies", { count: total })}
    </button>
  )
}

function StatusStacks({
  byVacancy,
}: {
  byVacancy: readonly EvaluationDashboardVacancyAggregateDto[]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  const [expanded, setExpanded] = useState(false)
  const ranked = useMemo(
    () => rankOverviewVacancies(byVacancy, vacancyHasTestData),
    [byVacancy],
  )
  const visible = expanded
    ? ranked
    : ranked.slice(0, OVERVIEW_VACANCY_PREVIEW_LIMIT)
  if (ranked.length === 0) return <EmptyHint />

  return (
    <div>
      <ul
        className={`flex flex-col gap-3 ${
          expanded ? "max-h-[420px] overflow-y-auto" : ""
        }`}
      >
      {visible.map((vacancy) => {
        const counts = normalizeStatusCounts(vacancy.testsByStatus)
        const total =
          counts.completed + counts.pending + counts.expired + counts.cancelled
        if (total === 0) return null
        const segments = [
          {
            key: "completed",
            count: counts.completed,
            label: t("statusCompleted"),
            color: "#256D35",
          },
          {
            key: "pending",
            count: counts.pending,
            label: t("statusPending"),
            color: "#6EB940",
          },
          {
            key: "expired",
            count: counts.expired,
            label: t("statusExpired"),
            color: "#454648",
          },
          {
            key: "cancelled",
            count: counts.cancelled,
            label: t("statusCancelled"),
            color: "#75767A",
          },
        ].filter((segment) => segment.count > 0)

        return (
          <li key={vacancy.vacancyId}>
            <p className="mb-1 font-sans text-sm font-medium text-foreground">
              {vacancy.vacancyTitle}
            </p>
            <div className="flex h-7 w-full overflow-hidden rounded-md bg-muted">
              {segments.map((segment) => {
                const pct = Math.round((segment.count / total) * 100)
                return (
                  <div
                    key={segment.key}
                    className="flex items-center justify-center px-1 font-sans text-[10px] font-medium text-white"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: segment.color,
                      minWidth: pct > 0 ? "1.5rem" : 0,
                    }}
                    title={`${segment.label}: ${segment.count} (${pct}%)`}
                  >
                    {pct >= 12 ? `${pct}%` : null}
                  </div>
                )
              })}
            </div>
          </li>
        )
      })}
      </ul>
      <VacancyExpandControl
        total={ranked.length}
        expanded={expanded}
        onToggle={() => setExpanded((current) => !current)}
      />
    </div>
  )
}

function AxisMatrix({
  byVacancy,
}: {
  byVacancy: readonly EvaluationDashboardVacancyAggregateDto[]
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")
  const [expanded, setExpanded] = useState(false)
  const ranked = useMemo(
    () => rankOverviewVacancies(byVacancy, vacancyHasAxisData),
    [byVacancy],
  )
  const visible = expanded
    ? ranked
    : ranked.slice(0, OVERVIEW_VACANCY_PREVIEW_LIMIT)
  if (ranked.length === 0) return <EmptyHint />

  return (
    <div>
      <div
        className={`overflow-x-auto ${
          expanded ? "max-h-[420px] overflow-y-auto" : ""
        }`}
      >
      <table className="w-full min-w-[28rem] border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-card">
          <tr className="border-b border-border font-sans text-xs text-muted-foreground">
            <th className="py-2 pr-2 font-medium" />
            {EVALUATION_AXIS_ORDER.map((axis) => (
              <th key={axis} className="px-2 py-2 text-center font-medium">
                {tAxes(axis)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => {
            const byKey = new Map(row.axes.map((axis) => [axis.key, axis]))
            return (
              <tr key={row.vacancyId} className="border-b border-border/70">
                <td className="py-2 pr-2 font-sans text-sm font-medium text-foreground">
                  {row.vacancyTitle}
                </td>
                {EVALUATION_AXIS_ORDER.map((axisKey) => {
                  const axis = byKey.get(axisKey)
                  const value = axis?.avgPercent ?? null
                  const intensity =
                    value === null ? 0 : Math.min(1, Math.max(0, value / 100))
                  return (
                    <td key={axisKey} className="px-2 py-2 text-center">
                      <span
                        className="inline-flex min-w-[3.5rem] justify-center rounded-md px-2 py-1 font-sans text-xs tabular-nums"
                        title={
                          axis
                            ? t("sampleCount", { count: axis.sampleCount })
                            : undefined
                        }
                        style={
                          value === null
                            ? undefined
                            : {
                                backgroundColor: `rgba(110, 185, 64, ${0.12 + intensity * 0.55})`,
                                color: "#256D35",
                              }
                        }
                      >
                        {value === null
                          ? t("emDash")
                          : formatEvaluationPercent(value)}
                      </span>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>
      <VacancyExpandControl
        total={ranked.length}
        expanded={expanded}
        onToggle={() => setExpanded((current) => !current)}
      />
    </div>
  )
}

function collectTraitColumns(
  rows: readonly EvaluationDashboardDto[],
): { key: string; displayName: string }[] {
  const seen = new Map<string, string>()
  for (const row of rows) {
    for (const trait of row.psychometricTraits) {
      if (!seen.has(trait.key)) seen.set(trait.key, trait.displayName)
    }
  }
  return Array.from(seen.entries()).map(([key, displayName]) => ({
    key,
    displayName,
  }))
}

function TraitHeatmap({
  rows,
  hoveredId,
}: {
  rows: readonly EvaluationDashboardDto[]
  hoveredId: string | null
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tLevels = useTranslations(
    "PruebasPortal.evaluationDashboard.psychometricTraits.levels",
  )
  const columns = useMemo(() => collectTraitColumns(rows), [rows])

  if (columns.length === 0 || rows.length === 0) return <EmptyHint />

  const levelClass = {
    low: "bg-muted text-muted-foreground",
    medium: "bg-ats-arena text-foreground",
    high: "bg-[color:var(--color-green-primary)]/25 text-[color:var(--color-green-deep)]",
  } as const

  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full min-w-[32rem] border-collapse text-left">
        <thead className="sticky top-0 bg-card">
          <tr className="border-b border-border font-sans text-xs text-muted-foreground">
            <th className="sticky left-0 bg-card py-2 pr-2 font-medium">
              {t("ranking.name")}
            </th>
            {columns.map((column) => (
              <th key={column.key} className="px-2 py-2 text-center font-medium">
                {column.displayName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const byKey = new Map(
              row.psychometricTraits.map((trait) => [trait.key, trait]),
            )
            const highlighted = row.applicationId === hoveredId
            return (
              <tr
                key={row.applicationId}
                className={`border-b border-border/70 ${
                  highlighted ? "bg-ats-arena" : ""
                }`}
              >
                <td className="sticky left-0 bg-inherit py-2 pr-2 font-sans text-sm font-medium text-foreground">
                  {row.candidateName}
                </td>
                {columns.map((column) => {
                  const trait = byKey.get(column.key)
                  return (
                    <td key={column.key} className="px-2 py-2 text-center">
                      {trait ? (
                        <span
                          className={`inline-flex min-w-[3rem] justify-center rounded-md px-2 py-1 font-sans text-[10px] font-medium ${
                            levelClass[
                              trait.level as keyof typeof levelClass
                            ] ?? levelClass.medium
                          }`}
                        >
                          {tLevels(trait.level)}
                        </span>
                      ) : (
                        <span className="font-sans text-xs text-muted-foreground">
                          {t("noData")}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function EvaluationOverviewHistogram({
  distribution,
  isLoading,
  className,
}: {
  distribution: readonly EvaluationDashboardDistributionBucketDto[]
  isLoading: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  return (
    <Card title={t("histogram")} isLoading={isLoading} className={className}>
      <HistogramChart distribution={distribution} />
    </Card>
  )
}

export function EvaluationOverviewStatusStacks({
  byVacancy,
  isLoading,
  className,
}: {
  byVacancy: readonly EvaluationDashboardVacancyAggregateDto[]
  isLoading: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  return (
    <Card title={t("status")} isLoading={isLoading} className={className}>
      <StatusStacks byVacancy={byVacancy} />
    </Card>
  )
}

export function EvaluationOverviewAxisMatrix({
  byVacancy,
  isLoading,
  className,
}: {
  byVacancy: readonly EvaluationDashboardVacancyAggregateDto[]
  isLoading: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  return (
    <Card title={t("matrix")} isLoading={isLoading} className={className}>
      <AxisMatrix byVacancy={byVacancy} />
    </Card>
  )
}

export function EvaluationOverviewTraitHeatmap({
  rows,
  hoveredId,
  isLoading,
  className,
}: {
  rows: readonly EvaluationDashboardDto[]
  hoveredId: string | null
  isLoading: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.charts")
  return (
    <Card title={t("heatmap")} isLoading={isLoading} className={className}>
      <TraitHeatmap rows={rows} hoveredId={hoveredId} />
    </Card>
  )
}
