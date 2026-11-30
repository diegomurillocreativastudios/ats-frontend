"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { Plus } from "lucide-react"

import { EvaluationActionsMenu } from "@/components/pruebas/evaluations/evaluation-actions-menu"
import {
  PruebasEvaluationEditor,
} from "@/components/pruebas/evaluations/pruebas-evaluation-editor"
import { AssessmentStatusBadge } from "@/components/pruebas/shared/assessment-status-badge"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import Snackbar from "@/components/ui/Snackbar"
import { VacancyPickerField } from "@/components/pruebas/wizard/vacancy-picker-field"
import {
  fetchRecruiterVacancyOptions,
  type RecruiterVacancyOption,
} from "@/lib/api/admin-interviews-calendar"
import { SHOW_VACANCY_ASSESSMENT_WIZARD } from "@/lib/pruebas/wizard-feature"
import {
  resolveTemplateErrorMessage,
  saveAssessmentAsTemplate,
} from "@/lib/api/recruiter-assessments-templates"
import {
  archiveAssessmentTest,
  deleteAssessmentTest,
  duplicateAssessmentTest,
  listAssessmentTests,
  publishAssessmentTest,
  resolveAssessmentErrorMessage,
  type AssessmentTestView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  filterEvaluations,
  getEvaluationActions,
  paginateEvaluations,
  type EvaluationAction,
  type EvaluationListFilters,
} from "@/lib/pruebas/evaluations"
import { isPortalListedKind } from "@/lib/pruebas/assessment-kind"
import { isIpipLockedCopy } from "@/lib/pruebas/ipip"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import type { AssessmentLifecycleStatus } from "@/lib/pruebas/types"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const EMPTY_FILTERS: EvaluationListFilters = {
  query: "",
  kind: null,
  lifecycleStatus: null,
}

type ConfirmKind = "publish" | "archive" | "delete" | null

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

interface PruebasEvaluationsListProps {
  initialCreateOpen?: boolean
}

function filtersHaveValues(filters: EvaluationListFilters): boolean {
  return Boolean(
    filters.query.trim() || filters.kind || filters.lifecycleStatus,
  )
}

function readHttpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return null
  }
  const status = (error as { status?: unknown }).status
  return typeof status === "number" ? status : null
}

function confirmActionErrorMessage(
  error: unknown,
  action: Exclude<ConfirmKind, null>,
  lifecycleStatus: AssessmentTestView["lifecycleStatus"],
  t: (key: string) => string,
): string {
  const status = readHttpStatus(error)
  if (status === 404) return t("errors.not_found")
  if (status === 409 && action === "archive") {
    return t("errors.already_archived")
  }
  if (status === 409 && action === "publish") {
    return t("errors.publish_conflict")
  }
  if (status === 400 && action === "publish") {
    return lifecycleStatus === "archived"
      ? t("errors.draft_incomplete_archived")
      : t("errors.draft_incomplete")
  }
  return resolveAssessmentErrorMessage(error, t)
}

function confirmDialogCopy(
  kind: ConfirmKind,
  lifecycleStatus: AssessmentTestView["lifecycleStatus"] | undefined,
  t: (key: string) => string,
): {
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
} {
  if (kind === "delete") {
    return {
      title: t("confirmDelete.title"),
      description: t("confirmDelete.description"),
      confirmLabel: t("confirmDelete.confirm"),
      cancelLabel: t("confirmDelete.cancel"),
    }
  }
  if (kind === "archive") {
    return {
      title: t("confirmArchive.title"),
      description: t("confirmArchive.description"),
      confirmLabel: t("confirmArchive.confirm"),
      cancelLabel: t("confirmArchive.cancel"),
    }
  }
  return {
    title: t("confirmPublish.title"),
    description:
      lifecycleStatus === "archived"
        ? t("confirmPublish.archivedDescription")
        : t("confirmPublish.description"),
    confirmLabel: t("confirmPublish.confirm"),
    cancelLabel: t("confirmPublish.cancel"),
  }
}

function duplicateActionErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const status = readHttpStatus(error)
  if (status === 404) return t("errors.not_found")
  if (status === 400) return t("errors.duplicate_title_blank")
  if (status === 409) return t("errors.duplicate_no_version")
  return resolveAssessmentErrorMessage(error, t)
}

export function PruebasEvaluationsList({
  initialCreateOpen = false,
}: PruebasEvaluationsListProps) {
  const t = useTranslations("PruebasPortal.evaluations")
  const tTab = useTranslations("PruebasPortal.vacancyTab")
  const tLibrary = useTranslations("PruebasPortal.library")
  const locale = useLocale()
  const router = useRouter()

  const [tests, setTests] = useState<AssessmentTestView[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isStoreEmpty, setIsStoreEmpty] = useState(false)
  const [filters, setFilters] = useState<EvaluationListFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [isCreateOpen, setIsCreateOpen] = useState(initialCreateOpen)
  const [editingTestId, setEditingTestId] = useState<string | null>(null)
  const sessionPersistedRef = useRef(false)
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null)
  const [confirmTest, setConfirmTest] = useState<AssessmentTestView | null>(
    null,
  )
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)
  const [saveToLibraryOnPublish, setSaveToLibraryOnPublish] = useState(false)
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      // GET /tests ignores `type`: filter on the client.
      const rows = await listAssessmentTests()
      const listed = rows.filter((row) => isPortalListedKind(row.kind))
      setTests(listed)
      setIsStoreEmpty(listed.length === 0)
    } catch (error) {
      setTests([])
      setIsStoreEmpty(false)
      setLoadError(resolveAssessmentErrorMessage(error, t))
    } finally {
      setIsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const closeEditor = useCallback(() => {
    setIsCreateOpen(false)
    setEditingTestId(null)
    const shouldReload = sessionPersistedRef.current
    sessionPersistedRef.current = false
    if (shouldReload) {
      void load()
    }
    router.replace(`${PRUEBAS_HOME_HREF}/evaluaciones`)
  }, [load, router])

  const handlePersisted = useCallback(() => {
    sessionPersistedRef.current = true
    setSnackbar({
      open: true,
      variant: "success",
      message: t("editor.toasts.saved"),
    })
    closeEditor()
  }, [closeEditor, t])

  const filtered = useMemo(
    () => filterEvaluations(tests, filters),
    [tests, filters],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize) || 1)
  const safePage = Math.min(page, totalPages)
  const pageItems = useMemo(
    () => paginateEvaluations(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  )

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages)
    }
  }, [page, totalPages])

  const patchFilters = (patch: Partial<EvaluationListFilters>) => {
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

  const handleMenuAction = async (
    action: EvaluationAction,
    test: AssessmentTestView,
  ) => {
    if (action === "edit") {
      // IPIP copies use their own page editor (texts only, questions locked).
      if (isIpipLockedCopy(test)) {
        router.push(`${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/editar`)
        return
      }
      setIsCreateOpen(false)
      setEditingTestId(test.id)
      return
    }
    if (action === "publish") {
      setConfirmKind("publish")
      setConfirmTest(test)
      return
    }
    if (action === "archive") {
      setConfirmKind("archive")
      setConfirmTest(test)
      return
    }
    if (action === "delete") {
      setConfirmKind("delete")
      setConfirmTest(test)
      return
    }
    if (action === "duplicate") {
      try {
        await duplicateAssessmentTest(
          test.id,
          t("duplicateTitle", { title: test.title }),
        )
        showToast("success", t("toasts.duplicated"))
        await load()
      } catch (error) {
        showToast("error", duplicateActionErrorMessage(error, t))
      }
    }
  }

  const handleConfirm = async () => {
    if (!confirmTest || !confirmKind) return
    setIsConfirmLoading(true)
    try {
      if (confirmKind === "publish") {
        await publishAssessmentTest(confirmTest.id)
        if (saveToLibraryOnPublish) {
          try {
            await saveAssessmentAsTemplate(confirmTest.id, {
              title: confirmTest.title,
            })
            showToast("success", tLibrary("toasts.publishedAndSaved"))
          } catch (templateError) {
            // The test is already published; only the library step failed.
            showToast(
              "error",
              `${t("toasts.published")} ${resolveTemplateErrorMessage(templateError, tLibrary)}`,
            )
          }
        } else {
          showToast("success", t("toasts.published"))
        }
      } else if (confirmKind === "archive") {
        await archiveAssessmentTest(confirmTest.id)
        showToast("success", t("toasts.archived"))
      } else {
        await deleteAssessmentTest(confirmTest.id)
        showToast("success", t("toasts.deleted"))
      }
      setConfirmKind(null)
      setConfirmTest(null)
      setSaveToLibraryOnPublish(false)
      await load()
    } catch (error) {
      showToast(
        "error",
        confirmActionErrorMessage(
          error,
          confirmKind,
          confirmTest.lifecycleStatus,
          t,
        ),
      )
    } finally {
      setIsConfirmLoading(false)
    }
  }

  const actionLabels = {
    view: t("actions.view"),
    preview: t("actions.preview"),
    edit: t("actions.openEdit"),
    duplicate: t("actions.duplicate"),
    publish: t("actions.publish"),
    archive: t("actions.archive"),
    versions: t("actions.versions"),
    delete: t("actions.delete"),
  }

  const openCreate = () => {
    setEditingTestId(null)
    setIsCreateOpen(true)
  }

  const [isAiPickerOpen, setIsAiPickerOpen] = useState(false)
  const [isContinuingAi, setIsContinuingAi] = useState(false)
  const [aiVacancies, setAiVacancies] = useState<RecruiterVacancyOption[] | null>(null)
  const [aiVacancyError, setAiVacancyError] = useState(false)
  const [selectedAiVacancyId, setSelectedAiVacancyId] = useState("")

  useEffect(() => {
    if (!isAiPickerOpen) return
    let cancelled = false
    setAiVacancyError(false)
    fetchRecruiterVacancyOptions()
      .then((list) => {
        if (!cancelled) setAiVacancies(list)
      })
      .catch(() => {
        if (!cancelled) setAiVacancyError(true)
      })
    return () => {
      cancelled = true
    }
  }, [isAiPickerOpen])

  const createButton = (
    <div className="flex flex-wrap items-center gap-2">
      {SHOW_VACANCY_ASSESSMENT_WIZARD ? (
          <Button
            variant="outline"
            className="h-11 whitespace-nowrap px-5"
            onClick={() => {
              setSelectedAiVacancyId("")
              setIsContinuingAi(false)
              setIsAiPickerOpen(true)
            }}
          >
          <Plus className="size-4 shrink-0" aria-hidden />
          {t("createWithAi")}
        </Button>
      ) : null}
      <button
        type="button"
        onClick={openCreate}
        className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md bg-vo-purple px-6 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
      >
        <Plus className="size-4 shrink-0" aria-hidden />
        {t("create")}
      </button>
    </div>
  )

  const aiVacancyModal = (
    <Modal
      isOpen={isAiPickerOpen}
      onClose={() => setIsAiPickerOpen(false)}
      title={t("aiPicker.title")}
    >
      <div className="flex flex-col gap-4">
        <p className="font-sans text-sm text-muted-foreground">{t("aiPicker.description")}</p>
        {aiVacancyError ? (
          <p role="alert" className="font-sans text-sm text-destructive">
            {t("aiPicker.loadError")}
          </p>
        ) : aiVacancies === null ? (
          <VacancyPickerField
            id="evaluations-ai-vacancy"
            vacancies={[]}
            value=""
            onChange={() => {}}
            isLoading
          />
        ) : aiVacancies.length === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="font-sans text-sm text-foreground">{t("aiPicker.emptyTitle")}</p>
            <Link href="/portal-rrhh/vacantes" className="font-sans text-sm font-medium text-vo-purple underline">
              {t("aiPicker.goToVacancies")}
            </Link>
          </div>
        ) : (
          <VacancyPickerField
            id="evaluations-ai-vacancy"
            vacancies={aiVacancies}
            value={selectedAiVacancyId}
            onChange={setSelectedAiVacancyId}
          />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={isContinuingAi} onClick={() => setIsAiPickerOpen(false)}>
            {t("aiPicker.cancel")}
          </Button>
          <Button
            disabled={!selectedAiVacancyId || isContinuingAi}
            loading={isContinuingAi}
            onClick={() => {
              setIsContinuingAi(true)
              router.push(`${PRUEBAS_HOME_HREF}/evaluaciones/nueva-ia?vacancyId=${encodeURIComponent(selectedAiVacancyId)}`)
            }}
          >
            {t("aiPicker.continue")}
          </Button>
        </div>
      </div>
    </Modal>
  )

  const editorModal = isCreateOpen ? (
    <PruebasEvaluationEditor
      mode="create"
      presentation="modal"
      onRequestClose={closeEditor}
      onPersisted={handlePersisted}
    />
  ) : editingTestId ? (
    <PruebasEvaluationEditor
      key={editingTestId}
      mode="edit"
      testId={editingTestId}
      presentation="modal"
      onRequestClose={closeEditor}
      onPersisted={handlePersisted}
    />
  ) : null

  if (isLoading && tests.length === 0 && !loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluations"
          title={t("title")}
          description={t("description")}
        />
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={5} />
        {editorModal}
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluations"
          title={t("title")}
          description={t("description")}
        />
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError || t("states.errorDescription")}
          action={
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("states.retry")}
            </button>
          }
        />
        {editorModal}
      </div>
    )
  }

  if (isStoreEmpty) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluations"
          layout="split"
          title={t("title")}
          description={t("description")}
          actions={createButton}
        />
        <EmptyState
          title={t("states.emptyTitle")}
          description={t("states.emptyDescription")}
        />
        {editorModal}
        {aiVacancyModal}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        className="shrink-0"
        id="pruebas-evaluations"
        layout="split"
        title={t("title")}
        description={t("description")}
        actions={createButton}
      />

      <div className="shrink-0">
      <ResponsiveFilters
        toggleLabel={t("filters.toggle")}
        title={t("filters.title")}
        regionLabel={t("filters.regionLabel")}
        hasActiveFilters={filtersHaveValues(filters)}
        disabled={isLoading}
        desktopClassName="w-full rounded-xl border border-border bg-card p-3 md:p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="pruebas-eval-search"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("search")}
            </label>
            <input
              id="pruebas-eval-search"
              type="search"
              className={CONTROL_CLASS}
              placeholder={t("searchPlaceholder")}
              value={filters.query}
              onChange={(event) => patchFilters({ query: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="pruebas-eval-status"
              className="font-sans text-sm font-medium text-foreground"
            >
              {t("filters.status")}
            </label>
            <select
              id="pruebas-eval-status"
              className={CONTROL_CLASS}
              value={filters.lifecycleStatus ?? ""}
              onChange={(event) =>
                patchFilters({
                  lifecycleStatus: (event.target.value ||
                    null) as AssessmentLifecycleStatus | null,
                })
              }
            >
              <option value="">{t("filters.all")}</option>
              <option value="draft">{t("filters.statusDraft")}</option>
              <option value="published">{t("filters.statusPublished")}</option>
              <option value="archived">{t("filters.statusArchived")}</option>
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
      </div>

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
          <div className="min-h-0 flex-1 overflow-auto">
          <div className="hidden lg:block overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.title")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.kind")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.status")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.createdAt")}
                  </th>
                  <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("table.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((test) => {
                  const actions = getEvaluationActions(test.lifecycleStatus)
                  const detailHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}`
                  return (
                    <tr
                      key={test.id}
                      className="border-b border-border last:border-b-0"
                      data-testid="evaluation-row"
                      data-lifecycle={test.lifecycleStatus}
                    >
                      <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                        <Link
                          href={detailHref}
                          className="underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                        >
                          {test.title}
                        </Link>
                        {test.origin === "Template" ? (
                          <span className="ml-2 inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 font-sans text-xs font-medium text-muted-foreground">
                            {tLibrary("originTemplate")}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AssessmentTypeBadge
                            kind={test.kind}
                            label={t(`kind.${test.kind}`)}
                          />
                          {test.origin ? (
                            <span className="rounded-full bg-ats-arena px-2.5 py-0.5 font-sans text-xs font-medium text-emerald-900">
                              {tTab(`origin.${test.origin}`)}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <AssessmentStatusBadge
                          lifecycleStatus={test.lifecycleStatus}
                          label={t(`status.${test.lifecycleStatus}`)}
                        />
                      </td>
                      <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                        {formatMockDate(test.createdAt, locale)}
                      </td>
                      <td className="px-4 py-3">
                        <EvaluationActionsMenu
                          title={test.title}
                          openLabel={t("table.openActions", {
                            title: test.title,
                          })}
                          actions={actions}
                          labels={actionLabels}
                          actionLinks={{
                            view: detailHref,
                            preview: `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/vista-previa`,
                            versions: `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/versiones`,
                          }}
                          onAction={(action) =>
                            void handleMenuAction(action, test)
                          }
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="grid grid-cols-1 gap-3 lg:hidden" data-testid="evaluation-cards">
            {pageItems.map((test) => {
              const actions = getEvaluationActions(test.lifecycleStatus)
              const detailHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}`
              return (
                <li key={test.id}>
                  <article
                    className="glass-card flex flex-col gap-3 rounded-2xl p-4"
                    data-testid="evaluation-card"
                    data-lifecycle={test.lifecycleStatus}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Link
                        href={detailHref}
                        className="font-display text-lg font-semibold text-foreground underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                      >
                        {test.title}
                      </Link>
                      {test.origin === "Template" ? (
                        <span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 font-sans text-xs font-medium text-muted-foreground">
                          {tLibrary("originTemplate")}
                        </span>
                      ) : null}
                      <AssessmentStatusBadge
                        lifecycleStatus={test.lifecycleStatus}
                        label={t(`status.${test.lifecycleStatus}`)}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <AssessmentTypeBadge
                        kind={test.kind}
                        label={t(`kind.${test.kind}`)}
                      />
                      {test.origin ? (
                        <span className="rounded-full bg-ats-arena px-2.5 py-0.5 font-sans text-xs font-medium text-emerald-900">
                          {tTab(`origin.${test.origin}`)}
                        </span>
                      ) : null}
                      <span className="font-sans text-xs text-muted-foreground">
                        {formatMockDate(test.createdAt, locale)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <EvaluationActionsMenu
                        title={test.title}
                        openLabel={t("table.openActions", {
                          title: test.title,
                        })}
                        actions={actions}
                        labels={actionLabels}
                        actionLinks={{
                          view: detailHref,
                          preview: `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/vista-previa`,
                          versions: `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/versiones`,
                        }}
                        onAction={(action) =>
                          void handleMenuAction(action, test)
                        }
                      />
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
          </div>

          <div className="shrink-0">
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
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={confirmKind !== null}
        {...confirmDialogCopy(confirmKind, confirmTest?.lifecycleStatus, t)}
        onConfirm={() => void handleConfirm()}
        onClose={() => {
          if (!isConfirmLoading) {
            setConfirmKind(null)
            setConfirmTest(null)
            setSaveToLibraryOnPublish(false)
          }
        }}
        isConfirmLoading={isConfirmLoading}
      >
        {confirmKind === "publish" ? (
          <label className="mt-4 flex min-h-11 items-start gap-3 font-sans text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-emerald-700"
              checked={saveToLibraryOnPublish}
              onChange={(event) =>
                setSaveToLibraryOnPublish(event.target.checked)
              }
            />
            <span>
              {tLibrary("publishAlso")}
              <span className="block text-xs text-muted-foreground">
                {tLibrary("publishAlsoHint")}
              </span>
            </span>
          </label>
        ) : null}
      </ConfirmDialog>

      {aiVacancyModal}

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
      {editorModal}
    </div>
  )
}
