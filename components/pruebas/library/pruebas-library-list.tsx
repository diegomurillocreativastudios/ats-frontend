"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"

import { EditTemplateModal } from "@/components/pruebas/library/edit-template-modal"
import {
  LIBRARY_CONTROL_CLASS,
  LIBRARY_LABEL_CLASS,
  LIBRARY_OUTLINE_ACTION_CLASS,
} from "@/components/pruebas/library/library-styles"
import { UseTemplateModal } from "@/components/pruebas/library/use-template-modal"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { IpipBadges } from "@/components/pruebas/shared/ipip-badges"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import Snackbar from "@/components/ui/Snackbar"
import { useCurrentUser } from "@/hooks/useCurrentUser"
import {
  TEMPLATE_LANGUAGES,
  TEMPLATE_SENIORITIES,
  canManageTemplate,
  deleteAssessmentTemplate,
  isCatalogTemplate,
  listAssessmentTemplates,
  resolveTemplateErrorMessage,
  type TemplateLanguage,
  type TemplateListFilters,
  type TemplateOwnerScope,
  type TemplateSeniority,
} from "@/lib/api/recruiter-assessments-templates"
import type { AssessmentTestView } from "@/lib/api/recruiter-assessments-tests"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { isIpipCatalogTemplate } from "@/lib/pruebas/ipip"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import type { AssessmentKind } from "@/lib/pruebas/types"
import { isAdminRole } from "@/lib/roles"

const SEARCH_DEBOUNCE_MS = 350

interface LibraryFilters {
  area: string
  roleTitle: string
  seniority: TemplateSeniority | ""
  type: AssessmentKind | ""
  language: TemplateLanguage | ""
  search: string
  ownerScope: TemplateOwnerScope
}

const EMPTY_FILTERS: LibraryFilters = {
  area: "",
  roleTitle: "",
  seniority: "",
  type: "",
  language: "",
  search: "",
  ownerScope: "all",
}

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

