"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"

import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  createAssessmentAssignments,
  getAssessmentAssignmentBatchFailures,
  getEligibleCandidates,
  resolveAssessmentAssignmentErrorMessage,
  type AssessmentEligibilityReason,
  type AssessmentEligibleCandidate,
} from "@/lib/api/recruiter-assessments-assignments"
import {
  getAssessmentLinksCatalog,
  type AssessmentLinkRow,
} from "@/lib/api/recruiter-assessments-links"
import { listAssessmentTests } from "@/lib/api/recruiter-assessments-tests"
import {
  defaultExpiresAtYmd,
  expiresAtIsoFromYmd,
  isAllowedAttemptsValid,
  isExpiresAtValid,
} from "@/lib/pruebas/assignments"
import { PORTAL_ASSESSMENT_KIND } from "@/lib/pruebas/assessment-kind"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const ELIGIBILITY_REASON_KEYS = new Set<AssessmentEligibilityReason>([
  "vacancy_mismatch",
  "application_inactive",
  "application_final",
  "vacancy_closed",
  "link_inactive",
  "test_not_published",
  "duplicate_assignment",
])

function LinkStatusBadge({
  active,
  activeLabel,
  inactiveLabel,
}: {
  active: boolean
  activeLabel: string
  inactiveLabel: string
}) {
  return (
    <span
      className={
        active
          ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-900"
          : "inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
      }
    >
      <span
        className={
          active
            ? "h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-700"
            : "h-1.5 w-1.5 shrink-0 rounded-full bg-muted-foreground"
        }
        aria-hidden
      />
      {active ? activeLabel : inactiveLabel}
    </span>
  )
}

function AssignmentsPageHeader({
  returnTo,
  title,
  description,
  backLabel,
  backAria,
}: {
  returnTo: string | null
  title: string
  description: string
  backLabel: string
  backAria: string
}) {
  return (
    <div className="flex flex-col gap-3">
      {returnTo ? (
        <Link
          href={returnTo}
          className="inline-flex min-h-11 w-fit items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
          data-testid="assignments-back-to-rrhh"
          aria-label={backAria}
        >
          {backLabel}
        </Link>
      ) : null}
      <PortalPageHeader
        id="pruebas-assignments"
        title={title}
        description={description}
      />
    </div>
  )
}

