"use client"

import Link, { useLinkStatus } from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"

import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PageLoader from "@/components/ui/PageLoader"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import {
  AI_GRADING_REFRESH_MS,
  isAiGradingActive,
  listReviewQueue,
  resolveReviewErrorMessage,
  type ReviewQueueItem,
} from "@/lib/api/recruiter-assessments-reviews"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const SEARCH_DEBOUNCE_MS = 350

/** Full-screen loader shown while the navigation to the detail is in flight. */
function NavigationLoader() {
  const { pending } = useLinkStatus()
  return pending ? <PageLoader /> : null
}

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-foreground/30 bg-background px-3 shadow-sm hover:border-foreground/50 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

interface QueueFilters {
  query: string
  vacancyId: string | null
}

const EMPTY_FILTERS: QueueFilters = { query: "", vacancyId: null }

function filtersHaveValues(filters: QueueFilters): boolean {
  return Boolean(filters.query.trim() || filters.vacancyId)
}

/** T2855: estado de la calificación con IA del intento; nada si no hubo IA. */
function AiGradingBadge({ status }: { status: ReviewQueueItem["aiGradingStatus"] }) {
  const t = useTranslations("PruebasPortal.review.ai.queue")
  if (!status) return null
  return (
    <span
      data-testid="review-ai-status"
      data-ai-grading={status}
      className={`mt-1 block w-fit rounded-full border px-2 py-0.5 font-sans text-xs font-medium ${
        status === "failed"
          ? "border-amber-300 bg-amber-50 text-amber-900"
          : "border-border bg-muted text-foreground"
      }`}
    >
      {t(status)}
    </span>
  )
}