export function PruebasLibraryList() {
  const t = useTranslations("PruebasPortal.library")
  const locale = useLocale()
  const router = useRouter()
  const { user } = useCurrentUser()
  const isAdmin = isAdminRole(user?.role)

  const [filters, setFilters] = useState<LibraryFilters>(EMPTY_FILTERS)
  const [debounced, setDebounced] = useState<LibraryFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [templates, setTemplates] = useState<AssessmentTestView[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [usingTemplate, setUsingTemplate] = useState<AssessmentTestView | null>(
    null,
  )
  const [editingTemplate, setEditingTemplate] =
    useState<AssessmentTestView | null>(null)
  const [deletingTemplate, setDeletingTemplate] =
    useState<AssessmentTestView | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  // Text filters hit the API on every change: debounce them.
  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(filters), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(handle)
  }, [filters])

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError(null)
    const query: TemplateListFilters = { ...debounced, page, pageSize }
    listAssessmentTemplates(query)
      .then((result) => {
        if (cancelled) return
        setTemplates(result.items)
        setTotalCount(result.totalCount)
      })
      .catch((error) => {
        if (cancelled) return
        setTemplates([])
        setTotalCount(0)
        setLoadError(resolveTemplateErrorMessage(error, t))
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [debounced, page, pageSize, reloadKey, t])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  const patchFilters = (patch: Partial<LibraryFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const handleClear = () => {
    setFilters(EMPTY_FILTERS)
    setDebounced(EMPTY_FILTERS)
    setPage(1)
  }

  const showToast = (variant: "success" | "error", message: string) =>
    setSnackbar({ open: true, variant, message })

  const handleDelete = async () => {
    if (!deletingTemplate) return
    setIsDeleting(true)
    try {
      await deleteAssessmentTemplate(deletingTemplate.id)
      setDeletingTemplate(null)
      showToast("success", t("toasts.deleted"))
      if (templates.length === 1 && page > 1) setPage(page - 1)
      else reload()
    } catch (error) {
      showToast("error", resolveTemplateErrorMessage(error, t))
    } finally {
      setIsDeleting(false)
    }
  }

  const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS)
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize) || 1)

  const header = (
    <PortalPageHeader
      className="shrink-0"
      id="pruebas-library"
      title={t("title")}
      description={t("description")}
    />
  )

  const clearButton = (
    <button
      type="button"
      onClick={handleClear}
      className={LIBRARY_OUTLINE_ACTION_CLASS}
    >
      {t("filters.clear")}
    </button>
  )

  function renderActions(template: AssessmentTestView) {
    const detailHref = `${PRUEBAS_HOME_HREF}/biblioteca/${template.id}`
    const canManage = canManageTemplate(template, isAdmin)
    const buttonClass =
      "inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
    return (
      <div
        role="group"
        aria-label={t("actions.openActions", { title: template.title })}
        className="flex flex-wrap items-center gap-2"
      >
        <Link href={detailHref} className={buttonClass}>
          {t("actions.view")}
        </Link>
        <button
          type="button"
          className={buttonClass}
          onClick={() => setUsingTemplate(template)}
        >
          {t("actions.use")}
        </button>
        {canManage ? (
          <>
            <button
              type="button"
              className={buttonClass}
              onClick={() => setEditingTemplate(template)}
            >
              {t("actions.edit")}
            </button>
            <button
              type="button"
              className={`${buttonClass} text-red-700`}
              onClick={() => setDeletingTemplate(template)}
            >
              {t("actions.delete")}
            </button>
          </>
        ) : null}
      </div>
    )
  }

  function renderMeta(template: AssessmentTestView) {
    return {
      kind: (
        <AssessmentTypeBadge
          kind={template.kind}
          label={t(`kind.${template.kind}`)}
        />
      ),
      catalog: isIpipCatalogTemplate(template) ? (
        <IpipBadges variant="template" />
      ) : isCatalogTemplate(template) ? (
        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900">
          {t("table.catalogBadge")}
        </span>
      ) : null,
      updated: formatMockDate(template.updatedAt ?? template.createdAt, locale),
      level: template.seniority
        ? t(`seniority.${template.seniority}` as "seniority.Mid")
        : "—",
      lang: template.language?.toLowerCase() ?? "—",
    }
  }

  const showInitialSkeleton = isLoading && templates.length === 0 && !loadError

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden px-4 py-6 md:px-6 lg:px-8">
      {header}

      <div className="shrink-0">
        <ResponsiveFilters
          toggleLabel={t("filters.toggle")}
          title={t("filters.title")}
          regionLabel={t("filters.regionLabel")}
          hasActiveFilters={hasFilters}
          desktopClassName="w-full rounded-xl border border-border bg-card p-3 md:p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterInput
              id="library-search"
              label={t("filters.search")}
              type="search"
              placeholder={t("filters.searchPlaceholder")}
              value={filters.search}
              onChange={(search) => patchFilters({ search })}
            />
            <FilterInput
              id="library-area"
              label={t("filters.area")}
              value={filters.area}
              onChange={(area) => patchFilters({ area })}
            />
            <FilterInput
              id="library-role"
              label={t("filters.roleTitle")}
              value={filters.roleTitle}
              onChange={(roleTitle) => patchFilters({ roleTitle })}
            />
            <FilterSelect
              id="library-scope"
              label={t("filters.scope")}
              value={filters.ownerScope}
              onChange={(value) =>
                patchFilters({ ownerScope: value as TemplateOwnerScope })
              }
              options={(["all", "company", "catalog"] as const).map((scope) => ({
                value: scope,
                label: t(`scope.${scope}`),
              }))}
            />
            <FilterSelect
              id="library-seniority"
              label={t("filters.seniority")}
              value={filters.seniority}
              onChange={(value) =>
                patchFilters({ seniority: value as TemplateSeniority | "" })
              }
              emptyLabel={t("filters.all")}
              options={TEMPLATE_SENIORITIES.map((level) => ({
                value: level,
                label: t(`seniority.${level}`),
              }))}
            />
            <FilterSelect
              id="library-type"
              label={t("filters.type")}
              value={filters.type}
              onChange={(value) =>
                patchFilters({ type: value as AssessmentKind | "" })
              }
              emptyLabel={t("filters.all")}
              options={(["technical", "psychometric"] as const).map((kind) => ({
                value: kind,
                label: t(`kind.${kind}`),
              }))}
            />
            <FilterSelect
              id="library-language"
              label={t("filters.language")}
              value={filters.language}
              onChange={(value) =>
                patchFilters({ language: value as TemplateLanguage | "" })
              }
              emptyLabel={t("filters.all")}
              options={TEMPLATE_LANGUAGES.map((code) => ({
                value: code,
                label: t(`language.${code}`),
              }))}
            />
          </div>
          {hasFilters ? <div className="mt-3">{clearButton}</div> : null}
        </ResponsiveFilters>
      </div>

      {showInitialSkeleton ? (
        <>
          <p className="sr-only" role="status">
            {t("states.loading")}
          </p>
          <LoadingSkeleton rows={5} />
        </>
      ) : loadError ? (
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError || t("states.errorDescription")}
          action={
            <button
              type="button"
              onClick={reload}
              className={LIBRARY_OUTLINE_ACTION_CLASS}
            >
              {t("states.retry")}
            </button>
          }
        />
      ) : templates.length === 0 ? (
        hasFilters ? (
          <EmptyState
            title={t("states.filterEmptyTitle")}
            description={t("states.filterEmptyDescription")}
            action={clearButton}
          />
        ) : (
          <EmptyState
            title={t("states.emptyTitle")}
            description={t("states.emptyDescription")}
          />
        )
      ) : (
        <>
          <div
            className="min-h-0 flex-1 overflow-auto"
            aria-busy={isLoading}
          >
            <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
              <table className="w-full min-w-[900px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    {(
                      [
                        "title",
                        "area",
                        "roleTitle",
                        "seniority",
                        "language",
                        "type",
                        "updatedAt",
                        "actions",
                      ] as const
                    ).map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                      >
                        {t(`table.${column}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {templates.map((template) => {
                    const meta = renderMeta(template)
                    return (
                      <tr
                        key={template.id}
                        className="border-b border-border last:border-b-0"
                        data-testid="template-row"
                      >
                        <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`${PRUEBAS_HOME_HREF}/biblioteca/${template.id}`}
                              className="underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                            >
                              {template.title}
                            </Link>
                            {meta.catalog}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                          {template.area ?? "—"}
                        </td>
                        <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                          {template.roleTitle ?? "—"}
                        </td>
                        <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                          {meta.level}
                        </td>
                        <td className="px-4 py-3 font-sans text-sm uppercase text-muted-foreground">
                          {meta.lang}
                        </td>
                        <td className="px-4 py-3">{meta.kind}</td>
                        <td className="px-4 py-3 font-sans text-sm text-muted-foreground">
                          {meta.updated}
                        </td>
                        <td className="px-4 py-3">{renderActions(template)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <ul
              className="grid grid-cols-1 gap-3 lg:hidden"
              data-testid="template-cards"
            >
              {templates.map((template) => {
                const meta = renderMeta(template)
                return (
                  <li key={template.id}>
                    <article className="glass-card flex flex-col gap-3 rounded-2xl p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <Link
                          href={`${PRUEBAS_HOME_HREF}/biblioteca/${template.id}`}
                          className="font-display text-lg font-semibold text-foreground underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                        >
                          {template.title}
                        </Link>
                        {meta.catalog}
                      </div>
                      <p className="font-sans text-sm text-muted-foreground">
                        {[template.area, template.roleTitle, meta.level]
                          .filter((value) => value && value !== "—")
                          .join(" · ")}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {meta.kind}
                        <span className="font-sans text-xs uppercase text-muted-foreground">
                          {meta.lang}
                        </span>
                        <span className="font-sans text-xs text-muted-foreground">
                          {meta.updated}
                        </span>
                      </div>
                      {renderActions(template)}
                    </article>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="shrink-0">
            <ListPaginationBar
              page={Math.min(page, totalPages)}
              pageSize={pageSize}
              totalCount={totalCount}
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
                  page: Math.min(page, totalPages),
                  totalPages,
                }),
                prev: t("pagination.prev"),
                next: t("pagination.next"),
                count: t("pagination.count", { count: totalCount }),
              }}
            />
          </div>
        </>
      )}

      <UseTemplateModal
        template={usingTemplate}
        onClose={() => setUsingTemplate(null)}
        onUsed={(testId, result) => {
          setUsingTemplate(null)
          router.push(
            result?.linked
              ? `${PRUEBAS_HOME_HREF}/evaluaciones/${testId}`
              : `${PRUEBAS_HOME_HREF}/evaluaciones/${testId}/editar${
                  result?.linkVacancyId
                    ? `?vincular=${encodeURIComponent(result.linkVacancyId)}`
                    : ""
                }`,
          )
        }}
      />

      <EditTemplateModal
        template={editingTemplate}
        onClose={() => setEditingTemplate(null)}
        onUpdated={() => {
          setEditingTemplate(null)
          showToast("success", t("toasts.updated"))
          reload()
        }}
      />

      <ConfirmDialog
        isOpen={deletingTemplate !== null}
        title={t("confirmDelete.title")}
        description={t("confirmDelete.description")}
        confirmLabel={t("confirmDelete.confirm")}
        cancelLabel={t("confirmDelete.cancel")}
        onConfirm={() => void handleDelete()}
        onClose={() => {
          if (!isDeleting) setDeletingTemplate(null)
        }}
        isConfirmLoading={isDeleting}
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

interface FilterInputProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: "text" | "search"
  placeholder?: string
}

function FilterInput({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: FilterInputProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LIBRARY_LABEL_CLASS}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        className={LIBRARY_CONTROL_CLASS}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

interface FilterSelectProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  emptyLabel?: string
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  emptyLabel,
}: FilterSelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LIBRARY_LABEL_CLASS}>
        {label}
      </label>
      <select
        id={id}
        className={LIBRARY_CONTROL_CLASS}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {emptyLabel ? <option value="">{emptyLabel}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}
