"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"

import { QuestionActionsMenu } from "@/components/pruebas/questions/question-actions-menu"
import { QuestionCandidatePreview } from "@/components/pruebas/questions/question-candidate-preview"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { ListPaginationBar } from "@/components/ui/list-pagination-bar"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import Snackbar from "@/components/ui/Snackbar"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  listReusableQuestions,
  paginateQuestionsLocally,
  type AssessmentQuestionBankView,
} from "@/lib/api/recruiter-assessments-questions"
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies"
import {
  BANK_QUESTION_KINDS,
  type QuestionListFilters,
} from "@/lib/pruebas/question-editor"
import type { QuestionKind } from "@/lib/pruebas/types"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const KIND_BADGE_CLASS =
  "inline-flex w-fit shrink-0 items-center rounded-full border border-vo-purple/40 bg-vo-purple/10 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900"

const EMPTY_FILTERS: QuestionListFilters = {
  query: "",
  kind: null,
}

function filtersHaveValues(filters: QuestionListFilters): boolean {
  return Boolean(filters.query.trim() || filters.kind)
}

export function PruebasQuestionsList() {
  const t = useTranslations("PruebasPortal.questionsBank")
  const searchParams = useSearchParams()

  const [companies, setCompanies] = useState<RecruiterCompanyOption[]>([])
  const [ownerCompanyId, setOwnerCompanyId] = useState("")
  const [companiesReady, setCompaniesReady] = useState(false)
  const [questions, setQuestions] = useState<AssessmentQuestionBankView[]>([])
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filters, setFilters] = useState<QuestionListFilters>(EMPTY_FILTERS)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [previewQuestion, setPreviewQuestion] =
    useState<AssessmentQuestionBankView | null>(null)
  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success" as "success" | "error",
    message: "",
  })

  const needsCompany = companies.length > 1
  const companyReady = !needsCompany || Boolean(ownerCompanyId)

  const loadCompanies = useCallback(async () => {
    setLoadError(null)
    try {
      const rows = await listRecruiterCompanies()
      setCompanies(rows)
      setOwnerCompanyId(rows.length > 1 ? (rows[0]?.id ?? "") : "")
    } catch (error) {
      setCompanies([])
      setLoadError(getApiErrorMessage(error) || t("toasts.error"))
    } finally {
      setCompaniesReady(true)
    }
  }, [t])

  const loadQuestions = useCallback(async () => {
    if (!companiesReady || !companyReady) {
      setQuestions([])
      setIsLoadingQuestions(false)
      return
    }
    setIsLoadingQuestions(true)
    setLoadError(null)
    try {
      const rows = await listReusableQuestions({
        ...(needsCompany && ownerCompanyId
          ? { ownerCompanyId }
          : {}),
        ...(filters.query.trim() ? { search: filters.query.trim() } : {}),
        ...(filters.kind ? { type: filters.kind } : {}),
      })
      setQuestions(rows)
    } catch (error) {
      setQuestions([])
      setLoadError(getApiErrorMessage(error) || t("toasts.error"))
    } finally {
      setIsLoadingQuestions(false)
    }
  }, [
    companiesReady,
    companyReady,
    filters.kind,
    filters.query,
    needsCompany,
    ownerCompanyId,
    t,
  ])

  useEffect(() => {
    void loadCompanies()
  }, [loadCompanies])

  useEffect(() => {
    void loadQuestions()
  }, [loadQuestions])

  useEffect(() => {
    const saved = searchParams.get("saved")
    const cloned = searchParams.get("cloned")
    if (cloned === "1") {
      setSnackbar({
        open: true,
        variant: "success",
        message: t("toasts.cloned"),
      })
    } else if (saved === "1") {
      setSnackbar({
        open: true,
        variant: "success",
        message: t("toasts.saved"),
      })
    }
  }, [searchParams, t])

  const filtered = questions

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize) || 1)
  const safePage = Math.min(page, totalPages)
  const pageItems = useMemo(
    () => paginateQuestionsLocally(filtered, safePage, pageSize),
    [filtered, safePage, pageSize],
  )

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const patchFilters = (patch: Partial<QuestionListFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(1)
  }

  const handleClearFilters = () => {
    setFilters(EMPTY_FILTERS)
    setPage(1)
  }

  const isLoading = !companiesReady || isLoadingQuestions

  const questionActions = (question: AssessmentQuestionBankView) => (
    <QuestionActionsMenu
      prompt={question.prompt}
      openLabel={t("table.openActions", { prompt: question.prompt })}
      previewLabel={t("table.preview")}
      onPreview={() => setPreviewQuestion(question)}
    />
  )

  if (!companiesReady && !loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-questions"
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

  if (loadError && questions.length === 0 && !companiesReady) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-questions"
          title={t("title")}
          description={t("description")}
        />
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError || t("states.errorDescription")}
          action={
            <button
              type="button"
              onClick={() => {
                void loadCompanies()
                void loadQuestions()
              }}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("states.retry")}
            </button>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        className="shrink-0"
        id="pruebas-questions"
        title={t("title")}
        description={t("description")}
      />

      <div className="flex shrink-0 flex-col gap-3">
        <ResponsiveFilters
          toggleLabel={t("filters.toggle")}
          title={t("filters.title")}
          regionLabel={t("filters.regionLabel")}
          hasActiveFilters={filtersHaveValues(filters) || needsCompany}
          disabled={isLoading}
          desktopClassName="w-full rounded-xl border border-border bg-card p-3 md:p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,0.75fr)]">
            {needsCompany ? (
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  htmlFor="pruebas-q-company"
                  className="font-sans text-sm font-medium text-foreground"
                >
                  {t("filters.company")}
                </label>
                <select
                  id="pruebas-q-company"
                  className={CONTROL_CLASS}
                  value={ownerCompanyId}
                  onChange={(event) => {
                    setOwnerCompanyId(event.target.value)
                    setPage(1)
                  }}
                >
                  {companies.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
              <label
                htmlFor="pruebas-q-search"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("search")}
              </label>
              <input
                id="pruebas-q-search"
                type="search"
                className={CONTROL_CLASS}
                placeholder={t("searchPlaceholder")}
                value={filters.query}
                onChange={(event) =>
                  patchFilters({ query: event.target.value })
                }
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label
                htmlFor="pruebas-q-kind"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("filters.kind")}
              </label>
              <select
                id="pruebas-q-kind"
                className={CONTROL_CLASS}
                value={filters.kind ?? ""}
                onChange={(event) =>
                  patchFilters({
                    kind: (event.target.value || null) as QuestionKind | null,
                  })
                }
              >
                <option value="">{t("filters.all")}</option>
                {BANK_QUESTION_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`kind.${kind}`)}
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
      </div>

      {loadError ? (
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError || t("states.errorDescription")}
          action={
            <button
              type="button"
              onClick={() => void loadQuestions()}
              className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
            >
              {t("states.retry")}
            </button>
          }
        />
      ) : isLoadingQuestions && questions.length === 0 ? (
        <LoadingSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            filtersHaveValues(filters)
              ? t("states.filterEmptyTitle")
              : t("states.emptyTitle")
          }
          description={
            filtersHaveValues(filters)
              ? t("states.filterEmptyDescription")
              : t("states.emptyDescription")
          }
          action={
            filtersHaveValues(filters) ? (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
              >
                {t("filters.clear")}
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-auto">
            <div className="hidden overflow-x-auto rounded-xl border border-border bg-card lg:block">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("table.prompt")}
                    </th>
                    <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("table.kind")}
                    </th>
                    <th className="px-4 py-3 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("table.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((question) => (
                    <tr
                      key={question.id}
                      className="border-b border-border last:border-b-0"
                      data-testid="question-row"
                      data-kind={question.kind}
                    >
                      <td className="px-4 py-3 font-sans text-sm font-medium text-foreground">
                        <span className="line-clamp-2">{question.prompt}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={KIND_BADGE_CLASS}>
                          {t(`kind.${question.kind}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3">{questionActions(question)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul
              className="grid grid-cols-1 gap-3 lg:hidden"
              data-testid="question-cards"
            >
              {pageItems.map((question) => (
                <li key={question.id}>
                  <article
                    className="glass-card flex flex-col gap-3 rounded-2xl p-4"
                    data-testid="question-card"
                    data-kind={question.kind}
                  >
                    <p className="line-clamp-3 font-display text-lg font-semibold text-foreground">
                      {question.prompt}
                    </p>
                    <span className={KIND_BADGE_CLASS}>
                      {t(`kind.${question.kind}`)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {questionActions(question)}
                    </div>
                  </article>
                </li>
              ))}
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

      <Modal
        isOpen={previewQuestion !== null}
        onClose={() => setPreviewQuestion(null)}
        title={t("preview.title")}
        size="lg"
      >
        {previewQuestion ? (
          <QuestionCandidatePreview question={previewQuestion} />
        ) : null}
      </Modal>

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </div>
  )
}
