"use client"

import { IntegrityChip } from "@/components/pruebas/shared/integrity-risk"
import { ProfileFitCountsLabel } from "@/components/pruebas/results/psychometric-profile-fit"
import { useEffect, useRef, useState } from "react"
import { useFormatter, useTranslations } from "next-intl"

import { PruebasResultsDetailPanel } from "@/components/pruebas/results/pruebas-results-detail-panel"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import {
  classifyPsychometricRespondentsError,
  fetchPsychometricRespondents,
  PSYCHOMETRIC_DEFAULT_PAGE_SIZE,
  PSYCHOMETRIC_ORDER_OPTIONS,
  type PsychometricRespondentItem,
  type PsychometricRespondents,
  type PsychometricRespondentsOrderBy,
  type PsychometricValidityStatus,
} from "@/lib/api/recruiter-assessments-results"

const SEARCH_DEBOUNCE_MS = 300

const CONTROL_CLASS =
  "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-sans text-sm text-foreground shadow-sm transition-colors hover:border-vo-purple/60 focus:outline-none focus-visible:border-vo-purple focus-visible:ring-2 focus-visible:ring-vo-purple/30"

const RETRY_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

// Validity is informative only: never red, never a verdict.
const VALIDITY_STYLES: Record<PsychometricValidityStatus, string> = {
  reliable: "border-slate-300 bg-slate-100 text-slate-800",
  caution: "border-orange-300 bg-orange-50 text-orange-950",
  incomplete: "border-slate-300 bg-slate-50 text-slate-600",
}

const STATUS_STYLES = {
  scored: "border-slate-300 bg-slate-100 text-slate-800",
  pending_review: "border-orange-300 bg-orange-50 text-orange-950",
} as const

export interface PruebasResultsPsychometricPanelProps {
  vacancyId: string
  testId: string
  testVersionId: string
  testTitle?: string | null
}

