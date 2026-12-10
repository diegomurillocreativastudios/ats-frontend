"use client"

import { useCallback, useEffect, useState, type ChangeEvent } from "react"
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  HelpCircle,
  History,
  ListChecks,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  XCircle,
  type LucideIcon,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  ADMIN_THEAD_CLASS,
  ADMIN_TR_CLASS,
  AdminCountPill,
  AdminDataTable,
  AdminEmptyState,
  AdminErrorPanel,
  AdminLoadingState,
  AdminPageFrame,
  AdminSurface,
} from "@/components/portal-admin/admin-page-chrome"
import { Button } from "@/components/ui/Button"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  classifyAdminBackgroundJobsError,
  fetchAdminBackgroundJobsHistory,
  fetchAdminFailedBackgroundJobs,
  retryAdminBackgroundJob,
  type BackgroundJobHistoryStatus,
  type BackgroundJobRetryHistoryItem,
  type FailedBackgroundJob,
} from "@/lib/api/admin-background-jobs"

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const
const DEFAULT_PAGE_SIZE = 20
const REASON_PREVIEW_MAX_CHARS = 120
const EMPTY_VALUE_LABEL = "—"

const SELECT_CLASS =
  "h-11 rounded-md border border-border bg-card px-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"

const TEXT_LINK_BUTTON_CLASS =
  "inline-flex min-h-11 items-center font-sans text-xs font-medium text-vo-purple underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"

type ActiveTab = "failed" | "history"
type SnackbarVariant = "success" | "error" | "warning"

type FailedListState =
  | { status: "loading" }
  | { status: "ready"; totalCount: number; items: FailedBackgroundJob[] }
  | { status: "disabled" }
  | { status: "error" }

type HistoryListState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; totalCount: number; items: BackgroundJobRetryHistoryItem[] }
  | { status: "error" }

interface SnackbarState {
  open: boolean
  variant: SnackbarVariant
  message: string
}

interface HistoryStatusPresentation {
  icon: LucideIcon
  className: string
  labelKey: "succeeded" | "inProgress" | "failed" | "unknown"
}

const HISTORY_STATUS_MAP: Record<
  BackgroundJobHistoryStatus,
  HistoryStatusPresentation
> = {
  Succeeded: {
    icon: CheckCircle2,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400",
    labelKey: "succeeded",
  },
  Enqueued: {
    icon: Clock,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-800 dark:text-sky-300",
    labelKey: "inProgress",
  },
  Processing: {
    icon: Clock,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-800 dark:text-sky-300",
    labelKey: "inProgress",
  },
  Scheduled: {
    icon: Clock,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-800 dark:text-sky-300",
    labelKey: "inProgress",
  },
  Failed: {
    icon: XCircle,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive",
    labelKey: "failed",
  },
  Unknown: {
    icon: HelpCircle,
    className:
      "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground",
    labelKey: "unknown",
  },
}

function updateIdSet(
  current: ReadonlySet<string>,
  id: string,
  present: boolean,
): Set<string> {
  const next = new Set(current)
  if (present) next.add(id)
  else next.delete(id)
  return next
}

