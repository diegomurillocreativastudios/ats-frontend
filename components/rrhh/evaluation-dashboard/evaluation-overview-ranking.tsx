"use client"

import { useTranslations } from "next-intl"
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  formatEvaluationPercent,
  getDashboardRankingStates,
  hasAxisData,
  orderEvaluationAxes,
} from "@/lib/rrhh/evaluation-dashboard"
import type {
  EvaluationOverviewSortDir,
  EvaluationOverviewSortKey,
} from "@/lib/rrhh/evaluation-overview"

export interface EvaluationOverviewRankingProps {
  rows: readonly EvaluationDashboardDto[]
  page: number
  pageSize: number
  totalCount: number
  selectedId: string | null
  hoveredId: string | null
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  isLoading: boolean
  onSelect: (applicationId: string) => void
  onHover: (applicationId: string | null) => void
  onSortChange: (sort: EvaluationOverviewSortKey) => void
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  /** Position column is meaningful only inside one vacancy. Mixed lists show rank within each vacancy. */
  singleVacancy?: boolean
  className?: string
}

const RANK_GRID =
  "grid grid-cols-[84px_minmax(0,1.8fr)_84px_76px_96px] items-center gap-3"

const AXIS_COLOR: Record<string, string> = {
  cv: "var(--eval-axis-cv)",
  technical: "var(--eval-axis-technical)",
  psychometric: "var(--eval-axis-psychometric)",
  interview: "var(--eval-axis-interview)",
}

function MiniBars({ dashboard }: { dashboard: EvaluationDashboardDto }) {
  const axes = orderEvaluationAxes(dashboard.axes)
  return (
    <div className="flex h-[34px] items-end gap-1" aria-hidden>
      {axes.map((axis) => {
        const has = hasAxisData(axis)
        if (!has) {
          return (
            <span
              key={axis.key}
              className="inline-block h-3 w-[14px] rounded-sm border border-dashed border-muted-foreground/70"
            />
          )
        }
        return (
          <span
            key={axis.key}
            className="inline-block w-[14px] rounded-sm"
            style={{
              height: `${axis.percent! * 0.32}px`,
              backgroundColor: AXIS_COLOR[axis.key],
            }}
          />
        )
      })}
    </div>
  )
}

function ChangeIcon({ change }: { change: number | null }) {
  if (change === null) return <Minus className="size-3.5 text-muted-foreground" aria-hidden />
  if (change > 0) {
    return (
      <ArrowUpRight
        className="size-3.5"
        style={{ color: "var(--color-green-deep)" }}
        aria-hidden
      />
    )
  }
  if (change < 0) {
    return <ArrowDownRight className="size-3.5 text-destructive" aria-hidden />
  }
  return <Minus className="size-3.5 text-muted-foreground" aria-hidden />
}

