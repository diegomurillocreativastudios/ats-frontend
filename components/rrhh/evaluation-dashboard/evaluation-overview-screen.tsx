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
import {
  EvaluationOverviewPdfDocument,
  EVALUATION_PDF_WIDTH_PX,
} from "@/components/rrhh/evaluation-dashboard/evaluation-overview-pdf-document"
import { RrhhInterviewsShell } from "@/components/rrhh/interviews/rrhh-interviews-shell"
import { Button } from "@/components/ui/Button"
import {
  fetchEvaluationDashboard,
  fetchEvaluationDashboardVacancies,
  isEvaluationDashboardNotFoundError,
  type EvaluationDashboardDto,
  type EvaluationDashboardVacancyOptionDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { exportEvaluationOverviewPdfFromRoot } from "@/lib/pdf/export-evaluation-overview-pdf"
import {
  averageSampleSize,
  candidateSelectionKey,
  type EvaluationOverviewModel,
} from "@/lib/rrhh/candidate-evaluation-report"
import {
  clearEvaluationOverviewFilters,
  fetchEvaluationOverviewModel,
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
  const [model, setModel] = useState<EvaluationOverviewModel | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isFetching, setIsFetching] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [vacancyNotFound, setVacancyNotFound] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const [isExportingPdf, setIsExportingPdf] = useState(false)
  const [exportPdfError, setExportPdfError] = useState(false)
  const [pdfModel, setPdfModel] = useState<EvaluationOverviewModel | null>(null)
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(
    null,
  )

  const [detail, setDetail] = useState<EvaluationDashboardDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState(false)

  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const pdfRootRef = useRef<HTMLDivElement>(null)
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

  const modelRef = useRef(model)
  useEffect(() => {
    modelRef.current = model
  }, [model])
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
    if (modelRef.current) setIsFetching(true)
    else setIsLoading(true)
    setLoadError(false)

    const timer = window.setTimeout(() => {
      void fetchEvaluationOverviewModel(listFilters)
        .then((result) => {
          if (token !== fetchToken.current) return
          setModel(result)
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
            setModel(null)
          }
        })
        .finally(() => {
          if (token !== fetchToken.current) return
          setIsLoading(false)
          setIsFetching(false)
        })
    }, 250)

    return () => window.clearTimeout(timer)
  }, [listFilters, reloadToken])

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
      modelRef.current?.legacyPage?.items.find((item) => item.applicationId === id) ??
      null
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
    if (!model) return null
    const { report } = model
    return {
      totalApplications: report.kpis.totalApplications,
      uniqueCandidates: report.kpis.uniqueCandidates,
      avgCv: report.kpis.avgCv,
      avgCvSample: averageSampleSize(report, "cv"),
      avgCombined: report.kpis.avgCombined,
      avgCombinedSample: averageSampleSize(report, "combined"),
      completed: report.kpis.testsCompleted,
      passed: report.kpis.testsApproved,
      pendingReview: report.kpis.pendingReview,
      improved: report.kpis.rankUp,
    }
  }, [model])

  const selectedRow = useMemo(() => {
    if (!model) return null
    const locate = (vacancyId: string, candidateId: string) => {
      const vacancy = model.report.vacancies.find(
        (item) => item.vacancyId === vacancyId,
      )
      const row = vacancy?.ranking.find((item) => item.candidateId === candidateId)
      return vacancy && row ? { vacancyId: vacancy.vacancyId, row } : null
    }
    if (filters.applicationId) {
      const entry = Object.entries(model.applicationIdByCandidate).find(
        ([, applicationId]) => applicationId === filters.applicationId,
      )
      if (entry) {
        const [vacancyId, candidateId] = entry[0].split("\u0001")
        const found = locate(vacancyId ?? "", candidateId ?? "")
        if (found) return found
      }
    }
    if (!selectedCandidateKey) return null
    const separator = selectedCandidateKey.indexOf(":")
    if (separator < 0) return null
    return locate(
      selectedCandidateKey.slice(0, separator),
      selectedCandidateKey.slice(separator + 1),
    )
  }, [model, filters.applicationId, selectedCandidateKey])

  const hoveredApplicationId = useMemo(() => {
    if (!hoveredId || !model) return null
    const separator = hoveredId.indexOf(":")
    if (separator < 0) return null
    return (
      model.applicationIdByCandidate[
        candidateSelectionKey(
          hoveredId.slice(0, separator),
          hoveredId.slice(separator + 1),
        )
      ] ?? null
    )
  }, [hoveredId, model])

  const handleSelect = (vacancyId: string, candidateId: string) => {
    setSelectedCandidateKey(`${vacancyId}:${candidateId}`)
    const applicationId =
      model?.applicationIdByCandidate[
        candidateSelectionKey(vacancyId, candidateId)
      ]
    if (applicationId) {
      replaceFilters({ ...filters, applicationId })
    }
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

  const handleRefresh = () => {
    setReloadToken((token) => token + 1)
  }

  const waitForPdfRoot = useCallback(async () => {
    const started = Date.now()
    for (;;) {
      if (pdfRootRef.current) return pdfRootRef.current
      if (Date.now() - started > 15_000) {
        throw new Error("Timeout waiting for PDF document.")
      }
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve())
      })
    }
  }, [])

  const handleExportGrid = async () => {
    if (exportingPdfRef.current || !model || !kpis) return
    exportingPdfRef.current = true
    setIsExportingPdf(true)
    setExportPdfError(false)
    try {
      setPdfModel(model)
      const root = await waitForPdfRoot()
      await exportEvaluationOverviewPdfFromRoot(
        root,
        `evaluacion-candidatos-${new Date().toISOString().slice(0, 10)}.pdf`,
      )
    } catch {
      setExportPdfError(true)
    } finally {
      setPdfModel(null)
      exportingPdfRef.current = false
      setIsExportingPdf(false)
    }
  }

  const vacancyTestsHref =
    filters.vacancyIds.length === 1
      ? buildRecruiterVacancyPath({ id: filters.vacancyIds[0]! }, "pruebas")
      : null

  const report = model?.report ?? null
  const totalCount = report?.kpis.totalApplications ?? 0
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
          generatedAtUtc={report?.generatedAt ?? null}
          kpis={kpis}
          isLoading={isLoading}
          isRefreshing={isFetching || isLoading}
          onRefresh={handleRefresh}
          isExportingPdf={isExportingPdf}
          onExportPdf={() => void handleExportGrid()}
        />
        {exportPdfError ? (
          <p role="alert" className="font-sans text-sm text-destructive">
            {t("exportPdfError")}
          </p>
        ) : null}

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

              {isLoading && !model ? (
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
                <div className="flex flex-col gap-5">
                  <OverviewRow>
                    <EvaluationOverviewRadar
                      className="min-w-0 flex-[1_1_300px]"
                      axesRadar={
                        report?.axesRadar ?? {
                          cv: null,
                          tecnica: null,
                          psicometrica: null,
                          entrevista: null,
                        }
                      }
                      selectedScores={selectedRow?.row.scores ?? null}
                      selectedLabel={selectedRow?.row.displayName ?? null}
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewRanking
                      className="min-w-0 flex-[2_1_560px]"
                      vacancies={report?.vacancies ?? []}
                      emptyVacancies={report?.emptyVacancies}
                      selectedKey={
                        selectedCandidateKey ??
                        (selectedRow
                          ? `${selectedRow.vacancyId}:${selectedRow.row.candidateId}`
                          : null)
                      }
                      hoveredKey={hoveredId}
                      sortBy={listFilters.sortBy}
                      sortDir={listFilters.sortDir}
                      isLoading={isLoading}
                      onSelect={handleSelect}
                      onHover={setHoveredId}
                      onSortChange={handleSortChange}
                    />
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewHistogram
                      className="min-w-0 flex-[1_1_320px]"
                      distribution={
                        report?.scoreDistribution ?? {
                          source: "combined",
                          buckets: [],
                        }
                      }
                      isLoading={isLoading}
                    />
                    <EvaluationOverviewStatusStacks
                      className="min-w-0 flex-[1_1_320px]"
                      vacancies={report?.vacancies ?? []}
                      isLoading={isLoading}
                    />
                  </OverviewRow>
                  {model?.legacyPage ? (
                    <OverviewRow>
                      <EvaluationOverviewCorrelation
                        className="min-w-0 flex-[2_1_480px]"
                        guideClassName="min-w-0 flex-[1_1_280px]"
                        correlation={model.legacyPage.aggregates.correlation}
                        isLoading={isLoading}
                      />
                    </OverviewRow>
                  ) : null}
                  <OverviewRow>
                    <EvaluationOverviewAxisMatrix
                      className="min-w-0 flex-[1_1_380px]"
                      vacancies={report?.vacancies ?? []}
                      isLoading={isLoading}
                    />
                    {model?.legacyPage ? (
                      <EvaluationOverviewTraitHeatmap
                        className="min-w-0 flex-[1_1_380px]"
                        rows={model.legacyPage.items}
                        hoveredId={hoveredApplicationId}
                        isLoading={isLoading}
                        vacancies={report?.vacancies ?? []}
                      />
                    ) : null}
                  </OverviewRow>
                  <OverviewRow>
                    <EvaluationOverviewFindings
                      className="min-w-0 flex-[1_1_380px]"
                      findings={report?.findings ?? null}
                      isLoading={isLoading}
                    />
                    {model?.legacyPage ? (
                      <EvaluationOverviewSummaries
                        className="min-w-0 flex-[1_1_380px]"
                        rows={model.legacyPage.items}
                      />
                    ) : null}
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
      {pdfModel && kpis ? (
        <div
          style={{
            position: "fixed",
            left: -12000,
            top: 0,
            width: EVALUATION_PDF_WIDTH_PX,
            pointerEvents: "none",
          }}
          aria-hidden
        >
          <EvaluationOverviewPdfDocument
            ref={pdfRootRef}
            model={pdfModel}
            filters={listFilters}
            vacancies={vacancies}
            kpis={kpis}
          />
        </div>
      ) : null}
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
