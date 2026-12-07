"use client"

import { IntegrityChip } from "@/components/pruebas/shared/integrity-risk"
import { useMemo, useState } from "react"
import { useFormatter, useTranslations } from "next-intl"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"

import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import type { ResultsComparisonItem } from "@/lib/api/recruiter-assessments-results"
import {
  paginateComparisonItems,
  sortComparisonItems,
  type ComparisonSortKey,
  type SortDirection,
} from "@/lib/pruebas/results-comparison"

const COLUMNS: readonly ComparisonSortKey[] = [
  "candidateName",
  "bestScorePercent",
  "rawScore",
  "attempts",
  "versionNumber",
  "bestSubmittedAt",
  "status",
]

const STATUS_STYLES = {
  scored: "border-emerald-300 bg-emerald-50 text-emerald-900",
  pending_review: "border-amber-300 bg-amber-50 text-amber-800",
} as const

export interface PruebasResultsComparisonTableProps {
  items: readonly ResultsComparisonItem[]
  onOpen: (item: ResultsComparisonItem) => void
  /** Fila cuyo resultado está abierto debajo de la tabla. */
  activeAssignmentId?: string | null
}

export function PruebasResultsComparisonTable({
  items,
  onOpen,
  activeAssignmentId = null,
}: PruebasResultsComparisonTableProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.table")
  const tPage = useTranslations("PruebasPortal.resultsComparison.pagination")
  const format = useFormatter()

  const [sortKey, setSortKey] = useState<ComparisonSortKey | null>(null)
  const [direction, setDirection] = useState<SortDirection>("desc")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const sorted = useMemo(
    () => (sortKey ? sortComparisonItems(items, sortKey, direction) : [...items]),
    [items, sortKey, direction],
  )
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = useMemo(
    () => paginateComparisonItems(sorted, safePage, pageSize),
    [sorted, safePage, pageSize],
  )

  function toggleSort(key: ComparisonSortKey) {
    if (sortKey === key) {
      setDirection((current) => (current === "asc" ? "desc" : "asc"))
    } else {
      setSortKey(key)
      setDirection(key === "candidateName" ? "asc" : "desc")
    }
    setPage(1)
  }

  function formatDate(value: string | null): string {
    if (!value) return "—"
    return format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
    })
  }

  return (
    <section
      className="flex flex-col gap-3"
      aria-labelledby="results-comparison-table-heading"
      data-testid="results-comparison-table"
    >
      <h2
        id="results-comparison-table-heading"
        className="font-display text-base font-semibold text-foreground"
      >
        {t("title")}
      </h2>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              {COLUMNS.map((key) => {
                const active = sortKey === key
                const Icon = !active
                  ? ArrowUpDown
                  : direction === "asc"
                    ? ArrowUp
                    : ArrowDown
                return (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={
                      active
                        ? direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      data-testid={`results-comparison-sort-${key}`}
                      className="inline-flex min-h-11 items-center gap-1.5 uppercase tracking-wide hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                    >
                      {t(`columns.${key}`)}
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((item) => (
              <tr
                key={item.candidateProfileId}
                className={`cursor-pointer border-b border-border last:border-b-0 hover:bg-muted/30 ${item.assignmentId === activeAssignmentId ? "bg-muted/50" : ""}`}
                data-testid="results-comparison-row"
                data-assignment-id={item.assignmentId}
                aria-current={item.assignmentId === activeAssignmentId ? "true" : undefined}
                onClick={() => onOpen(item)}
              >
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      onOpen(item)
                    }}
                    className="min-h-11 text-left font-sans text-sm font-medium text-foreground underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                  >
                    {item.candidateName}
                  </button>
                </td>
                <td className="px-4 py-3 font-sans text-sm text-foreground">
                  {t("percentValue", { percent: item.bestScorePercent })}
                </td>
                <td className="px-4 py-3 font-sans text-sm text-foreground">
                  {t("scoreValue", { raw: item.rawScore, max: item.maxScore })}
                </td>
                <td className="px-4 py-3 font-sans text-sm text-foreground">
                  {item.attempts}
                </td>
                <td className="px-4 py-3 font-sans text-sm text-foreground">
                  {t("versionValue", { version: item.versionNumber })}
                </td>
                <td className="px-4 py-3 font-sans text-sm text-foreground">
                  {formatDate(item.bestSubmittedAt)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <span
                      data-testid="results-comparison-status"
                      data-status={item.status}
                      className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${STATUS_STYLES[item.status]}`}
                    >
                      {t(`status.${item.status}`)}
                    </span>
                    <IntegrityChip level={item.integrityLevel} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ListPaginationBar
        page={safePage}
        pageSize={pageSize}
        totalCount={sorted.length}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
        labels={{
          perPage: tPage("perPage"),
          pageSizeAria: tPage("pageSizeAria"),
          regionAria: tPage("regionAria"),
          summary: tPage("summary", { page: safePage, totalPages }),
          prev: tPage("prev"),
          next: tPage("next"),
          count: tPage("count", { count: sorted.length }),
        }}
      />
    </section>
  )
}
