"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { Plus } from "lucide-react"

import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { SearchableSelect } from "@/components/ui/searchable-select"
import Snackbar from "@/components/ui/Snackbar"
import {
  createAssessmentLink,
  getAssessmentLinksCatalog,
  resolveAssessmentLinkErrorMessage,
  setAssessmentLinkActive,
  type AssessmentLinkRow,
  type AssessmentLinkVacancyOption,
  type AssessmentLinkVersionOption,
} from "@/lib/api/recruiter-assessments-links"
import { listAssessmentTests } from "@/lib/api/recruiter-assessments-tests"
import { PORTAL_ASSESSMENT_KIND } from "@/lib/pruebas/assessment-kind"
import { formatMockDate } from "@/lib/pruebas/formatters"

const CONTROL_CLASS =
  "glass-input h-11 w-full rounded-md px-3 font-sans text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"

type ConfirmKind = "create" | "deactivate" | "reactivate"
type StatusFilter = "all" | "active" | "inactive"

interface VersionSelectOption {
  versionId: string
  testId: string
  testTitle: string
  versionNumber: number
  label: string
}

interface VacancySelectOption {
  vacancyId: string
  title: string
  companyName: string
}

function buildVersionSelectOptions(
  versions: readonly AssessmentLinkVersionOption[],
  technicalTestIds: ReadonlySet<string>,
): VersionSelectOption[] {
  return versions
    .filter((version) => technicalTestIds.has(version.testId))
    .map((version) => ({
      versionId: version.id,
      testId: version.testId,
      testTitle: version.testTitle,
      versionNumber: version.versionNumber,
      label: `${version.testTitle} · v${version.versionNumber}`,
    }))
    .sort((a, b) => {
      const titleCmp = a.testTitle.localeCompare(b.testTitle)
      if (titleCmp !== 0) return titleCmp
      return b.versionNumber - a.versionNumber
    })
}

function partitionCatalogVacancies(
  vacancies: readonly AssessmentLinkVacancyOption[],
): {
  open: VacancySelectOption[]
  excluded: { vacancyId: string; title: string }[]
} {
  const open: VacancySelectOption[] = []
  const excluded: { vacancyId: string; title: string }[] = []
  for (const vacancy of vacancies) {
    if (vacancy.linkable) {
      open.push({
        vacancyId: vacancy.id,
        title: vacancy.title,
        companyName: vacancy.companyName,
      })
      continue
    }
    if (vacancy.unavailableReason === "closed") {
      excluded.push({ vacancyId: vacancy.id, title: vacancy.title })
    }
  }
  open.sort((a, b) => a.title.localeCompare(b.title))
  excluded.sort((a, b) => a.title.localeCompare(b.title))
  return { open, excluded }
}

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

