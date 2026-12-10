"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"

import {
  AssessmentFollowUpResultsBody,
  type AssessmentFollowUpResultsLabels,
} from "@/components/pruebas/shared/assessment-follow-up-results"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { IntegrityChip } from "@/components/pruebas/shared/integrity-risk"
import { InvitationDeliveryBadge } from "@/components/pruebas/shared/invitation-delivery-badge"
import { ResumeAttemptDialog } from "@/components/pruebas/tracking/resume-attempt-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import Snackbar from "@/components/ui/Snackbar"
import { fetchAssessmentFollowUp } from "@/lib/api/recruiter-assessment-follow-up"
import {
  cancelAssessmentAssignment,
  extendAssessmentAssignment,
  listAllAssessmentTrackingAssignments,
  remindAssessmentAssignment,
  resolveAssessmentTrackingErrorMessage,
  retryAssessmentAssignment,
} from "@/lib/api/recruiter-assessments-tracking"
import type {
  EvaluationFollowUpDetail,
  EvaluationFollowUpOutcome,
  EvaluationFollowUpVerdict,
} from "@/lib/recruiter/evaluation-follow-up"
import {
  defaultExpiresAtYmd,
  expiresAtIsoFromYmd,
} from "@/lib/pruebas/assignments"
import {
  ASSIGNMENT_STATUSES,
  formatMockDate,
  formatScoreRatio,
} from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import {
  canPerformTrackingAction,
  filterTrackingRows,
  paginateTrackingRows,
  trackingAssignmentsToRows,
  type TrackingListFilters,
  type TrackingListRow,
} from "@/lib/pruebas/tracking"
import type {
  AssignmentStatus,
  TrackingAction,
  TrackingEventKind,
  TrackingQualificationLabel,
} from "@/lib/pruebas/types"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const EMPTY_FILTERS: TrackingListFilters = {
  query: "",
  status: null,
  qualification: null,
}

const QUALIFICATION_OPTIONS: readonly TrackingQualificationLabel[] = [
  "answers_submitted",
  "pending_review",
  "reviewed",
]

const STATUS_STYLES: Record<AssignmentStatus, string> = {
  pending: "border-border bg-muted text-foreground",
  in_progress: "border-vo-purple/40 bg-vo-purple/10 text-emerald-900",
  completed: "border-emerald-300 bg-emerald-50 text-emerald-900",
  expired: "border-amber-300 bg-amber-50 text-amber-800",
  cancelled: "border-border bg-muted text-muted-foreground",
}

const QUALIFICATION_STYLES: Record<TrackingQualificationLabel, string> = {
  answers_submitted: "border-border bg-transparent text-foreground",
  pending_review: "border-amber-400 bg-transparent text-amber-800",
  reviewed: "border-emerald-500 bg-transparent text-emerald-900",
}

type DetailTab = "results" | "timeline"

const KNOWN_TIMELINE_KINDS = new Set<TrackingEventKind>([
  "created",
  "cancelled",
  "expired",
  "reminded",
  "extended",
  "retried",
  "started",
  "submitted",
  "attempt_authorized",
  "answer_reviewed",
  "scored",
  "reviewed",
  "timed_out",
  "resume_granted",
  "resumed",
  "auto_submitted",
  "unknown",
])

type ConfirmKind = "cancel" | "extend" | null

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

function filtersHaveValues(filters: TrackingListFilters): boolean {
  return Boolean(
    filters.query.trim() || filters.status || filters.qualification,
  )
}

function AssignmentStatusPill({
  status,
  label,
}: {
  status: AssignmentStatus
  label: string
}) {
  return (
    <span
      data-testid="tracking-status-badge"
      data-status={status}
      className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {label}
    </span>
  )
}

function QualificationPill({
  label,
  text,
}: {
  label: TrackingQualificationLabel
  text: string
}) {
  return (
    <span
      data-testid="tracking-qualification-badge"
      data-qualification={label}
      className={`inline-flex w-fit shrink-0 items-center rounded-full border-2 px-2.5 py-1 font-sans text-xs font-medium ${QUALIFICATION_STYLES[label]}`}
    >
      {text}
    </span>
  )
}