export function PruebasReviewQueueScreen() {
  const t = useTranslations("PruebasPortal.review")
  const locale = useLocale()

  const [rows, setRows] = useState<ReviewQueueItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [vacancyOptions, setVacancyOptions] = useState<
    Record<string, string>
  >({})
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filters, setFilters] = useState<QueueFilters>(EMPTY_FILTERS)
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const requestSeq = useRef(0)

  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedQuery(filters.query),
      SEARCH_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [filters.query])

  const vacancyId = filters.vacancyId

  /** `silent`: refresco de fondo (IA trabajando); no parpadea el cargando ni muestra errores. */
  const load = useCallback(async (silent = false) => {
    const seq = ++requestSeq.current
    if (!silent) {
      setIsLoading(true)
      setLoadError(null)
    }
    try {
      const result = await listReviewQueue({
        search: debouncedQuery,
        vacancyId,
        page: 1,
      })
      if (seq !== requestSeq.current) return
      setRows(result.items)
      setTotalCount(result.totalCount)
      setVacancyOptions((current) => {
        const next = { ...current }
        for (const item of result.items) {
          if (item.vacancyId) next[item.vacancyId] = item.vacancyTitle
        }
        return next
      })
    } catch (error) {
      if (seq !== requestSeq.current || silent) return
      setRows([])
      setTotalCount(0)
      setLoadError(resolveReviewErrorMessage(error, t("errors.generic")))
    } finally {
      if (seq === requestSeq.current && !silent) setIsLoading(false)
    }
  }, [debouncedQuery, vacancyId, t])

  useEffect(() => {
    void load()
  }, [load])

  // T2855: mientras la IA califica, la cola se refresca sola (cada 10–15 s).
  const hasAiWorking = rows.some((row) => isAiGradingActive(row.aiGradingStatus))
  useEffect(() => {
    if (!hasAiWorking) return
    const timer = setInterval(() => void load(true), AI_GRADING_REFRESH_MS)
    return () => clearInterval(timer)
  }, [hasAiWorking, load])

  const vacancyList = useMemo(
    () =>
      Object.entries(vacancyOptions)
        .map(([id, title]) => ({ id, title }))
        .sort((x, y) => x.title.localeCompare(y.title)),
    [vacancyOptions],
  )

  const versionLabel = (row: ReviewQueueItem) =>
    row.attemptNumber > 1
      ? `${t("table.versionLabel", {
          title: row.assessmentTitle,
          version: row.versionNumber,
        })} · ${t("table.attempt", { n: row.attemptNumber })}`
      : t("table.versionLabel", {
          title: row.assessmentTitle,
          version: row.versionNumber,
        })

  const lockedBy = (row: ReviewQueueItem) =>
    row.lock && !row.lock.isMine
      ? t("table.lockedBy", { name: row.lock.userName })
      : null

  return (
    <div className="animate-slide-up flex flex-col gap-6 px-4 py-6 motion-reduce:animate-none md:px-6 lg:px-8">
      <PortalPageHeader title={t("title")} description={t("description")} />

      <div
        className="flex flex-wrap items-center gap-3"
        data-testid="review-pending-count"
      >
        <span className="inline-flex min-h-11 items-center rounded-full border border-amber-300 bg-amber-50 px-3 font-sans text-sm font-medium text-amber-800">
          {t("pendingCount", { count: totalCount })}
        </span>
      </div>

      <ResponsiveFilters
        title={t("filters.title")}
        toggleLabel={t("filters.toggle")}
        regionLabel={t("filters.regionLabel")}
        hasActiveFilters={filtersHaveValues(filters)}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <label
              htmlFor="pruebas-review-search"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("search")}
            </label>
            <input
              id="pruebas-review-search"
              data-testid="review-filter-query"
              className={CONTROL_CLASS}
              value={filters.query}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  query: event.target.value,
                }))
              }
              placeholder={t("searchPlaceholder")}
            />
          </div>
          <div className="flex w-full flex-col gap-1.5 md:w-64">
            <label
              htmlFor="pruebas-review-vacancy"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("filters.vacancy")}
            </label>
            <select
              id="pruebas-review-vacancy"
              data-testid="review-filter-vacancy"
              className={CONTROL_CLASS}
              value={filters.vacancyId ?? ""}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  vacancyId: event.target.value || null,
                }))
              }
            >
              <option value="">{t("filters.all")}</option>
              {vacancyList.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title}
                </option>
              ))}
            </select>
          </div>
          {filtersHaveValues(filters) ? (
            <button
              type="button"
              data-testid="review-filters-clear"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
              onClick={() => setFilters(EMPTY_FILTERS)}
            >
              {t("filters.clear")}
            </button>
          ) : null}
        </div>
      </ResponsiveFilters>

      {isLoading ? (
        <>
          <LoadingSkeleton rows={5} />
          <span className="sr-only">{t("states.loading")}</span>
        </>
      ) : loadError ? (
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError}
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("states.retry")}
            </button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title={
            filtersHaveValues(filters)
              ? t("states.filterEmptyTitle")
              : t("states.queueEmptyTitle")
          }
          description={
            filtersHaveValues(filters)
              ? t("states.filterEmptyDescription")
              : t("states.queueEmptyDescription")
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.candidate")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.vacancy")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.version")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.openQuestions")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.completedAt")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.sessionId}
                    className="animate-fade-in border-b border-border last:border-b-0 motion-reduce:animate-none"
                    data-testid="review-queue-row"
                    data-session-id={row.sessionId}
                  >
                    <td className="px-4 py-3">
                      <p className="font-sans text-sm font-medium text-foreground">
                        {row.candidateName}
                      </p>
                      <p className="font-sans text-xs text-muted-foreground">
                        {row.candidateEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {row.vacancyTitle}
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {versionLabel(row)}
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {row.gradedCount}/{row.openCount}
                      <AiGradingBadge status={row.aiGradingStatus} />
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {row.submittedAtUtc
                        ? formatMockDate(row.submittedAtUtc, locale)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {lockedBy(row) ? (
                        <p
                          className="mb-1 font-sans text-xs text-amber-800"
                          data-testid={`review-locked-${row.sessionId}`}
                        >
                          {lockedBy(row)}
                        </p>
                      ) : null}
                      <Link
                        href={`${PRUEBAS_HOME_HREF}/revision/${row.sessionId}`}
                        className="inline-flex min-h-11 items-center justify-center rounded-md border border-vo-purple/40 bg-vo-purple/10 px-3 font-sans text-sm font-medium text-emerald-900 hover:bg-vo-purple/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                        data-testid={`review-open-${row.sessionId}`}
                      >
                        {t("table.open")}
                        <NavigationLoader />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col gap-3 lg:hidden" data-testid="review-queue-cards">
            {rows.map((row) => (
              <li
                key={row.sessionId}
                className="glass-card animate-fade-in flex flex-col gap-3 rounded-xl border border-border p-4 motion-reduce:animate-none"
                data-testid="review-queue-row"
                data-session-id={row.sessionId}
              >
                <div>
                  <p className="font-display text-base font-semibold text-foreground">
                    {row.candidateName}
                  </p>
                  <p className="font-sans text-sm text-muted-foreground">
                    {row.vacancyTitle}
                  </p>
                  <p className="mt-1 font-sans text-xs text-muted-foreground">
                    {versionLabel(row)}
                  </p>
                </div>
                <p className="font-sans text-sm text-foreground">
                  {t("table.openQuestions")}: {row.gradedCount}/{row.openCount}
                  <AiGradingBadge status={row.aiGradingStatus} />
                </p>
                {lockedBy(row) ? (
                  <p
                    className="font-sans text-xs text-amber-800"
                    data-testid={`review-locked-${row.sessionId}`}
                  >
                    {lockedBy(row)}
                  </p>
                ) : null}
                <Link
                  href={`${PRUEBAS_HOME_HREF}/revision/${row.sessionId}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-vo-purple/40 bg-vo-purple/10 px-4 font-sans text-sm font-medium text-emerald-900 hover:bg-vo-purple/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                  data-testid={`review-open-${row.sessionId}`}
                >
                  {t("table.open")}
                        <NavigationLoader />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