export function PruebasResultsPsychometricPanel({
  vacancyId,
  testId,
  testVersionId,
  testTitle = null,
}: PruebasResultsPsychometricPanelProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.psychometric")
  const tPage = useTranslations("PruebasPortal.resultsComparison.pagination")
  const tErrors = useTranslations("PruebasPortal.resultsComparison.errors")
  const tFit = useTranslations("PsychometricProfile.fit")
  const format = useFormatter()

  const [orderBy, setOrderBy] =
    useState<PsychometricRespondentsOrderBy>("date_desc")
  const [searchInput, setSearchInput] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PSYCHOMETRIC_DEFAULT_PAGE_SIZE)
  const [reloadToken, setReloadToken] = useState(0)

  const [data, setData] = useState<PsychometricRespondents | null>(null)
  const [isFetching, setIsFetching] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [openItem, setOpenItem] = useState<PsychometricRespondentItem | null>(
    null,
  )
  const latestRequest = useRef(0)

  // A different selection starts again on page 1.
  const selectionKey = `${testId}|${vacancyId}|${testVersionId}`
  const lastSelection = useRef(selectionKey)
  useEffect(() => {
    if (lastSelection.current !== selectionKey) {
      lastSelection.current = selectionKey
      setPage(1)
    }
  }, [selectionKey])

  useEffect(() => {
    const handle = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [searchInput])

  useEffect(() => {
    latestRequest.current += 1
    const requestId = latestRequest.current
    setIsFetching(true)
    setErrorMessage(null)
    fetchPsychometricRespondents({
      vacancyId,
      testId,
      testVersionId,
      orderBy,
      search,
      page,
      pageSize,
    })
      .then((result) => {
        if (requestId === latestRequest.current) setData(result)
      })
      .catch((error: unknown) => {
        if (requestId !== latestRequest.current) return
        setData(null)
        const kind = classifyPsychometricRespondentsError(error)
        setErrorMessage(
          kind === "invalid_order"
            ? t("errors.invalidOrder")
            : kind === "not_found"
              ? t("errors.notFound")
              : tErrors("generic"),
        )
      })
      .finally(() => {
        if (requestId === latestRequest.current) setIsFetching(false)
      })
  }, [
    vacancyId,
    testId,
    testVersionId,
    orderBy,
    search,
    page,
    pageSize,
    reloadToken,
    t,
    tErrors,
  ])

  function formatDate(value: string | null): string {
    if (!value) return "—"
    return format.dateTime(new Date(value), {
      dateStyle: "medium",
      timeStyle: "short",
    })
  }

  const totalCount = data?.totalCount ?? 0
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  return (
    <div className="flex flex-col gap-4" data-testid="psychometric-panel">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="psychometric-search"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("searchLabel")}
          </label>
          <input
            id="psychometric-search"
            type="search"
            className={CONTROL_CLASS}
            placeholder={t("searchPlaceholder")}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="psychometric-order"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("orderBy")}
          </label>
          <select
            id="psychometric-order"
            className={CONTROL_CLASS}
            value={orderBy}
            onChange={(event) => {
              setOrderBy(event.target.value as PsychometricRespondentsOrderBy)
              setPage(1)
            }}
          >
            {PSYCHOMETRIC_ORDER_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {t(`order.${option}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMessage ? (
        <ErrorState
          title={tErrors("title")}
          description={errorMessage}
          action={
            <button
              type="button"
              className={RETRY_CLASS}
              onClick={() => setReloadToken((token) => token + 1)}
            >
              {tErrors("retry")}
            </button>
          }
        />
      ) : null}

      {!data && isFetching && !errorMessage ? (
        <LoadingSkeleton rows={4} />
      ) : null}

      {data && !errorMessage ? (
        <div
          className={`flex flex-col gap-3 transition-opacity ${isFetching ? "opacity-60" : ""}`}
          aria-busy={isFetching}
        >
          <p
            className="font-sans text-sm text-foreground"
            data-testid="psychometric-count"
          >
            {t("count", { count: data.totalCount })}
          </p>
          {data.truncated ? (
            <p
              role="status"
              className="rounded-md border border-orange-300 bg-orange-50 px-4 py-3 font-sans text-sm text-orange-950"
            >
              {t("truncated", { shown: data.items.length, total: data.totalCount })}
            </p>
          ) : null}
          {data.items.length === 0 ? (
            <EmptyState title={t("empty")} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    {(
                      [
                        "candidate",
                        "attempts",
                        "lastSubmitted",
                        "status",
                        "validity",
                        "profileFit",
                        "aiSummary",
                      ] as const
                    ).map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                      >
                        {column === "profileFit"
                          ? tFit("column")
                          : t(`columns.${column}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr
                      key={item.candidateProfileId}
                      className="cursor-pointer border-b border-border last:border-b-0 hover:bg-muted/30"
                      data-testid="psychometric-row"
                      data-assignment-id={item.assignmentId}
                      onClick={() => setOpenItem(item)}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            setOpenItem(item)
                          }}
                          className="min-h-11 text-left font-sans text-sm font-medium text-foreground underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                        >
                          {item.candidateName}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-sans text-sm text-foreground">
                        {item.attempts}
                      </td>
                      <td className="px-4 py-3 font-sans text-sm text-foreground">
                        {formatDate(item.lastSubmittedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span
                            data-status={item.status}
                            className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${STATUS_STYLES[item.status]}`}
                          >
                            {t(`status.${item.status}`)}
                          </span>
                          <IntegrityChip level={item.integrityLevel} />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {item.validityStatus ? (
                          <span
                            data-testid="psychometric-validity-chip"
                            data-validity={item.validityStatus}
                            className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${VALIDITY_STYLES[item.validityStatus]}`}
                          >
                            {t(`validity.${item.validityStatus}`)}
                          </span>
                        ) : (
                          <span className="font-sans text-sm text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <ProfileFitCountsLabel counts={item.profileFit} />
                      </td>
                      <td className="px-4 py-3 font-sans text-sm text-foreground">
                        {item.hasAiSummary ? t("aiSummary.generated") : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ListPaginationBar
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
            labels={{
              perPage: tPage("perPage"),
              pageSizeAria: tPage("pageSizeAria"),
              regionAria: tPage("regionAria"),
              summary: tPage("summary", { page, totalPages }),
              prev: tPage("prev"),
              next: tPage("next"),
              count: tPage("count", { count: totalCount }),
            }}
          />
        </div>
      ) : null}

      {openItem ? (
        <PruebasResultsDetailPanel
          assignmentId={openItem.assignmentId}
          candidateName={openItem.candidateName}
          kind="psychometric"
          testTitle={testTitle}
          onClose={() => {
            setOpenItem(null)
            // A summary may have been generated: refresh `hasAiSummary`.
            setReloadToken((token) => token + 1)
          }}
        />
      ) : null}
    </div>
  )
}