function TrackingScoreRing({
  score,
  maxScore,
  isLoading,
  emptyLabel,
  scoreLabel,
}: {
  score: number | undefined
  maxScore: number | undefined
  isLoading: boolean
  emptyLabel: string
  scoreLabel: (score: number, maxScore: number) => string
}) {
  if (isLoading) {
    return (
      <div
        className="h-16 w-16 animate-pulse rounded-full bg-muted"
        data-testid="tracking-score-skeleton"
        aria-hidden
      />
    )
  }

  const ratio = formatScoreRatio(score, maxScore)
  if (!ratio) {
    return (
      <p
        className="font-sans text-sm text-muted-foreground"
        data-testid="tracking-score-empty"
      >
        {emptyLabel}
      </p>
    )
  }

  const percent = Math.round(ratio.ratio * 100)

  return (
    <div
      className="flex items-center gap-3"
      data-testid="tracking-score-hero"
    >
      <div
        className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundImage: `conic-gradient(var(--color-green-primary) ${percent}%, var(--border) 0)`,
        }}
        aria-hidden
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-card">
          <span className="font-sans text-sm font-semibold tabular-nums text-foreground">
            {percent}%
          </span>
        </div>
      </div>
      <p className="font-display text-base font-semibold tabular-nums text-foreground">
        {scoreLabel(ratio.score, ratio.maxScore)}
      </p>
    </div>
  )
}

function tabButtonClass(isActive: boolean): string {
  return `inline-flex min-h-10 flex-1 items-center justify-center rounded-lg px-3 font-sans text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
    isActive
      ? "bg-card text-foreground shadow-sm"
      : "text-muted-foreground hover:text-foreground"
  }`
}