export function PruebasLinksScreen() {
  const t = useTranslations("PruebasPortal.links")
  const locale = useLocale()
  const searchParams = useSearchParams()

  const [versions, setVersions] = useState<AssessmentLinkVersionOption[]>([])
  const [vacancies, setVacancies] = useState<AssessmentLinkVacancyOption[]>([])
  const [links, setLinks] = useState<AssessmentLinkRow[]>([])
  const [technicalTestIds, setTechnicalTestIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isCatalogEmpty, setIsCatalogEmpty] = useState(false)

  const [versionId, setVersionId] = useState("")
  const [vacancyId, setVacancyId] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null)
  const [confirmRow, setConfirmRow] = useState<AssessmentLinkRow | null>(null)
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)
  const [preselectApplied, setPreselectApplied] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")

  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success" as "success" | "error",
    message: "",
  })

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
      const filteredVersions = catalog.versions.filter((version) =>
        technicalIds.has(version.testId),
      )
      const filteredLinks = catalog.links.filter((link) =>
        technicalIds.has(link.testId),
      )
      setVersions(filteredVersions)
      setVacancies(catalog.vacancies)
      setLinks(filteredLinks)
      setTechnicalTestIds(technicalIds)
      setIsCatalogEmpty(
        filteredVersions.length === 0 &&
          catalog.vacancies.length === 0 &&
          filteredLinks.length === 0,
      )
    } catch {
      setVersions([])
      setVacancies([])
      setLinks([])
      setTechnicalTestIds(new Set())
      setIsCatalogEmpty(false)
      setLoadError(t("errors.generic"))
    } finally {
      setIsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const versionOptions = useMemo(
    () => buildVersionSelectOptions(versions, technicalTestIds),
    [versions, technicalTestIds],
  )

  const { open: openVacancies, excluded: excludedVacancies } = useMemo(
    () => partitionCatalogVacancies(vacancies),
    [vacancies],
  )

  const vacancySelectOptions = useMemo(
    () => [
      ...openVacancies.map((option) => ({
        value: option.vacancyId,
        label: option.title,
      })),
      ...excludedVacancies.map((option) => ({
        value: option.vacancyId,
        label: t("form.excludedVacancyItem", { title: option.title }),
        disabled: true,
      })),
    ],
    [openVacancies, excludedVacancies, t],
  )

  const rows = useMemo(
    () => [...links].sort((a, b) => b.linkedAt.localeCompare(a.linkedAt)),
    [links],
  )

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    return rows.filter((row) => {
      if (statusFilter === "active" && !row.active) return false
      if (statusFilter === "inactive" && row.active) return false
      if (!query) return true
      const haystack = [row.testTitle, row.vacancyTitle, row.companyName]
        .join(" ")
        .toLocaleLowerCase()
      return haystack.includes(query)
    })
  }, [rows, searchQuery, statusFilter])

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== "all"

  const canSubmit = Boolean(versionId && vacancyId)

  const submitDisabledReason = !versionId
    ? t("validation.versionRequired")
    : !vacancyId
      ? t("validation.vacancyRequired")
      : null

  useEffect(() => {
    if (preselectApplied || isLoading || versionOptions.length === 0) return
    const fromQuery = searchParams.get("version")
    if (!fromQuery) {
      setPreselectApplied(true)
      return
    }
    if (versionOptions.some((option) => option.versionId === fromQuery)) {
      setVersionId(fromQuery)
    }
    setPreselectApplied(true)
  }, [preselectApplied, isLoading, versionOptions, searchParams])

  const selectedVacancy = openVacancies.find(
    (item) => item.vacancyId === vacancyId,
  )
  const selectedVersion = versionOptions.find(
    (item) => item.versionId === versionId,
  )

  const summaryText =
    selectedVacancy && selectedVersion
      ? t("form.preview", {
          version: selectedVersion.label,
          vacancy: selectedVacancy.title,
          company: selectedVacancy.companyName,
        })
      : selectedVacancy
        ? t("form.companySummary", { company: selectedVacancy.companyName })
        : t("form.companyEmpty")

  const showToast = (variant: "success" | "error", message: string) => {
    setSnackbar({ open: true, variant, message })
  }

  const openCreateModal = () => {
    setIsCreateOpen(true)
  }

  const closeCreateModal = () => {
    if (isConfirmLoading || confirmKind === "create") return
    setIsCreateOpen(false)
    setVacancyId("")
  }

  const openCreateConfirm = () => {
    if (!canSubmit) return
    setConfirmKind("create")
    setConfirmRow(null)
  }

  const openToggleConfirm = (row: AssessmentLinkRow) => {
    setConfirmRow(row)
    setConfirmKind(row.active ? "deactivate" : "reactivate")
  }

  const handleClearFilters = () => {
    setSearchQuery("")
    setStatusFilter("all")
  }

  const handleConfirm = async () => {
    if (!confirmKind) return
    setIsConfirmLoading(true)
    try {
      if (confirmKind === "create") {
        await createAssessmentLink({ vacancyId, testVersionId: versionId })
        showToast("success", t("toasts.linked"))
        setVacancyId("")
        setIsCreateOpen(false)
      } else if (confirmRow) {
        const nextActive = confirmKind === "reactivate"
        await setAssessmentLinkActive(confirmRow.id, nextActive)
        showToast(
          "success",
          nextActive ? t("toasts.reactivated") : t("toasts.deactivated"),
        )
      }
      setConfirmKind(null)
      setConfirmRow(null)
      await load()
    } catch (error) {
      showToast(
        "error",
        resolveAssessmentLinkErrorMessage(error, (key) =>
          t(key as "errors.generic"),
        ),
      )
      setConfirmKind(null)
      setConfirmRow(null)
    } finally {
      setIsConfirmLoading(false)
    }
  }

  const renderCreateButton = (options?: { testId?: string }) => (
    <Button
      variant="primary"
      className="min-h-11"
      onClick={openCreateModal}
      data-testid={options?.testId}
    >
      <Plus className="size-4" aria-hidden />
      {t("form.openCreate")}
    </Button>
  )

  const confirmTitle =
    confirmKind === "create"
      ? t("confirm.createTitle")
      : confirmKind === "deactivate"
        ? t("confirm.deactivateTitle")
        : t("confirm.reactivateTitle")

  const confirmDescription =
    confirmKind === "create"
      ? t("confirm.createDescription", {
          version: selectedVersion?.label ?? "",
          vacancy: selectedVacancy?.title ?? "",
        })
      : confirmKind === "deactivate"
        ? t("confirm.deactivateDescription", {
            version: confirmRow
              ? `${confirmRow.testTitle} · v${confirmRow.versionNumber}`
              : "",
            vacancy: confirmRow?.vacancyTitle ?? "",
          })
        : t("confirm.reactivateDescription", {
            version: confirmRow
              ? `${confirmRow.testTitle} · v${confirmRow.versionNumber}`
              : "",
            vacancy: confirmRow?.vacancyTitle ?? "",
          })

  const confirmLabel =
    confirmKind === "create"
      ? t("confirm.createConfirm")
      : confirmKind === "deactivate"
        ? t("confirm.deactivateConfirm")
        : t("confirm.reactivateConfirm")

  if (isLoading && links.length === 0 && !loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-links"
          title={t("title")}
          description={t("description")}
        />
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
        <PortalPageHeader
          id="pruebas-links"
          title={t("title")}
          description={t("description")}
        />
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
        <PortalPageHeader
          id="pruebas-links"
          title={t("title")}
          description={t("description")}
        />
        <EmptyState
          title={t("states.emptyTitle")}
          description={t("states.emptyDescription")}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-links"
        title={t("title")}
        description={t("description")}
        layout="split"
        actions={renderCreateButton({ testId: "links-open-create" })}
      />

      <section
        aria-labelledby="pruebas-links-list-heading"
        className="flex flex-col gap-4"
      >
        <h2
          id="pruebas-links-list-heading"
          className="font-display text-lg font-semibold text-foreground"
        >
          {t("list.title")}
        </h2>

        {rows.length === 0 ? (
          <EmptyState
            title={t("states.listEmptyTitle")}
            description={t("states.listEmptyDescription")}
            action={renderCreateButton()}
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-1.5 font-sans text-sm">
                <span className="font-medium text-foreground">
                  {t("list.searchLabel")}
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder={t("list.searchPlaceholder")}
                  className={CONTROL_CLASS}
                  data-testid="links-search"
                />
              </label>
              <label className="flex flex-col gap-1.5 font-sans text-sm">
                <span className="font-medium text-foreground">
                  {t("list.statusFilterLabel")}
                </span>
                <select
                  className={CONTROL_CLASS}
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as StatusFilter)
                  }
                  data-testid="links-status-filter"
                >
                  <option value="all">{t("list.statusAll")}</option>
                  <option value="active">{t("list.statusActive")}</option>
                  <option value="inactive">{t("list.statusInactive")}</option>
                </select>
              </label>
            </div>

            {hasActiveFilters ? (
              <div>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={handleClearFilters}
                  data-testid="links-clear-filters"
                >
                  {t("list.clearFilters")}
                </Button>
              </div>
            ) : null}

            {filteredRows.length === 0 ? (
              <EmptyState
                title={t("states.filterEmptyTitle")}
                description={t("states.filterEmptyDescription")}
                action={
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={handleClearFilters}
                  >
                    {t("list.clearFilters")}
                  </Button>
                }
              />
            ) : (
              <>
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
                      {filteredRows.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b border-border last:border-b-0 transition-colors hover:bg-muted/40"
                          data-testid="link-row"
                          data-link-id={row.id}
                        >
                          <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                            {row.testTitle}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                              {t("list.versionValue", {
                                number: row.versionNumber,
                              })}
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
                              variant={row.active ? "outline" : "primary"}
                              className="min-h-11"
                              onClick={() => openToggleConfirm(row)}
                            >
                              {row.active
                                ? t("list.deactivate")
                                : t("list.reactivate")}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <ul className="flex flex-col gap-3 lg:hidden">
                  {filteredRows.map((row) => (
                    <li
                      key={row.id}
                      className="glass-card flex flex-col gap-3 rounded-2xl p-4"
                      data-testid="link-row"
                      data-link-id={row.id}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-col gap-2">
                          <p className="font-display text-base font-semibold text-foreground">
                            {row.testTitle}
                          </p>
                          <span className="inline-flex w-fit rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                            {t("list.versionValue", {
                              number: row.versionNumber,
                            })}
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
                          <dt className="text-muted-foreground">
                            {t("list.vacancy")}
                          </dt>
                          <dd className="text-foreground">{row.vacancyTitle}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">
                            {t("list.company")}
                          </dt>
                          <dd className="text-foreground">{row.companyName}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">
                            {t("list.linkedAt")}
                          </dt>
                          <dd className="text-foreground">
                            {formatMockDate(row.linkedAt, locale)}
                          </dd>
                        </div>
                      </dl>
                      <Button
                        variant={row.active ? "outline" : "primary"}
                        className="min-h-11 w-full"
                        onClick={() => openToggleConfirm(row)}
                      >
                        {row.active
                          ? t("list.deactivate")
                          : t("list.reactivate")}
                      </Button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </section>

      <Modal
        isOpen={isCreateOpen}
        onClose={closeCreateModal}
        title={t("form.title")}
        size="lg"
        closeOnEscape={confirmKind !== "create"}
        closeOnOverlayClick={confirmKind !== "create"}
        footer={
          <>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={closeCreateModal}
              disabled={isConfirmLoading || confirmKind === "create"}
            >
              {t("confirm.cancel")}
            </Button>
            <Button
              variant="primary"
              className="min-h-11"
              onClick={openCreateConfirm}
              disabled={!canSubmit || isConfirmLoading}
              data-testid="links-submit"
            >
              {t("form.submit")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 font-sans text-sm">
              <span className="font-medium text-foreground">
                {t("form.version")}
              </span>
              <SearchableSelect
                testId="links-version-select"
                value={versionId}
                onChange={setVersionId}
                placeholder={t("form.versionPlaceholder")}
                emptyFilterLabel={t("form.noOptions")}
                openOptionsLabel={t("form.openOptions")}
                options={versionOptions.map((option) => ({
                  value: option.versionId,
                  label: option.label,
                }))}
              />
            </label>

            <label className="flex flex-col gap-1.5 font-sans text-sm">
              <span className="font-medium text-foreground">
                {t("form.vacancy")}
              </span>
              <SearchableSelect
                testId="links-vacancy-select"
                value={vacancyId}
                onChange={setVacancyId}
                placeholder={t("form.vacancyPlaceholder")}
                emptyFilterLabel={t("form.noOptions")}
                openOptionsLabel={t("form.openOptions")}
                options={vacancySelectOptions}
              />
            </label>
          </div>

          <p
            className="font-sans text-sm text-muted-foreground"
            data-testid="links-company-summary"
          >
            {summaryText}
          </p>

          {submitDisabledReason ? (
            <p className="sr-only">{submitDisabledReason}</p>
          ) : null}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={confirmKind !== null}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel={confirmLabel}
        cancelLabel={t("confirm.cancel")}
        onConfirm={() => void handleConfirm()}
        onClose={() => {
          if (isConfirmLoading) return
          setConfirmKind(null)
          setConfirmRow(null)
        }}
        isConfirmLoading={isConfirmLoading}
        overlayZIndexClass={
          confirmKind === "create" ? "z-[100]" : undefined
        }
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
