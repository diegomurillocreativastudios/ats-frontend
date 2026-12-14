"use client"

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { ArrowLeft, Loader2 } from "lucide-react"

import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import {
  EvaluationOverviewAxisMatrix,
  EvaluationOverviewHistogram,
  EvaluationOverviewStatusStacks,
  EvaluationOverviewTraitHeatmap,
} from "@/components/rrhh/evaluation-dashboard/evaluation-overview-charts"
import { EvaluationOverviewCorrelation } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-correlation"
import { EvaluationOverviewDetail } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-detail"
import { EvaluationOverviewFiltersBar } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-filters"
import { EvaluationOverviewFindings } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-findings"
import {
  EvaluationOverviewHeader,
  type EvaluationOverviewKpis,
} from "@/components/rrhh/evaluation-dashboard/evaluation-overview-header"
import { EvaluationOverviewRadar } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-radar"
import { EvaluationOverviewRanking } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-ranking"
import { EvaluationOverviewSummaries } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-summaries"
import { RrhhInterviewsShell } from "@/components/rrhh/interviews/rrhh-interviews-shell"
import { Button } from "@/components/ui/Button"
import {
  fetchEvaluationDashboard,
  fetchEvaluationDashboardPage,
  fetchEvaluationDashboardVacancies,
  isEvaluationDashboardNotFoundError,
  type EvaluationDashboardDto,
  type EvaluationDashboardPageDto,
  type EvaluationDashboardVacancyOptionDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { downloadElementAsPdf } from "@/lib/pdf/download-element-as-pdf"
import {
  buildEvaluationDashboardApiQuery,
  clearEvaluationOverviewFilters,
  hasActiveEvaluationOverviewFilters,
  parseEvaluationOverviewSearchParams,
  serializeEvaluationOverviewFilters,
  type EvaluationOverviewFilters,
  type EvaluationOverviewSortDir,
  type EvaluationOverviewSortKey,
} from "@/lib/rrhh/evaluation-overview"
import { buildRecruiterVacancyPath } from "@/lib/vacancies/vacancy-public-path"
import { RETURN_TO_PARAM, withReturnTo } from "@/lib/navigation/return-to"
import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"

function OverviewRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-stretch gap-5">{children}</div>
}