export function PruebasTrackingScreen() {
  const t = useTranslations("PruebasPortal.tracking")
  const locale = useLocale()

  const [rows, setRows] = useState<TrackingListRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isStoreEmpty, setIsStoreEmpty] = useState(false)

  const [filters, setFilters] = useState<TrackingListFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // T2799: asignación para la que RRHH permite retomar (diálogo abierto).
  const [resumeAssignmentId, setResumeAssignmentId] = useState<string | null>(null)
  const [extendYmd, setExtendYmd] = useState(
    defaultExpiresAtYmd(new Date().toISOString()),
  )
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null)
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)
  const [isActionLoading, setIsActionLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<DetailTab>("timeline")
  const [resultsDetail, setResultsDetail] =
    useState<EvaluationFollowUpDetail | null>(null)
  const [isResultsLoading, setIsResultsLoading] = useState(false)
  const [resultsError, setResultsError] = useState<string | null>(null)
  const [hasPrefetchedResults, setHasPrefetchedResults] = useState(false)
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const assignments = await listAllAssessmentTrackingAssignments(
        filters.status ? { status: filters.status } : {},
      )
      const nextRows = trackingAssignmentsToRows(assignments)
      setRows(nextRows)
      setIsStoreEmpty(nextRows.length === 0 && !filters.status)
    } catch (error) {
      setRows([])
      setIsStoreEmpty(false)
      setLoadError(resolveAssessmentTrackingErrorMessage(error, t))
    } finally {
      setIsLoading(false)
    }
  }, [filters.status, t])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(
    () => filterTrackingRows(rows, { ...filters, status: null }),
    [rows, filters],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize) || 1)
  const safePage = Math.min(page, totalPages)
  const pageItems = useMemo(
    () => paginateTrackingRows(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  )

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const selectedRow = useMemo(
    () => rows.find((row) => row.assignment.id === selectedId) ?? null,
    [rows, selectedId],
  )

  const patchFilters = (patch: Partial<TrackingListFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
  }

  const showToast = (variant: "success" | "error", message: string) => {
    setSnackbar({ open: true, variant, message })
  }

  const resetResultsPanel = (defaultTab: DetailTab = "timeline") => {
    setActiveTab(defaultTab)
    setResultsDetail(null)
    setIsResultsLoading(false)
    setResultsError(null)
    setHasPrefetchedResults(false)
  }

  const openDetail = (row: TrackingListRow) => {
    setSelectedId(row.assignment.id)
    setExtendYmd(defaultExpiresAtYmd(new Date().toISOString()))
    setConfirmKind(null)
    resetResultsPanel(row.status === "completed" ? "results" : "timeline")
  }

  const closeDetail = () => {
    setSelectedId(null)
    setConfirmKind(null)
    resetResultsPanel()
  }

  const loadResults = useCallback(async () => {
    if (!selectedRow) return
    const applicationId = selectedRow.assignment.applicationId
    setIsResultsLoading(true)
    setResultsError(null)
    try {
      const next = await fetchAssessmentFollowUp(applicationId)
      setResultsDetail(next)
      setHasPrefetchedResults(true)
    } catch {
      setResultsDetail(null)
      setResultsError(t("results.errorGeneric"))
      setHasPrefetchedResults(true)
    } finally {
      setIsResultsLoading(false)
    }
  }, [selectedRow, t])

  useEffect(() => {
    if (!selectedRow) return
    if (selectedRow.status !== "completed") return
    if (hasPrefetchedResults || isResultsLoading) return
    void loadResults()
  }, [
    selectedRow,
    hasPrefetchedResults,
    isResultsLoading,
    loadResults,
  ])

  const openResultsTab = () => {
    setActiveTab("results")
    if (!hasPrefetchedResults && !isResultsLoading) {
      void loadResults()
    }
  }

  const handleTabChange = (tab: DetailTab) => {
    if (tab === "results") {
      openResultsTab()
      return
    }
    setActiveTab(tab)
  }

  const resultsLabels = useMemo<AssessmentFollowUpResultsLabels>(
    () => ({
      loading: t("results.loading"),
      retry: t("results.retry"),
      noAssignmentTitle: t("results.noAssignmentTitle"),
      versionLabel: (version) => t("results.versionLabel", { version }),
      statusLabel: t("results.statusLabel"),
      outcomeLabel: (outcome: EvaluationFollowUpOutcome) =>
        t(`results.outcomes.${outcome}`),
      assignedAt: (date) => t("results.assignedAt", { date }),
      expiresAt: (date) => t("results.expiresAt", { date }),
      submittedAt: (date) => t("results.submittedAt", { date }),
      scoreLabel: (score, maxScore) =>
        t("results.scoreLabel", { score, maxScore }),
      questionsAria: t("results.questionsAria"),
      selectedAnswer: t("results.selectedAnswer"),
      correctAnswer: t("results.correctAnswer"),
      emptyValue: t("results.emptyValue"),
      pendingHint: t("results.pendingHint"),
      verdictLabel: (verdict: EvaluationFollowUpVerdict) =>
        t(`results.verdicts.${verdict}`),
    }),
    [t],
  )

  const timelineLabel = (kind: TrackingEventKind) => {
    const key = KNOWN_TIMELINE_KINDS.has(kind) ? kind : "unknown"
    return t(`timeline.kind.${key}`)
  }

  const runAction = async (action: TrackingAction) => {
    if (!selectedRow) return

    setIsActionLoading(true)
    try {
      if (action === "remind") {
        await remindAssessmentAssignment(selectedRow.assignment.id)
        showToast("success", t("toasts.reminded"))
      } else if (action === "retry") {
        await retryAssessmentAssignment(selectedRow.assignment.id)
        showToast("success", t("toasts.retried"))
      }
      await load()
    } catch (error) {
      showToast("error", resolveAssessmentTrackingErrorMessage(error, t))
    } finally {
      setIsActionLoading(false)
    }
  }

  const handleConfirm = async () => {
    if (!selectedRow || !confirmKind) return

    setIsConfirmLoading(true)
    try {
      if (confirmKind === "cancel") {
        await cancelAssessmentAssignment(selectedRow.assignment.id)
        showToast("success", t("toasts.cancelled"))
      } else {
        const expiresAt = expiresAtIsoFromYmd(
          extendYmd,
          new Date().toISOString(),
        )
        await extendAssessmentAssignment(selectedRow.assignment.id, expiresAt)
        showToast("success", t("toasts.extended"))
      }
      setConfirmKind(null)
      await load()
    } catch (error) {
      showToast("error", resolveAssessmentTrackingErrorMessage(error, t))
    } finally {
      setIsConfirmLoading(false)
    }
  }

  if (isLoading && rows.length === 0) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader title={t("title")} description={t("description")} />
        <LoadingSkeleton rows={5} />
        <p className="sr-only">{t("states.loading")}</p>
      </div>
    )
  }

  if (loadError && rows.length === 0) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader title={t("title")} description={t("description")} />
        <ErrorState
          title={t("states.errorTitle")}
          description={t("states.errorDescription")}
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-11 items-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("states.retry")}
            </button>
          }
        />
      </div>
    )
  }

  if (isStoreEmpty) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader title={t("title")} description={t("description")} />
        <EmptyState
          title={t("states.emptyTitle")}
          description={t("states.emptyDescription")}
        />
      </div>
    )
  }

  const renderActionButtons = (row: TrackingListRow) => (
    <div className="flex flex-wrap gap-2">
      {canPerformTrackingAction(row.actions, "remind") ? (
        <button
          type="button"
          data-testid="tracking-action-remind"
          disabled={isActionLoading}
          onClick={() => void runAction("remind")}
          className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {t("actions.remind")}
        </button>
      ) : null}
      {canPerformTrackingAction(row.actions, "extend") ? (
        <button
          type="button"
          data-testid="tracking-action-extend"
          disabled={isActionLoading}
          onClick={() => setConfirmKind("extend")}
          className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {t("actions.extend")}
        </button>
      ) : null}
      {canPerformTrackingAction(row.actions, "retry") ? (
        <button
          type="button"
          data-testid="tracking-action-retry"
          disabled={isActionLoading}
          onClick={() => void runAction("retry")}
          className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {t("actions.retry")}
        </button>
      ) : null}
      {row.lastAttemptTimedOut ? (
        <button
          type="button"
          data-testid="tracking-action-resume"
          disabled={isActionLoading}
          onClick={() => setResumeAssignmentId(row.assignment.id)}
          className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {t("actions.resume")}
        </button>
      ) : null}
      {canPerformTrackingAction(row.actions, "cancel") ? (
        <button
          type="button"
          data-testid="tracking-action-cancel"
          disabled={isActionLoading}
          onClick={() => setConfirmKind("cancel")}
          className="inline-flex h-11 items-center rounded-md border border-destructive/40 bg-background px-3 font-sans text-sm font-medium text-destructive hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {t("actions.cancel")}
        </button>
      ) : null}
    </div>
  )

  return (
    <div
      className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8"
      data-testid="pruebas-tracking-screen"
    >
      <PortalPageHeader title={t("title")} description={t("description")} />

      <ResponsiveFilters
        toggleLabel={t("filters.toggle")}
        title={t("filters.title")}
        regionLabel={t("filters.regionLabel")}
        hasActiveFilters={filtersHaveValues(filters)}
        disabled={isLoading}
        desktopClassName="w-full rounded-xl border border-border bg-card p-3 md:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="pruebas-tracking-search"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("search")}
            </label>
            <input
              id="pruebas-tracking-search"
              type="search"
              className={CONTROL_CLASS}
              placeholder={t("searchPlaceholder")}
              value={filters.query}
              onChange={(event) => patchFilters({ query: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="pruebas-tracking-status"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("filters.status")}
            </label>
            <select
              id="pruebas-tracking-status"
              data-testid="tracking-filter-status"
              className={CONTROL_CLASS}
              value={filters.status ?? ""}
              onChange={(event) =>
                patchFilters({
                  status: (event.target.value ||
                    null) as AssignmentStatus | null,
                })
              }
            >
              <option value="">{t("filters.all")}</option>
              {ASSIGNMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`status.${status}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="pruebas-tracking-qualification"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("filters.qualification")}
            </label>
            <select
              id="pruebas-tracking-qualification"
              data-testid="tracking-filter-qualification"
              className={CONTROL_CLASS}
              value={filters.qualification ?? ""}
              onChange={(event) =>
                patchFilters({
                  qualification: (event.target.value ||
                    null) as TrackingQualificationLabel | null,
                })
              }
            >
              <option value="">{t("filters.all")}</option>
              {QUALIFICATION_OPTIONS.map((label) => (
                <option key={label} value={label}>
                  {t(`qualification.${label}`)}
                </option>
              ))}
            </select>
          </div>
        </div>
        {filtersHaveValues(filters) ? (
          <div className="mt-3">
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("filters.clear")}
            </button>
          </div>
        ) : null}
      </ResponsiveFilters>

      {filtered.length === 0 ? (
        <EmptyState
          title={t("states.filterEmptyTitle")}
          description={t("states.filterEmptyDescription")}
          action={
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("filters.clear")}
            </button>
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border">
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
                    {t("table.status")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.expiresAt")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((row) => (
                  <tr
                    key={row.assignment.id}
                    className="border-b border-border last:border-b-0"
                    data-testid="tracking-row"
                    data-assignment-id={row.assignment.id}
                    data-status={row.status}
                  >
                    <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                      {row.candidateName}
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {row.vacancyTitle}
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-foreground">
                      {row.versionLabel}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <AssignmentStatusPill
                          status={row.status}
                          label={t(`status.${row.status}`)}
                        />
                        <InvitationDeliveryBadge invitation={row.invitation} />
                        {row.qualification ? (
                          <QualificationPill
                            label={row.qualification}
                            text={t(`qualification.${row.qualification}`)}
                          />
                        ) : null}
                        <IntegrityChip level={row.integrityLevel} />
                      </div>
                    </td>
                    <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                      {row.expiresAt
                        ? formatMockDate(row.expiresAt, locale)
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        data-testid={`tracking-open-${row.assignment.id}`}
                        onClick={() => openDetail(row)}
                        className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                      >
                        {t("table.open")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul
            className="grid grid-cols-1 gap-3 lg:hidden"
            data-testid="tracking-cards"
          >
            {pageItems.map((row) => (
              <li key={row.assignment.id}>
                <article
                  className="glass-card flex flex-col gap-3 rounded-2xl p-4"
                  data-testid="tracking-card"
                  data-assignment-id={row.assignment.id}
                  data-status={row.status}
                >
                  <div className="flex flex-col gap-1">
                    <p className="font-sans text-sm font-medium text-foreground">
                      {row.candidateName}
                    </p>
                    <p className="font-sans text-sm text-muted-foreground">
                      {row.vacancyTitle}
                    </p>
                    <p className="font-sans text-sm text-muted-foreground">
                      {row.versionLabel}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <AssignmentStatusPill
                      status={row.status}
                      label={t(`status.${row.status}`)}
                    />
                    <InvitationDeliveryBadge invitation={row.invitation} />
                    {row.qualification ? (
                      <QualificationPill
                        label={row.qualification}
                        text={t(`qualification.${row.qualification}`)}
                      />
                    ) : null}
                    <IntegrityChip level={row.integrityLevel} />
                  </div>
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("table.expiresAt")}:{" "}
                    {row.expiresAt
                      ? formatMockDate(row.expiresAt, locale)
                      : "—"}
                  </p>
                  <button
                    type="button"
                    data-testid={`tracking-open-${row.assignment.id}`}
                    onClick={() => openDetail(row)}
                    className="inline-flex h-11 w-full items-center justify-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                  >
                    {t("table.open")}
                  </button>
                </article>
              </li>
            ))}
          </ul>

          <ListPaginationBar
            page={safePage}
            pageSize={pageSize}
            totalCount={filtered.length}
            loading={isLoading}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setPage(1)
            }}
            labels={{
              perPage: t("pagination.perPage"),
              pageSizeAria: t("pagination.pageSizeAria"),
              regionAria: t("pagination.regionAria"),
              summary: t("pagination.summary", {
                page: safePage,
                totalPages,
              }),
              prev: t("pagination.prev"),
              next: t("pagination.next"),
              count: t("pagination.count", { count: filtered.length }),
            }}
          />
        </>
      )}

      <Modal
        isOpen={selectedRow !== null}
        onClose={closeDetail}
        title={
          selectedRow
            ? selectedRow.candidateName
            : t("detail.titleFallback")
        }
        description={
          selectedRow
            ? t("detail.subtitle", {
                vacancy: selectedRow.vacancyTitle,
                version: selectedRow.versionLabel,
              })
            : undefined
        }
        size="xl"
        footerClassName="justify-between"
        footer={
          selectedRow ? (
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {renderActionButtons(selectedRow)}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {selectedRow.status !== "completed" &&
                selectedRow.qualification === "pending_review" ? (
                  <Link
                    href={`${PRUEBAS_HOME_HREF}/revision/${selectedRow.assignment.id}`}
                    className="inline-flex min-h-11 min-w-[10rem] items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-4 font-sans text-sm font-medium text-amber-800 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                    data-testid="tracking-open-review"
                  >
                    {t("detail.openReview")}
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={closeDetail}
                  className="inline-flex h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                >
                  {t("detail.close")}
                </button>
              </div>
            </div>
          ) : undefined
        }
      >
        {selectedRow ? (
          <div className="flex flex-col gap-5" data-testid="tracking-detail">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
                <p className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.status")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <AssignmentStatusPill
                    status={selectedRow.status}
                    label={t(`status.${selectedRow.status}`)}
                  />
                  <InvitationDeliveryBadge invitation={selectedRow.invitation} />
                  {selectedRow.qualification ? (
                    <QualificationPill
                      label={selectedRow.qualification}
                      text={t(`qualification.${selectedRow.qualification}`)}
                    />
                  ) : null}
                  <IntegrityChip level={selectedRow.integrityLevel} />
                </div>
              </div>
              <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
                <p className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.scoreHeading")}
                </p>
                <TrackingScoreRing
                  score={resultsDetail?.score}
                  maxScore={resultsDetail?.maxScore}
                  isLoading={
                    selectedRow.status === "completed" && isResultsLoading
                  }
                  emptyLabel={t("detail.scoreEmpty")}
                  scoreLabel={(score, maxScore) =>
                    t("results.scoreLabel", { score, maxScore })
                  }
                />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-border bg-background px-3 py-2.5">
                <dt className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.assignedAt")}
                </dt>
                <dd className="mt-1 font-sans text-sm font-medium text-foreground">
                  {formatMockDate(selectedRow.assignedAt, locale)}
                </dd>
              </div>
              <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-border bg-background px-3 py-2.5">
                <dt className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.expiresAt")}
                </dt>
                <dd className="mt-1 font-sans text-sm font-medium text-foreground">
                  {selectedRow.expiresAt
                    ? formatMockDate(selectedRow.expiresAt, locale)
                    : t("results.emptyValue")}
                </dd>
              </div>
              <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-border bg-background px-3 py-2.5">
                <dt className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.attempts")}
                </dt>
                <dd className="mt-1 font-sans text-sm font-medium text-foreground">
                  {t("detail.attemptsValue", {
                    used: selectedRow.attemptsUsed,
                    allowed: selectedRow.allowedAttempts,
                  })}
                </dd>
              </div>
              <div className="flex min-h-[4.5rem] flex-col justify-center rounded-xl border border-border bg-background px-3 py-2.5">
                <dt className="font-sans text-xs font-medium text-muted-foreground">
                  {t("detail.submittedAt")}
                </dt>
                <dd className="mt-1 font-sans text-sm font-medium text-foreground">
                  {resultsDetail?.assignment?.submittedAt
                    ? formatMockDate(
                        resultsDetail.assignment.submittedAt,
                        locale,
                      )
                    : t("results.emptyValue")}
                </dd>
              </div>
            </dl>

            {selectedRow.isApplicationClosed ? (
              <p
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-sans text-sm text-amber-800"
                data-testid="tracking-application-closed"
              >
                {t("detail.applicationFinal")}
              </p>
            ) : null}

            {selectedRow.qualification === "pending_review" &&
            selectedRow.status === "completed" ? (
              <Link
                href={`${PRUEBAS_HOME_HREF}/revision/${selectedRow.assignment.id}`}
                className="inline-flex min-h-11 w-fit items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-4 font-sans text-sm font-medium text-amber-800 hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                data-testid="tracking-open-review"
              >
                {t("detail.openReview")}
              </Link>
            ) : null}

            {canPerformTrackingAction(selectedRow.actions, "extend") ? (
              <div className="flex max-w-sm flex-col gap-1.5">
                <label
                  htmlFor="tracking-extend-date"
                  className="font-sans text-sm font-medium text-foreground"
                >
                  {t("detail.extendDate")}
                </label>
                <input
                  id="tracking-extend-date"
                  type="date"
                  data-testid="tracking-extend-date"
                  className={CONTROL_CLASS}
                  value={extendYmd}
                  onChange={(event) => setExtendYmd(event.target.value)}
                />
                <p className="font-sans text-xs text-muted-foreground">
                  {t("detail.extendHint")}
                </p>
              </div>
            ) : null}

            <div
              className="flex gap-1 rounded-xl border border-border bg-muted/40 p-1"
              role="tablist"
              aria-label={t("detail.tabsAria")}
            >
              <button
                type="button"
                role="tab"
                id="tracking-tab-results"
                aria-selected={activeTab === "results"}
                aria-controls="tracking-panel-results"
                className={tabButtonClass(activeTab === "results")}
                onClick={() => handleTabChange("results")}
                disabled={selectedRow.status !== "completed"}
              >
                {t("detail.tabs.results")}
              </button>
              <button
                type="button"
                role="tab"
                id="tracking-tab-timeline"
                aria-selected={activeTab === "timeline"}
                aria-controls="tracking-panel-timeline"
                className={tabButtonClass(activeTab === "timeline")}
                onClick={() => handleTabChange("timeline")}
              >
                {t("detail.tabs.timeline")}
              </button>
            </div>

            {activeTab === "results" ? (
              <div
                role="tabpanel"
                id="tracking-panel-results"
                aria-labelledby="tracking-tab-results"
                data-testid="tracking-results-panel"
              >
                <AssessmentFollowUpResultsBody
                  isLoading={isResultsLoading}
                  error={resultsError}
                  detail={resultsDetail}
                  locale={locale}
                  labels={resultsLabels}
                  onRetry={() => void loadResults()}
                  showAssignmentMeta={false}
                />
              </div>
            ) : null}

            {activeTab === "timeline" ? (
              <div
                role="tabpanel"
                id="tracking-panel-timeline"
                aria-labelledby="tracking-tab-timeline"
                className="rounded-xl border border-border bg-muted/20 px-4 py-4"
              >
                {selectedRow.events.length === 0 ? (
                  <p className="font-sans text-sm text-muted-foreground">
                    {t("timeline.empty")}
                  </p>
                ) : (
                  <ol
                    className="flex gap-0 overflow-x-auto pb-1"
                    data-testid="tracking-timeline"
                  >
                    {selectedRow.events.map((event, index) => {
                      const isLast = index === selectedRow.events.length - 1
                      return (
                        <li
                          key={event.id}
                          className={`flex min-w-[9.5rem] flex-1 flex-col ${isLast ? "" : "pr-3"}`}
                          data-testid="tracking-timeline-event"
                          data-kind={event.kind}
                        >
                          <div
                            className="mb-3 flex items-center"
                            aria-hidden
                          >
                            <span
                              className={`h-3 w-3 shrink-0 rounded-full bg-[var(--color-green-primary)] ${
                                isLast ? "ring-4 ring-emerald-500/20" : ""
                              }`}
                            />
                            {!isLast ? (
                              <span className="ml-2 h-0.5 w-full bg-emerald-400/70" />
                            ) : null}
                          </div>
                          <p className="font-sans text-sm font-semibold text-foreground">
                            {timelineLabel(event.kind)}
                          </p>
                          <p className="mt-0.5 font-sans text-xs text-muted-foreground">
                            {formatMockDate(event.at, locale)}
                          </p>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ResumeAttemptDialog
        assignmentId={resumeAssignmentId}
        candidateName={selectedRow?.candidateName ?? ""}
        onClose={() => setResumeAssignmentId(null)}
        onGranted={() => void load()}
      />

      <ConfirmDialog
        isOpen={confirmKind !== null}
        onClose={() => setConfirmKind(null)}
        title={
          confirmKind === "cancel"
            ? t("confirm.cancelTitle")
            : t("confirm.extendTitle")
        }
        description={
          confirmKind === "cancel"
            ? t("confirm.cancelDescription", {
                name: selectedRow?.candidateName ?? "",
              })
            : t("confirm.extendDescription", {
                name: selectedRow?.candidateName ?? "",
                date: extendYmd,
              })
        }
        confirmLabel={
          confirmKind === "cancel"
            ? t("confirm.cancelConfirm")
            : t("confirm.extendConfirm")
        }
        cancelLabel={t("confirm.dismiss")}
        onConfirm={() => void handleConfirm()}
        isConfirmLoading={isConfirmLoading}
      />

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </div>
  )
}