function formatDateTime(value: string | null, locale: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function reasonControlsId(jobId: string): string {
  return `background-job-reason-${jobId}`
}

interface BackgroundJobReasonCellProps {
  reason: string | null
  expanded: boolean
  controlsId: string
  showMoreLabel: string
  showLessLabel: string
  onToggle: () => void
}

function BackgroundJobReasonCell({
  reason,
  expanded,
  controlsId,
  showMoreLabel,
  showLessLabel,
  onToggle,
}: BackgroundJobReasonCellProps) {
  if (!reason) {
    return <span className="text-muted-foreground">{EMPTY_VALUE_LABEL}</span>
  }

  if (reason.length <= REASON_PREVIEW_MAX_CHARS) {
    return (
      <span className="break-words font-sans text-sm text-foreground">
        {reason}
      </span>
    )
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      <p
        id={controlsId}
        title={reason}
        className={`break-words font-sans text-sm text-foreground ${
          expanded ? "" : "line-clamp-2"
        }`}
      >
        {reason}
      </p>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={controlsId}
        onClick={onToggle}
        className={TEXT_LINK_BUTTON_CLASS}
      >
        {expanded ? showLessLabel : showMoreLabel}
      </button>
    </div>
  )
}

interface BackgroundJobsPaginationFooterProps {
  page: number
  totalPages: number
  pageSize: number
  isFetching: boolean
  perPageLabel: string
  pageSizeAria: string
  regionAria: string
  summaryLabel: string
  prevLabel: string
  nextLabel: string
  onPageSizeChange: (event: ChangeEvent<HTMLSelectElement>) => void
  onPrev: () => void
  onNext: () => void
}

function BackgroundJobsPaginationFooter({
  page,
  totalPages,
  pageSize,
  isFetching,
  perPageLabel,
  pageSizeAria,
  regionAria,
  summaryLabel,
  prevLabel,
  nextLabel,
  onPageSizeChange,
  onPrev,
  onNext,
}: BackgroundJobsPaginationFooterProps) {
  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3"
      aria-label={regionAria}
    >
      <p className="font-sans text-sm text-muted-foreground">{summaryLabel}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="font-sans text-xs text-muted-foreground">
            {perPageLabel}
          </span>
          <select
            value={pageSize}
            onChange={onPageSizeChange}
            className={SELECT_CLASS}
            aria-label={pageSizeAria}
            disabled={isFetching}
          >
            {PAGE_SIZE_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3"
            disabled={page <= 1 || isFetching}
            onClick={onPrev}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {prevLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 px-3"
            disabled={page >= totalPages || isFetching}
            onClick={onNext}
          >
            {nextLabel}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </div>
    </nav>
  )
}

interface BackgroundJobHistoryStatusCellProps {
  status: BackgroundJobHistoryStatus
  label: string
  resolvedAtUtc: string | null
  resolvedAtFormatted: string | null
  resolvedAtLabel: string | null
}

function BackgroundJobHistoryStatusCell({
  status,
  label,
  resolvedAtUtc,
  resolvedAtFormatted,
  resolvedAtLabel,
}: BackgroundJobHistoryStatusCellProps) {
  const presentation = HISTORY_STATUS_MAP[status] ?? HISTORY_STATUS_MAP.Unknown
  const Icon = presentation.icon

  return (
    <div className="flex flex-col items-start gap-1">
      <span className={presentation.className}>
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {label}
      </span>
      {resolvedAtUtc && resolvedAtFormatted && resolvedAtLabel ? (
        <time
          dateTime={resolvedAtUtc}
          title={resolvedAtFormatted}
          className="font-sans text-xs text-muted-foreground"
        >
          {resolvedAtLabel}
        </time>
      ) : null}
    </div>
  )
}

export function AdminBackgroundJobsContent() {
  const t = useTranslations("AdminPortal.backgroundJobs")
  const locale = useLocale()

  const [activeTab, setActiveTab] = useState<ActiveTab>("failed")

  const [failedState, setFailedState] = useState<FailedListState>({
    status: "loading",
  })
  const [isFailedFetching, setIsFailedFetching] = useState(false)
  const [failedPage, setFailedPage] = useState(1)
  const [failedPageSize, setFailedPageSize] = useState<number>(DEFAULT_PAGE_SIZE)

  const [hasRequestedHistory, setHasRequestedHistory] = useState(false)
  const [historyState, setHistoryState] = useState<HistoryListState>({
    status: "idle",
  })
  const [isHistoryFetching, setIsHistoryFetching] = useState(false)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyPageSize, setHistoryPageSize] = useState<number>(DEFAULT_PAGE_SIZE)

  const [retryingJobIds, setRetryingJobIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [expandedJobIds, setExpandedJobIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const showSnackbar = useCallback(
    (variant: SnackbarVariant, message: string) => {
      setSnackbar({ open: true, variant, message })
    },
    [],
  )

  const loadFailedList = useCallback(async () => {
    setIsFailedFetching(true)
    try {
      const data = await fetchAdminFailedBackgroundJobs({
        page: failedPage,
        pageSize: failedPageSize,
      })
      if (data.items.length === 0 && data.totalCount > 0 && failedPage > 1) {
        // La página actual quedó vacía (p. ej. tras reintentar el último ítem): volver a la última con datos.
        setFailedPage(Math.ceil(data.totalCount / failedPageSize))
        return
      }
      setFailedState({
        status: "ready",
        totalCount: data.totalCount,
        items: data.items,
      })
    } catch (error) {
      setFailedState(
        classifyAdminBackgroundJobsError(error) === "disabled"
          ? { status: "disabled" }
          : { status: "error" },
      )
    } finally {
      setIsFailedFetching(false)
    }
  }, [failedPage, failedPageSize])

  const loadHistoryList = useCallback(async () => {
    setIsHistoryFetching(true)
    setHistoryState((current) =>
      current.status === "idle" ? { status: "loading" } : current,
    )
    try {
      const data = await fetchAdminBackgroundJobsHistory({
        page: historyPage,
        pageSize: historyPageSize,
      })
      if (data.items.length === 0 && data.totalCount > 0 && historyPage > 1) {
        setHistoryPage(Math.ceil(data.totalCount / historyPageSize))
        return
      }
      setHistoryState({
        status: "ready",
        totalCount: data.totalCount,
        items: data.items,
      })
    } catch {
      setHistoryState({ status: "error" })
    } finally {
      setIsHistoryFetching(false)
    }
  }, [historyPage, historyPageSize])

  useEffect(() => {
    void loadFailedList()
  }, [loadFailedList])

  useEffect(() => {
    if (!hasRequestedHistory) return
    void loadHistoryList()
  }, [hasRequestedHistory, loadHistoryList])

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab)
    if (tab === "history" && !hasRequestedHistory) {
      setHasRequestedHistory(true)
    }
  }

  const handleRefresh = () => {
    if (activeTab === "failed") {
      void loadFailedList()
      return
    }
    void loadHistoryList()
  }

  const handleRetry = async (job: FailedBackgroundJob) => {
    if (retryingJobIds.has(job.jobId)) return
    setRetryingJobIds((current) => updateIdSet(current, job.jobId, true))

    try {
      await retryAdminBackgroundJob(job.jobId)
      showSnackbar("success", t("toasts.retried", { jobId: job.jobId }))
      await loadFailedList()
      if (hasRequestedHistory) {
        await loadHistoryList()
      }
    } catch (error) {
      const kind = classifyAdminBackgroundJobsError(error)
      if (kind === "disabled") {
        setFailedState({ status: "disabled" })
      } else if (kind === "conflict" || kind === "notFound") {
        showSnackbar("warning", t("errors.retryConflict"))
        await loadFailedList()
      } else {
        showSnackbar("error", t("toasts.retryError"))
      }
    } finally {
      setRetryingJobIds((current) => updateIdSet(current, job.jobId, false))
    }
  }

  const handleToggleReason = (jobId: string) => {
    setExpandedJobIds((current) =>
      updateIdSet(current, jobId, !current.has(jobId)),
    )
  }

  const handleFailedPageSizeChange = (event: ChangeEvent<HTMLSelectElement>) => {
    setFailedPageSize(Number(event.target.value))
    setFailedPage(1)
  }

  const handleHistoryPageSizeChange = (
    event: ChangeEvent<HTMLSelectElement>,
  ) => {
    setHistoryPageSize(Number(event.target.value))
    setHistoryPage(1)
  }

  const isFailedReady = failedState.status === "ready"
  const failedTotalPages = Math.max(
    1,
    Math.ceil((isFailedReady ? failedState.totalCount : 0) / failedPageSize),
  )

  const isHistoryReady = historyState.status === "ready"
  const historyTotalPages = Math.max(
    1,
    Math.ceil((isHistoryReady ? historyState.totalCount : 0) / historyPageSize),
  )

  const activeIsFetching =
    activeTab === "failed" ? isFailedFetching : isHistoryFetching

  const renderHeaderCount = () => {
    if (activeTab === "failed" && failedState.status === "ready") {
      return (
        <AdminCountPill>
          {t("count.summary", { count: failedState.totalCount })}
        </AdminCountPill>
      )
    }
    if (activeTab === "history" && historyState.status === "ready") {
      return (
        <AdminCountPill>
          {t("count.historySummary", { count: historyState.totalCount })}
        </AdminCountPill>
      )
    }
    return null
  }

  const renderFailedBody = () => {
    if (failedState.status === "loading") {
      return (
        <AdminSurface>
          <AdminLoadingState label={t("loading")} />
        </AdminSurface>
      )
    }

    if (failedState.status === "disabled") {
      return (
        <AdminSurface>
          <AdminEmptyState
            icon={PauseCircle}
            title={t("disabled.title")}
            description={t("disabled.description")}
          />
        </AdminSurface>
      )
    }

    if (failedState.status === "error") {
      return (
        <AdminErrorPanel
          message={t("errors.loadFailed")}
          onRetry={() => void loadFailedList()}
          retryLabel={t("actions.retry")}
          ariaLabel={t("errors.loadAria")}
        />
      )
    }

    if (failedState.totalCount === 0) {
      return (
        <AdminSurface>
          <AdminEmptyState
            icon={ListChecks}
            title={t("empty.title")}
            description={t("empty.description")}
          />
        </AdminSurface>
      )
    }

    return (
      <>
        <AdminDataTable
          ariaLabel={t("table.aria")}
          minWidthClassName="min-w-[960px]"
        >
          <thead className={ADMIN_THEAD_CLASS}>
            <tr>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.id")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.job")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.failedAt")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.exceptionType")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.reason")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("table.action")}
              </th>
            </tr>
          </thead>
          <tbody>
            {failedState.items.map((job) => {
              const failedAt = formatDateTime(job.failedAtUtc, locale)
              const isRetrying = retryingJobIds.has(job.jobId)
              return (
                <tr key={job.jobId} className={ADMIN_TR_CLASS}>
                  <td
                    className={`${ADMIN_TD_CLASS} font-mono text-xs text-foreground`}
                  >
                    {job.jobId}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} font-medium text-foreground`}>
                    {job.jobName || EMPTY_VALUE_LABEL}
                  </td>
                  <td
                    className={`${ADMIN_TD_CLASS} whitespace-nowrap text-muted-foreground`}
                  >
                    {job.failedAtUtc && failedAt ? (
                      <time dateTime={job.failedAtUtc}>{failedAt}</time>
                    ) : (
                      EMPTY_VALUE_LABEL
                    )}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} text-muted-foreground`}>
                    {job.exceptionType ?? EMPTY_VALUE_LABEL}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} max-w-md`}>
                    <BackgroundJobReasonCell
                      reason={job.reason}
                      expanded={expandedJobIds.has(job.jobId)}
                      controlsId={reasonControlsId(job.jobId)}
                      showMoreLabel={t("actions.showMore")}
                      showLessLabel={t("actions.showLess")}
                      onToggle={() => handleToggleReason(job.jobId)}
                    />
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 px-3 text-xs"
                      onClick={() => void handleRetry(job)}
                      loading={isRetrying}
                      aria-label={t("actions.retryJob", { jobId: job.jobId })}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                      {t("actions.retry")}
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </AdminDataTable>

        <BackgroundJobsPaginationFooter
          page={failedPage}
          totalPages={failedTotalPages}
          pageSize={failedPageSize}
          isFetching={isFailedFetching}
          perPageLabel={t("pagination.perPage")}
          pageSizeAria={t("pagination.pageSizeAria")}
          regionAria={t("pagination.regionAria")}
          summaryLabel={t("pagination.summary", {
            page: failedPage,
            total: failedTotalPages,
          })}
          prevLabel={t("pagination.prev")}
          nextLabel={t("pagination.next")}
          onPageSizeChange={handleFailedPageSizeChange}
          onPrev={() => setFailedPage((current) => Math.max(1, current - 1))}
          onNext={() => setFailedPage((current) => current + 1)}
        />
      </>
    )
  }

  const renderHistoryBody = () => {
    if (historyState.status === "idle" || historyState.status === "loading") {
      return (
        <AdminSurface>
          <AdminLoadingState label={t("history.loading")} />
        </AdminSurface>
      )
    }

    if (historyState.status === "error") {
      return (
        <AdminErrorPanel
          message={t("history.errors.loadFailed")}
          onRetry={() => void loadHistoryList()}
          retryLabel={t("actions.retry")}
          ariaLabel={t("history.errors.loadAria")}
        />
      )
    }

    if (historyState.totalCount === 0) {
      return (
        <AdminSurface>
          <AdminEmptyState
            icon={History}
            title={t("history.empty.title")}
            description={t("history.empty.description")}
          />
        </AdminSurface>
      )
    }

    return (
      <>
        <AdminDataTable
          ariaLabel={t("history.table.aria")}
          minWidthClassName="min-w-[1040px]"
        >
          <thead className={ADMIN_THEAD_CLASS}>
            <tr>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.id")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.job")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.originalError")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.retriedBy")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.retriedAt")}
              </th>
              <th scope="col" className={ADMIN_TH_CLASS}>
                {t("history.table.currentStatus")}
              </th>
            </tr>
          </thead>
          <tbody>
            {historyState.items.map((item) => {
              const retriedAt = formatDateTime(item.retriedAtUtc, locale)
              const resolvedAt = formatDateTime(item.resolvedAtUtc, locale)
              const actor =
                item.retriedByEmail ||
                item.retriedByUserId ||
                t("history.fallbackActor")
              const presentation =
                HISTORY_STATUS_MAP[item.currentStatus] ??
                HISTORY_STATUS_MAP.Unknown
              const hasOriginalError = Boolean(
                item.originalExceptionType || item.originalReason,
              )

              return (
                <tr key={item.id} className={ADMIN_TR_CLASS}>
                  <td
                    className={`${ADMIN_TD_CLASS} font-mono text-xs text-foreground`}
                  >
                    {item.jobId}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} font-medium text-foreground`}>
                    {item.jobName || EMPTY_VALUE_LABEL}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} max-w-md`}>
                    {hasOriginalError ? (
                      <div className="flex min-w-0 flex-col gap-0.5">
                        {item.originalExceptionType ? (
                          <span className="font-mono text-xs font-medium text-foreground">
                            {item.originalExceptionType}
                          </span>
                        ) : null}
                        {item.originalReason ? (
                          <p
                            title={item.originalReason}
                            className="line-clamp-2 break-words font-sans text-xs text-muted-foreground"
                          >
                            {item.originalReason}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">
                        {EMPTY_VALUE_LABEL}
                      </span>
                    )}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} text-foreground`}>
                    {actor}
                  </td>
                  <td
                    className={`${ADMIN_TD_CLASS} whitespace-nowrap text-muted-foreground`}
                  >
                    {item.retriedAtUtc && retriedAt ? (
                      <time dateTime={item.retriedAtUtc}>{retriedAt}</time>
                    ) : (
                      EMPTY_VALUE_LABEL
                    )}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} whitespace-nowrap`}>
                    <BackgroundJobHistoryStatusCell
                      status={item.currentStatus}
                      label={t(`history.status.${presentation.labelKey}`)}
                      resolvedAtUtc={item.resolvedAtUtc}
                      resolvedAtFormatted={resolvedAt}
                      resolvedAtLabel={
                        resolvedAt
                          ? t("history.resolvedAt", { date: resolvedAt })
                          : null
                      }
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </AdminDataTable>

        <BackgroundJobsPaginationFooter
          page={historyPage}
          totalPages={historyTotalPages}
          pageSize={historyPageSize}
          isFetching={isHistoryFetching}
          perPageLabel={t("pagination.perPage")}
          pageSizeAria={t("history.pagination.pageSizeAria")}
          regionAria={t("history.pagination.regionAria")}
          summaryLabel={t("pagination.summary", {
            page: historyPage,
            total: historyTotalPages,
          })}
          prevLabel={t("pagination.prev")}
          nextLabel={t("pagination.next")}
          onPageSizeChange={handleHistoryPageSizeChange}
          onPrev={() => setHistoryPage((current) => Math.max(1, current - 1))}
          onNext={() => setHistoryPage((current) => current + 1)}
        />
      </>
    )
  }

  return (
    <AdminPageFrame labelledBy="admin-background-jobs-title">
      <PortalPageHeader
        id="admin-background-jobs-title"
        title={t("page.title")}
        description={t("page.description")}
        layout="split"
        contentClassName="max-w-3xl"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {renderHeaderCount()}
            <Button
              type="button"
              variant="outline"
              onClick={handleRefresh}
              loading={activeIsFetching}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t("actions.refresh")}
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center">
        <div
          className="inline-flex flex-wrap rounded-lg border border-border bg-muted/40 p-1"
          role="tablist"
          aria-label={t("tabs.aria")}
        >
          <button
            id="background-jobs-tab-failed"
            type="button"
            role="tab"
            aria-selected={activeTab === "failed"}
            aria-controls="background-jobs-panel-failed"
            onClick={() => handleSelectTab("failed")}
            className={`min-h-11 rounded-md px-4 py-2 font-sans text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
              activeTab === "failed"
                ? "bg-vo-purple text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("tabs.failed")}
          </button>
          <button
            id="background-jobs-tab-history"
            type="button"
            role="tab"
            aria-selected={activeTab === "history"}
            aria-controls="background-jobs-panel-history"
            onClick={() => handleSelectTab("history")}
            className={`min-h-11 rounded-md px-4 py-2 font-sans text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
              activeTab === "history"
                ? "bg-vo-purple text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("tabs.history")}
          </button>
        </div>
      </div>

      <div
        id={
          activeTab === "failed"
            ? "background-jobs-panel-failed"
            : "background-jobs-panel-history"
        }
        role="tabpanel"
        aria-labelledby={
          activeTab === "failed"
            ? "background-jobs-tab-failed"
            : "background-jobs-tab-history"
        }
        className="flex flex-col gap-4"
      >
        {activeTab === "failed" ? renderFailedBody() : renderHistoryBody()}
      </div>

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </AdminPageFrame>
  )
}