function EvaluationOverviewContent() {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const [vacancies, setVacancies] = useState<
    EvaluationDashboardVacancyOptionDto[]
  >([])
  const [vacanciesLoading, setVacanciesLoading] = useState(true)
  const [page, setPage] = useState<EvaluationDashboardPageDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [vacancyNotFound, setVacancyNotFound] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [isExportingPdf, setIsExportingPdf] = useState(false)

  const [detail, setDetail] = useState<EvaluationDashboardDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState(false)

  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const exportingPdfRef = useRef(false)
  const fetchToken = useRef(0)

  const filters = useMemo(
    () =>
      parseEvaluationOverviewSearchParams(
        searchParams ?? new URLSearchParams(),
      ),
    [searchParams],
  )
  const listFilters = useMemo(() => {
    const params = searchParams ?? new URLSearchParams()
    const explicitSort = params.has("sortBy") || params.has("sortDir")
    if (filters.vacancyIds.length === 1 || explicitSort) return filters
    return {
      ...filters,
      sortBy: "overall" as const,
      sortDir: "desc" as const,
    }
  }, [filters, searchParams])

  const apiQuery = useMemo(
    () => buildEvaluationDashboardApiQuery(listFilters),
    [listFilters],
  )

  const pageRef = useRef(page)
  useEffect(() => {
    pageRef.current = page
  }, [page])
  const filtersRef = useRef(filters)
  useEffect(() => {
    filtersRef.current = filters
  }, [filters])

  // Pantalla de origen (kanban, pestaña Pruebas…): se conserva al filtrar para poder volver.
  const returnTo = parseSafeRrhhReturnTo(searchParams?.get(RETURN_TO_PARAM) ?? null)

  const replaceFilters = useCallback(
    (next: EvaluationOverviewFilters) => {
      const query = serializeEvaluationOverviewFilters(next)
      router.replace(
        withReturnTo(query ? `${pathname}?${query}` : pathname, returnTo),
        { scroll: false },
      )
    },
    [pathname, router, returnTo],
  )
  const replaceFiltersRef = useRef(replaceFilters)
  useEffect(() => {
    replaceFiltersRef.current = replaceFilters
  }, [replaceFilters])

  // Vacancy filter options (readable, non-deleted vacancies with active counts).
  useEffect(() => {
    let active = true
    setVacanciesLoading(true)
    fetchEvaluationDashboardVacancies()
      .then((result) => {
        if (active) setVacancies(result)
      })
      .catch(() => {
        if (active) setVacancies([])
      })
      .finally(() => {
        if (active) setVacanciesLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  // The list + aggregates. Re-requested on any filter / sort / paging change (never recomputed on the front).
  useEffect(() => {
    const token = ++fetchToken.current
    if (pageRef.current) setIsFetching(true)
    else setIsLoading(true)
    setLoadError(false)

    const timer = window.setTimeout(() => {
      void fetchEvaluationDashboardPage(apiQuery)
        .then((result) => {
          if (token !== fetchToken.current) return
          setPage(result)
        })
        .catch((error) => {
          if (token !== fetchToken.current) return
          const current = filtersRef.current
          if (
            isEvaluationDashboardNotFoundError(error) &&
            current.vacancyIds.length > 0
          ) {
            // A deleted / out-of-scope vacancy id 404s the whole request: drop it and reload all readable.
            setVacancyNotFound(true)
            replaceFiltersRef.current({
              ...current,
              vacancyIds: [],
              page: 1,
            })
          } else {
            setLoadError(true)
            setPage(null)
          }
        })
        .finally(() => {
          if (token !== fetchToken.current) return
          setIsLoading(false)
          setIsFetching(false)
        })
    }, 250)

    return () => window.clearTimeout(timer)
  }, [apiQuery, reloadToken])

  // Drawer detail comes from the per-application endpoint. Seeded from the current page for an instant paint.
  useEffect(() => {
    const id = filters.applicationId
    if (!id) {
      setDetail(null)
      setDetailError(false)
      setDetailLoading(false)
      return
    }
    const seed =
      pageRef.current?.items.find((item) => item.applicationId === id) ?? null
    if (seed) {
      setDetail(seed)
      setDetailError(false)
    }
    let active = true
    setDetailLoading(true)
    fetchEvaluationDashboard(id)
      .then((result) => {
        if (!active) return
        setDetail(result)
        setDetailError(false)
      })
      .catch(() => {
        if (!active || seed) return
        setDetail(null)
        setDetailError(true)
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })
    return () => {
      active = false
    }
  }, [filters.applicationId])

  // Dismiss the "vacancy removed" notice once the user selects vacancies again.
  useEffect(() => {
    if (filters.vacancyIds.length > 0) setVacancyNotFound(false)
  }, [filters.vacancyIds])

  // Drop stale vacancy ids before they can 404 the request.
  useEffect(() => {
    if (vacanciesLoading || vacancies.length === 0) return
    if (filters.vacancyIds.length === 0) return
    const valid = new Set(vacancies.map((vacancy) => vacancy.vacancyId))
    const pruned = filters.vacancyIds.filter((id) => valid.has(id))
    if (pruned.length !== filters.vacancyIds.length) {
      replaceFilters({ ...filters, vacancyIds: pruned, page: 1 })
    }
  }, [vacancies, vacanciesLoading, filters, replaceFilters])

  const kpis = useMemo<EvaluationOverviewKpis | null>(() => {
    if (!page) return null
    const { aggregates } = page
    return {
      totalCandidates: page.totalCount,
      averageOverall: aggregates.overallAveragePercent,
      completed: aggregates.tests.completed,
      passed: aggregates.tests.passed,
      pendingReview: aggregates.tests.pendingReview,
      improved: aggregates.rankingChange.improved,
    }
  }, [page])

  const singleVacancy =
    filters.vacancyIds.length === 1 ||
    (page != null && page.aggregates.byVacancy.length === 1)

  const handleSelect = (applicationId: string) => {
    replaceFilters({ ...filters, applicationId })
  }

  const handleCloseDetail = () => {
    replaceFilters({ ...filters, applicationId: null })
  }

  const handleSortChange = (sortBy: EvaluationOverviewSortKey) => {
    const sortDir: EvaluationOverviewSortDir =
      listFilters.sortBy === sortBy && listFilters.sortDir === "asc"
        ? "desc"
        : "asc"
    replaceFilters({ ...filters, sortBy, sortDir, page: 1 })
  }

  const handlePageChange = (nextPage: number) => {
    replaceFilters({ ...filters, page: nextPage })
  }

  const handlePageSizeChange = (nextPageSize: number) => {
    replaceFilters({ ...filters, pageSize: nextPageSize, page: 1 })
  }

  const handleRefresh = () => {
    setReloadToken((token) => token + 1)
  }

  const handleExportGrid = async () => {
    if (!gridRef.current || exportingPdfRef.current) return
    exportingPdfRef.current = true
    setIsExportingPdf(true)
    try {
      await downloadElementAsPdf({
        element: gridRef.current,
        fileName: `evaluacion-candidatos-${new Date().toISOString().slice(0, 10)}.pdf`,
        orientation: "landscape",
        marginMm: 6,
      })
    } finally {
      exportingPdfRef.current = false
      setIsExportingPdf(false)
    }
  }

  const vacancyTestsHref =
    filters.vacancyIds.length === 1
      ? buildRecruiterVacancyPath({ id: filters.vacancyIds[0]! }, "pruebas")
      : null

  const items = page?.items ?? []
  const aggregates = page?.aggregates ?? null
  const totalCount = page?.totalCount ?? 0
  const showFilteredEmpty = hasActiveEvaluationOverviewFilters(filters)

  return (
    <RrhhInterviewsShell
      breadcrumbLabel={t("breadcrumb")}
      breadcrumbTrail={[{ label: t("breadcrumb") }]}
      lockMainScroll={false}
    >
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-6 px-4 py-6 md:px-8">
        {returnTo ? (
          <Link
            href={returnTo}
            className="inline-flex w-fit items-center gap-2 font-sans text-sm font-medium text-vo-purple hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {t("back")}
          </Link>
        ) : null}
        <EvaluationOverviewHeader
          generatedAtUtc={page?.generatedAtUtc ?? null}
          kpis={kpis}
          isLoading={isLoading}
          isRefreshing={isFetching || isLoading}
          onRefresh={handleRefresh}
          isExportingPdf={isExportingPdf}
          onExportPdf={() => void handleExportGrid()}
        />

        {loadError ? (
          <ErrorState
            title={t("loadErrorTitle")}
            description={t("loadErrorDescription")}
            action={
              <Button variant="outline" onClick={handleRefresh}>
                {t("retry")}
              </Button>
            }
          />
        ) : (
          <div
            className={`flex flex-wrap items-start gap-6 ${
              isFetching ? "opacity-70 transition-opacity" : ""
            }`}
            aria-busy={isFetching || undefined}
          >
            <main className="flex min-w-0 flex-[999_1_0%] flex-col gap-5">
              <EvaluationOverviewFiltersBar
                filters={filters}
                vacancies={vacancies}
                vacanciesLoading={vacanciesLoading}
                matchCount={totalCount}
                onChange={replaceFilters}
                onClear={() =>
                  replaceFilters(clearEvaluationOverviewFilters(filters))
                }
              />

              {vacancyNotFound ? (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-900"
                >
                  {t("vacancyNotFound")}
                </div>
              ) : null}

              {vacancyTestsHref ? (
                <div>
                  <Link
                    href={vacancyTestsHref}
                    className="font-sans text-sm font-medium text-vo-purple hover:underline"
                  >
                    {t("openVacancyTests")}
                  </Link>
                </div>
              ) : null}

              {isLoading && !page ? (
                <LoadingSkeleton variant="card" rows={6} />
              ) : !isLoading && totalCount === 0 ? (
                showFilteredEmpty ? (
                  <EmptyState
                    title={t("emptyFilteredTitle")}
                    description={t("emptyFilteredDescription")}
                    action={
                      <Button
                        variant="outline"
                        onClick={() =>
                          replaceFilters(clearEvaluationOverviewFilters(filters))
                        }
                      >
                        {t("filters.clear")}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    title={t("emptyTitle")}
                    description={t("emptyDescription")}
                  />
                )
              ) : (
                <div ref={gridRef} className="flex flex-col gap-5">
                  <OverviewRow>
                    <EvaluationOverviewRadar
                      className="min-w-0 flex-[1_1_300px]"
                      axisAverages={aggregates?.axisAverages ?? []}
                      selected={detail}
                      singleVacancy={singleVacancy}
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewRanking
                      className="min-w-0 flex-[2_1_560px]"
                      rows={items}
                      page={filters.page}
                      pageSize={filters.pageSize}
                      totalCount={totalCount}
                      selectedId={filters.applicationId}
                      hoveredId={hoveredId}
                      sortBy={listFilters.sortBy}
                      sortDir={listFilters.sortDir}
                      isLoading={isLoading}
                      singleVacancy={filters.vacancyIds.length === 1}
                      onSelect={handleSelect}
                      onHover={setHoveredId}
                      onSortChange={handleSortChange}
                      onPageChange={handlePageChange}
                      onPageSizeChange={handlePageSizeChange}
                    />
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewHistogram
                      className="min-w-0 flex-[1_1_320px]"
                      distribution={aggregates?.distribution ?? []}
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewStatusStacks
                      className="min-w-0 flex-[1_1_320px]"
                      byVacancy={aggregates?.byVacancy ?? []}
                      isLoading={isLoading}
                    />
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewCorrelation
                      className="min-w-0 flex-[2_1_480px]"
                      guideClassName="min-w-0 flex-[1_1_280px]"
                      correlation={aggregates?.correlation ?? null}
                      isLoading={isLoading}
                    />
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewAxisMatrix
                      className="min-w-0 flex-[1_1_380px]"
                      byVacancy={aggregates?.byVacancy ?? []}
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewTraitHeatmap
                      className="min-w-0 flex-[1_1_380px]"
                      rows={items}
                      hoveredId={hoveredId}
                      isLoading={isLoading}
                    />
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewFindings
                      className="min-w-0 flex-[1_1_380px]"
                      highlightCounts={aggregates?.highlightCounts ?? {}}
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewSummaries
                      className="min-w-0 flex-[1_1_380px]"
                      rows={items}
                    />
                  </OverviewRow>
                </div>
              )}
            </main>
            <aside
              className="sticky top-4 max-h-[calc(100vh-7rem)] min-w-0 max-w-[460px] flex-[1_1_360px] self-start overflow-y-auto"
              aria-label={t("detail.heading")}
            >
              <EvaluationOverviewDetail
                dashboard={detail}
                isLoading={detailLoading}
                hasError={detailError}
                onClose={handleCloseDetail}
              />
            </aside>
          </div>
        )}
      </div>
    </RrhhInterviewsShell>
  )
}

export function EvaluationOverviewScreen() {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[40vh] items-center justify-center"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-8 animate-spin text-vo-purple" aria-hidden />
        </div>
      }
    >
      <EvaluationOverviewContent />
    </Suspense>
  )
}