function SortHeader({
  label,
  column,
  sortBy,
  sortDir,
  onSortChange,
  title,
}: {
  label: string
  column: EvaluationOverviewSortKey
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  onSortChange: (sort: EvaluationOverviewSortKey) => void
  title?: string
}) {
  const active = sortBy === column
  return (
    <button
      type="button"
      className="whitespace-nowrap hover:text-foreground"
      title={title}
      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
      onClick={() => onSortChange(column)}
    >
      {label}
      {active ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
    </button>
  )
}

export function EvaluationOverviewRanking({
  rows,
  page,
  pageSize,
  totalCount,
  selectedId,
  hoveredId,
  sortBy,
  sortDir,
  isLoading,
  onSelect,
  onHover,
  onSortChange,
  onPageChange,
  onPageSizeChange,
  singleVacancy = false,
  className = "",
}: EvaluationOverviewRankingProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tDash = useTranslations("PruebasPortal.evaluationDashboard")

  const totalPages = Math.max(1, Math.ceil(totalCount / Math.max(1, pageSize)))
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, totalCount)

  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-foreground">
          {t("heading")}
        </h2>
      </div>

      {isLoading ? (
        <LoadingSkeleton variant="list" rows={6} className="mt-4" />
      ) : rows.length === 0 ? (
        <p className="mt-6 text-center font-sans text-sm text-muted-foreground">
          {tOverview("noData")}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[540px]" role="table">
            <div
              role="row"
              className={`${RANK_GRID} border-b border-border pb-2 font-sans text-xs font-medium text-muted-foreground`}
            >
              <div role="columnheader">
                <SortHeader
                  label={t("position")}
                  column="finalPosition"
                  sortBy={sortBy}
                  sortDir={sortDir}
                  onSortChange={onSortChange}
                  title={t("approximationNote")}
                />
              </div>
              <div role="columnheader" className="min-w-0">
                <SortHeader
                  label={t("name")}
                  column="name"
                  sortBy={sortBy}
                  sortDir={sortDir}
                  onSortChange={onSortChange}
                />
              </div>
              <div role="columnheader">
                <SortHeader
                  label={t("overall")}
                  column="overall"
                  sortBy={sortBy}
                  sortDir={sortDir}
                  onSortChange={onSortChange}
                />
              </div>
              <div role="columnheader">{t("axes")}</div>
              <div role="columnheader">{t("status")}</div>
            </div>
            {rows.map((row) => {
              const states = getDashboardRankingStates(row)
              const isActive =
                row.applicationId === selectedId ||
                row.applicationId === hoveredId
              const provisional =
                row.axes.some((axis) => axis.provisional) ||
                row.tests.some((test) => test.provisional)
              const missingAxes = orderEvaluationAxes(row.axes).some(
                (axis) => !hasAxisData(axis),
              )
              const ranked =
                states.final === "ranked" && row.ranking.finalPosition !== null
              const context = singleVacancy
                ? row.vacancyTitle
                : ranked
                  ? t("rankInVacancy", {
                      position: row.ranking.finalPosition ?? 0,
                      total: row.ranking.finalRankedCount,
                      vacancy: row.vacancyTitle,
                    })
                  : row.vacancyTitle
              return (
                <div
                  key={row.applicationId}
                  role="row"
                  className={`${RANK_GRID} cursor-pointer border-b border-border/70 py-2.5 font-sans text-sm transition-colors ${
                    isActive ? "bg-ats-arena" : "hover:bg-muted/60"
                  }`}
                  onClick={() => onSelect(row.applicationId)}
                  onMouseEnter={() => onHover(row.applicationId)}
                  onMouseLeave={() => onHover(null)}
                >
                  <div role="cell" className="whitespace-nowrap text-xs tabular-nums">
                    {singleVacancy ? (
                      <span className="inline-flex items-center gap-0.5">
                        <span
                          title={
                            states.initial === "no_score"
                              ? t("noScoreTitle")
                              : states.initial === "out_of_ranking"
                                ? t("outOfRankingTitle")
                                : undefined
                          }
                        >
                          {states.initial === "ranked" &&
                          row.ranking.initialPosition !== null
                            ? `#${row.ranking.initialPosition}`
                            : tOverview("emDash")}
                        </span>
                        <ChangeIcon change={row.ranking.positionChange} />
                        <span
                          title={
                            states.final === "no_score"
                              ? t("noScoreTitle")
                              : states.final === "out_of_ranking"
                                ? t("outOfRankingTitle")
                                : undefined
                          }
                        >
                          {ranked
                            ? `#${row.ranking.finalPosition}`
                            : tOverview("emDash")}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{tOverview("emDash")}</span>
                    )}
                  </div>
                  <div role="cell" className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {row.candidateName}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {context}
                    </span>
                  </div>
                  <div
                    role="cell"
                    className="whitespace-nowrap tabular-nums font-medium text-foreground"
                  >
                    {row.overallPercent !== null &&
                    Number.isFinite(row.overallPercent)
                      ? formatEvaluationPercent(row.overallPercent)
                      : tOverview("emDash")}
                  </div>
                  <div role="cell">
                    <MiniBars dashboard={row} />
                  </div>
                  <div role="cell" className="flex min-w-0 flex-col items-start gap-1">
                    {provisional ? (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-tight text-muted-foreground">
                        {tDash("axes.provisional")}
                      </span>
                    ) : null}
                    {missingAxes ? (
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-tight text-muted-foreground">
                        {t("missingAxes")}
                      </span>
                    ) : null}
                    {!provisional && !missingAxes ? (
                      <span className="text-muted-foreground">{tOverview("emDash")}</span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <p className="mt-3 font-sans text-xs text-muted-foreground">
        {t("approximationNote")}
      </p>

      {!isLoading && totalCount > 0 ? (
        <div className="mt-4">
          <ListPaginationBar
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            labels={{
              perPage: tOverview("pagination.perPage"),
              pageSizeAria: tOverview("pagination.pageSizeAria"),
              regionAria: tOverview("pagination.regionAria"),
              summary: tOverview("pagination.summary", { page, totalPages }),
              prev: tOverview("pagination.prev"),
              next: tOverview("pagination.next"),
              count: tOverview("pagination.count", {
                from,
                to,
                total: totalCount,
              }),
            }}
          />
        </div>
      ) : null}
    </section>
  )
}