export function PruebasAssignmentsScreen() {
  const t = useTranslations("PruebasPortal.assignments")
  const locale = useLocale()
  const searchParams = useSearchParams()
  const returnTo = parseSafeRrhhReturnTo(searchParams.get("returnTo"))

  const [links, setLinks] = useState<AssessmentLinkRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isCatalogEmpty, setIsCatalogEmpty] = useState(false)

  const [activeLink, setActiveLink] = useState<AssessmentLinkRow | null>(null)
  const [candidates, setCandidates] = useState<AssessmentEligibleCandidate[]>(
    [],
  )
  const [isCandidatesLoading, setIsCandidatesLoading] = useState(false)
  const [candidatesError, setCandidatesError] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [expiresYmd, setExpiresYmd] = useState(() =>
    defaultExpiresAtYmd(new Date().toISOString()),
  )
  const [allowedAttempts, setAllowedAttempts] = useState(1)
  const [formError, setFormError] = useState<string | null>(null)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)

  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success" as "success" | "error",
    message: "",
  })

  const nowIso = useMemo(() => new Date().toISOString(), [activeLink?.id])

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [catalog, tests] = await Promise.all([
        getAssessmentLinksCatalog(),
        listAssessmentTests(),
      ])
      const technicalIds = new Set(
        tests
          .filter((test) => test.kind === PORTAL_ASSESSMENT_KIND)
          .map((test) => test.id),
      )
      const filteredLinks = catalog.links
        .filter((link) => technicalIds.has(link.testId))
        .sort((a, b) => b.linkedAt.localeCompare(a.linkedAt))
      setLinks(filteredLinks)
      setIsCatalogEmpty(filteredLinks.length === 0)
    } catch {
      setLinks([])
      setIsCatalogEmpty(false)
      setLoadError(t("errors.generic"))
    } finally {
      setIsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const eligibleRows = useMemo(
    () => candidates.filter((row) => row.isEligible),
    [candidates],
  )

  useEffect(() => {
    setSelectedIds((current) => {
      if (current.size === 0) return current
      const eligibleIds = new Set(eligibleRows.map((row) => row.applicationId))
      const next = new Set(
        [...current].filter((id) => eligibleIds.has(id)),
      )
      return next.size === current.size ? current : next
    })
  }, [eligibleRows])

  const selectedPreview = candidates.filter((row) =>
    selectedIds.has(row.applicationId),
  )

  const versionLabel = activeLink
    ? `${activeLink.testTitle} · v${activeLink.versionNumber}`
    : ""

  const reasonLabel = (reason: AssessmentEligibilityReason | null | "unknown") => {
    if (!reason || reason === "unknown" || !ELIGIBILITY_REASON_KEYS.has(reason)) {
      return t("reasons.unknown")
    }
    return t(`reasons.${reason}` as "reasons.duplicate_assignment")
  }

  const showToast = (variant: "success" | "error", message: string) => {
    setSnackbar({ open: true, variant, message })
  }

  const loadEligibleCandidates = useCallback(
    async (link: AssessmentLinkRow) => {
      setIsCandidatesLoading(true)
      setCandidatesError(null)
      try {
        const result = await getEligibleCandidates(link.id)
        setCandidates(result.candidates)
      } catch (error) {
        setCandidates([])
        setCandidatesError(
          resolveAssessmentAssignmentErrorMessage(error, (key) => t(key)),
        )
      } finally {
        setIsCandidatesLoading(false)
      }
    },
    [t],
  )

  const openAssignModal = (link: AssessmentLinkRow) => {
    if (!link.active) return
    setActiveLink(link)
    setSelectedIds(new Set())
    setExpiresYmd(defaultExpiresAtYmd(new Date().toISOString()))
    setAllowedAttempts(1)
    setFormError(null)
    setIsConfirmOpen(false)
    setCandidates([])
    void loadEligibleCandidates(link)
  }

  const closeAssignModal = () => {
    if (isConfirmLoading) return
    setActiveLink(null)
    setCandidates([])
    setSelectedIds(new Set())
    setFormError(null)
    setCandidatesError(null)
    setIsConfirmOpen(false)
  }

  const toggleRow = (row: AssessmentEligibleCandidate) => {
    if (!row.isEligible) return
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(row.applicationId)) {
        next.delete(row.applicationId)
      } else {
        next.add(row.applicationId)
      }
      return next
    })
    setFormError(null)
  }

  const selectAllEligible = () => {
    setSelectedIds(new Set(eligibleRows.map((row) => row.applicationId)))
    setFormError(null)
  }

  const clearSelection = () => {
    setSelectedIds(new Set())
    setFormError(null)
  }

  const openConfirm = () => {
    setFormError(null)
    if (!activeLink) {
      setFormError(t("validation.versionRequired"))
      return
    }
    if (selectedIds.size === 0) {
      setFormError(t("validation.selectionRequired"))
      return
    }
    if (!isExpiresAtValid(expiresYmd, nowIso)) {
      setFormError(t("validation.expiresInvalid"))
      return
    }
    if (!isAllowedAttemptsValid(allowedAttempts)) {
      setFormError(t("validation.attemptsInvalid"))
      return
    }
    setIsConfirmOpen(true)
  }

  const handleConfirm = async () => {
    if (!activeLink) return
    setIsConfirmLoading(true)
    try {
      const result = await createAssessmentAssignments({
        linkId: activeLink.id,
        applicationIds: [...selectedIds],
        expiresAtUtc: expiresAtIsoFromYmd(expiresYmd, nowIso),
        allowedAttempts,
      })
      showToast(
        "success",
        t("toasts.assigned", { count: result.assignments.length }),
      )
      setSelectedIds(new Set())
      setIsConfirmOpen(false)
      await loadEligibleCandidates(activeLink)
    } catch (error) {
      const failures = getAssessmentAssignmentBatchFailures(error)
      if (failures.length > 0) {
        const names = failures
          .map((failure) => {
            const row = candidates.find(
              (item) => item.applicationId === failure.applicationId,
            )
            const name = row?.fullName ?? failure.applicationId
            return t("toasts.failureItem", {
              name,
              reason: reasonLabel(failure.reason),
            })
          })
          .join(t("toasts.failureSeparator"))
        showToast(
          "error",
          t("toasts.rejected", { details: names || t("errors.generic") }),
        )
      } else {
        showToast(
          "error",
          resolveAssessmentAssignmentErrorMessage(error, (key) => t(key)),
        )
      }
      setIsConfirmOpen(false)
    } finally {
      setIsConfirmLoading(false)
    }
  }

  const formattedExpires = useMemo(() => {
    if (!isExpiresAtValid(expiresYmd, nowIso)) return expiresYmd
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
      }).format(new Date(expiresAtIsoFromYmd(expiresYmd, nowIso)))
    } catch {
      return expiresYmd
    }
  }, [expiresYmd, locale, nowIso])

  const pageHeader = (
    <AssignmentsPageHeader
      returnTo={returnTo}
      title={t("title")}
      description={t("description")}
      backLabel={t("backToRrhh")}
      backAria={t("backToRrhhAria")}
    />
  )

  if (isLoading && links.length === 0 && !loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        {pageHeader}
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={5} />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        {pageHeader}
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError || t("states.errorDescription")}
          action={
            <Button variant="outline" className="min-h-11" onClick={() => void load()}>
              {t("states.retry")}
            </Button>
          }
        />
      </div>
    )
  }

  if (isCatalogEmpty) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        {pageHeader}
        <EmptyState
          title={t("states.listEmptyTitle")}
          description={t("states.listEmptyDescription")}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      {pageHeader}

      <section
        aria-labelledby="pruebas-assignments-links-heading"
        className="flex flex-col gap-4"
      >
        <h2
          id="pruebas-assignments-links-heading"
          className="font-display text-lg font-semibold text-foreground"
        >
          {t("list.title")}
        </h2>

        <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.test")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.version")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.vacancy")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.company")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.status")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.linkedAt")}
                </th>
                <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("list.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {links.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-border last:border-b-0 transition-colors hover:bg-muted/40"
                  data-testid="assignment-link-row"
                  data-link-id={row.id}
                >
                  <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                    {row.testTitle}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                      {t("list.versionValue", { number: row.versionNumber })}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-sans text-sm text-foreground">
                    {row.vacancyTitle}
                  </td>
                  <td className="px-4 py-3 font-sans text-sm text-foreground">
                    {row.companyName}
                  </td>
                  <td className="px-4 py-3">
                    <LinkStatusBadge
                      active={row.active}
                      activeLabel={t("list.statusActive")}
                      inactiveLabel={t("list.statusInactive")}
                    />
                  </td>
                  <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                    {formatMockDate(row.linkedAt, locale)}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      variant="primary"
                      className="min-h-11"
                      disabled={!row.active}
                      onClick={() => openAssignModal(row)}
                      data-testid={`assignment-open-${row.id}`}
                    >
                      {t("list.assign")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="flex flex-col gap-3 lg:hidden">
          {links.map((row) => (
            <li
              key={row.id}
              className="glass-card flex flex-col gap-3 rounded-2xl p-4"
              data-testid="assignment-link-row"
              data-link-id={row.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-col gap-2">
                  <p className="font-display text-base font-semibold text-foreground">
                    {row.testTitle}
                  </p>
                  <span className="inline-flex w-fit rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                    {t("list.versionValue", { number: row.versionNumber })}
                  </span>
                </div>
                <LinkStatusBadge
                  active={row.active}
                  activeLabel={t("list.statusActive")}
                  inactiveLabel={t("list.statusInactive")}
                />
              </div>
              <dl className="grid gap-1 font-sans text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{t("list.vacancy")}</dt>
                  <dd className="text-foreground">{row.vacancyTitle}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{t("list.company")}</dt>
                  <dd className="text-foreground">{row.companyName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">{t("list.linkedAt")}</dt>
                  <dd className="text-muted-foreground">
                    {formatMockDate(row.linkedAt, locale)}
                  </dd>
                </div>
              </dl>
              <Button
                variant="primary"
                className="min-h-11 w-full"
                disabled={!row.active}
                onClick={() => openAssignModal(row)}
                data-testid={`assignment-open-${row.id}`}
              >
                {t("list.assign")}
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <Modal
        isOpen={Boolean(activeLink)}
        onClose={closeAssignModal}
        title={t("modal.title")}
        description={
          activeLink
            ? t("modal.description", {
                version: versionLabel,
                vacancy: activeLink.vacancyTitle,
              })
            : undefined
        }
        size="lg"
        fillHeight
        footer={
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p
              className="font-sans text-sm text-muted-foreground"
              data-testid="assignments-selection-count"
            >
              {t("candidates.selectedCount", { count: selectedIds.size })}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                onClick={closeAssignModal}
                disabled={isConfirmLoading}
              >
                {t("modal.close")}
              </Button>
              <Button
                variant="primary"
                className="min-h-11"
                onClick={openConfirm}
                disabled={isCandidatesLoading || Boolean(candidatesError)}
                data-testid="assignments-submit"
              >
                {t("form.submit")}
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 font-sans text-sm">
              <span className="font-medium text-foreground">
                {t("form.expiresAt")}
              </span>
              <input
                type="date"
                className={CONTROL_CLASS}
                value={expiresYmd}
                onChange={(event) => {
                  setExpiresYmd(event.target.value)
                  setFormError(null)
                }}
                data-testid="assignments-expires"
              />
              <span className="text-xs text-muted-foreground">
                {t("form.expiresHint", { days: 14 })}
              </span>
            </label>

            <label className="flex flex-col gap-1.5 font-sans text-sm">
              <span className="font-medium text-foreground">
                {t("form.attempts")}
              </span>
              <input
                type="number"
                min={1}
                step={1}
                className={CONTROL_CLASS}
                value={allowedAttempts}
                onChange={(event) => {
                  setAllowedAttempts(Number(event.target.value))
                  setFormError(null)
                }}
                data-testid="assignments-attempts"
              />
            </label>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-display text-base font-semibold text-foreground">
              {t("candidates.title")}
            </h3>

            {isCandidatesLoading ? (
              <LoadingSkeleton rows={4} />
            ) : candidatesError ? (
              <ErrorState
                title={t("states.errorTitle")}
                description={candidatesError}
                action={
                  activeLink ? (
                    <Button
                      variant="outline"
                      className="min-h-11"
                      onClick={() => void loadEligibleCandidates(activeLink)}
                    >
                      {t("states.retry")}
                    </Button>
                  ) : null
                }
              />
            ) : candidates.length === 0 ? (
              <EmptyState
                title={t("states.noEvaluationCandidatesTitle")}
                description={t("states.noEvaluationCandidatesDescription")}
              />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={selectAllEligible}
                    disabled={eligibleRows.length === 0}
                    className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    data-testid="assignments-select-eligible"
                  >
                    {t("candidates.selectEligible")}
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    disabled={selectedIds.size === 0}
                    className="inline-flex h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                    data-testid="assignments-clear-selection"
                  >
                    {t("candidates.clearSelection")}
                  </button>
                </div>

                <div className="hidden overflow-x-auto rounded-xl border border-border lg:block">
                  <table className="w-full min-w-[640px] border-collapse text-left font-sans text-sm">
                    <thead className="bg-muted/50">
                      <tr>
                        <th className="px-4 py-3 font-medium text-foreground">
                          <span className="sr-only">
                            {t("candidates.select")}
                          </span>
                        </th>
                        <th className="px-4 py-3 font-medium text-foreground">
                          {t("candidates.name")}
                        </th>
                        <th className="px-4 py-3 font-medium text-foreground">
                          {t("candidates.email")}
                        </th>
                        <th className="px-4 py-3 font-medium text-foreground">
                          {t("candidates.stage")}
                        </th>
                        <th className="px-4 py-3 font-medium text-foreground">
                          {t("candidates.eligibility")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidates.map((row) => (
                        <tr
                          key={row.applicationId}
                          className="border-t border-border"
                          data-testid="assignment-candidate-row"
                          data-application-id={row.applicationId}
                          data-eligible={row.isEligible ? "true" : "false"}
                        >
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              className="h-5 w-5 rounded border-border"
                              checked={selectedIds.has(row.applicationId)}
                              disabled={!row.isEligible}
                              onChange={() => toggleRow(row)}
                              aria-label={t("candidates.selectAria", {
                                name: row.fullName,
                              })}
                              data-testid={`assignment-check-${row.applicationId}`}
                            />
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            {row.fullName}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {row.email}
                          </td>
                          <td className="px-4 py-3 text-foreground">
                            {row.stageName}
                          </td>
                          <td className="px-4 py-3">
                            {row.isEligible ? (
                              <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-900">
                                {t("candidates.eligible")}
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                                {reasonLabel(row.reason)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="flex flex-col gap-3 lg:hidden">
                  {candidates.map((row) => (
                    <li
                      key={row.applicationId}
                      className="glass-card flex flex-col gap-3 rounded-2xl p-4"
                      data-testid="assignment-candidate-row"
                      data-application-id={row.applicationId}
                      data-eligible={row.isEligible ? "true" : "false"}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          className="mt-1 h-5 w-5 rounded border-border"
                          checked={selectedIds.has(row.applicationId)}
                          disabled={!row.isEligible}
                          onChange={() => toggleRow(row)}
                          aria-label={t("candidates.selectAria", {
                            name: row.fullName,
                          })}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-base font-semibold text-foreground">
                            {row.fullName}
                          </p>
                          <p className="font-sans text-sm text-muted-foreground">
                            {row.email}
                          </p>
                          <p className="mt-1 font-sans text-sm text-foreground">
                            {row.stageName}
                          </p>
                          <p className="mt-2">
                            {row.isEligible ? (
                              <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-900">
                                {t("candidates.eligible")}
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                                {reasonLabel(row.reason)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {selectedPreview.length > 0 ? (
            <aside
              className="rounded-xl border border-border bg-muted/30 px-4 py-3"
              data-testid="assignments-preview"
            >
              <p className="font-sans text-sm font-medium text-foreground">
                {t("preview.title")}
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 font-sans text-sm text-foreground">
                {selectedPreview.map((row) => (
                  <li key={row.applicationId}>{row.fullName}</li>
                ))}
              </ul>
              <p className="mt-2 font-sans text-sm text-muted-foreground">
                {t("preview.summary", {
                  version: versionLabel,
                  vacancy: activeLink?.vacancyTitle ?? "",
                  expires: formattedExpires,
                  attempts: allowedAttempts,
                })}
              </p>
              <p className="mt-1 font-sans text-xs text-muted-foreground">
                {t("preview.noEmail")}
              </p>
            </aside>
          ) : null}

          {formError ? (
            <p className="font-sans text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={isConfirmOpen}
        title={t("confirm.title")}
        description={t("confirm.description", {
          count: selectedIds.size,
          version: versionLabel,
          vacancy: activeLink?.vacancyTitle ?? "",
          expires: formattedExpires,
          attempts: allowedAttempts,
        })}
        confirmLabel={t("confirm.confirm")}
        cancelLabel={t("confirm.cancel")}
        onConfirm={() => void handleConfirm()}
        onClose={() => {
          if (isConfirmLoading) return
          setIsConfirmOpen(false)
        }}
        isConfirmLoading={isConfirmLoading}
        overlayZIndexClass="z-[80]"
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
