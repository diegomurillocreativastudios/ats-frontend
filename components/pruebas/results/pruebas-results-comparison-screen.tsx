"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useFormatter, useTranslations } from "next-intl"
import { useRouter, useSearchParams } from "next/navigation"

import { PruebasResultsCandidatePicker, type PickedCandidate } from "@/components/pruebas/results/pruebas-results-candidate-picker"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { PruebasResultsComparisonChart } from "@/components/pruebas/results/pruebas-results-comparison-chart"
import { PruebasResultsComparisonTable } from "@/components/pruebas/results/pruebas-results-comparison-table"
import { PruebasResultsPsychometricPanel } from "@/components/pruebas/results/pruebas-results-psychometric-panel"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import {
  listAssessmentTestLinks,
  type AssessmentLinkRow,
} from "@/lib/api/recruiter-assessments-links"
import {
  listAssessmentTests,
  type AssessmentTestView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  COMPARISON_ORDER_OPTIONS,
  fetchResultsComparison,
  isResultsComparisonQueryReady,
  resolveResultsComparisonErrorMessage,
  type ComparisonMode,
  type ComparisonOrderBy,
  type ResultsComparison,
  type ResultsComparisonItem,
  type ResultsComparisonQuery,
} from "@/lib/api/recruiter-assessments-results"
import {
  DEFAULT_ORDER_BY,
  DEFAULT_TOP,
  TOP_QUICK_OPTIONS,
  parseTopValue,
  vacancyOptionsFromLinks,
  versionOptionsForVacancy,
} from "@/lib/pruebas/results-comparison"

// `border-border` is a near-white green in this theme, so controls need an
// explicit visible border to read as buttons.
const CONTROL_CLASS =
  "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-sans text-sm text-foreground shadow-sm transition-colors hover:border-vo-purple/60 focus:outline-none focus-visible:border-vo-purple focus-visible:ring-2 focus-visible:ring-vo-purple/30 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60"

const MODES: readonly ComparisonMode[] = ["manual", "all", "top"]
const FETCH_DEBOUNCE_MS = 300

const RETRY_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const PAGE_CLASS = "flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8"

export function PruebasResultsComparisonScreen() {
  const t = useTranslations("PruebasPortal.resultsComparison")
  const tKind = useTranslations("PruebasPortal.results.kind")
  const format = useFormatter()
  const router = useRouter()
  const searchParams = useSearchParams()
  // CA-6: la selección vive en la URL (?test=&vacancy=&version=) para volver desde la página del resultado.
  const initialSelection = useRef({
    test: searchParams?.get("test") || null,
    vacancy: searchParams?.get("vacancy") || null,
    version: searchParams?.get("version") || null,
  })

  // Step 1: test
  const [tests, setTests] = useState<AssessmentTestView[]>([])
  const [testsLoading, setTestsLoading] = useState(true)
  const [testsError, setTestsError] = useState<string | null>(null)
  const [testId, setTestId] = useState<string | null>(initialSelection.current.test)

  // Step 2: vacancy and version
  const [links, setLinks] = useState<AssessmentLinkRow[]>([])
  const [linksLoading, setLinksLoading] = useState(false)
  const [linksError, setLinksError] = useState<string | null>(null)
  const [vacancyId, setVacancyId] = useState<string | null>(initialSelection.current.vacancy)
  const [versionId, setVersionId] = useState<string | null>(initialSelection.current.version)

  // Step 3: candidates
  const [mode, setMode] = useState<ComparisonMode>("all")
  const [picked, setPicked] = useState<PickedCandidate[]>([])
  const [topInput, setTopInput] = useState(String(DEFAULT_TOP))
  const [orderBy, setOrderBy] = useState<ComparisonOrderBy>(DEFAULT_ORDER_BY)

  // Result
  const [comparison, setComparison] = useState<ResultsComparison | null>(null)
  const [isFetching, setIsFetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)


  const loadTests = useCallback(async () => {
    setTestsLoading(true)
    setTestsError(null)
    try {
      const all = await listAssessmentTests()
      setTests([...all].sort((a, b) => a.title.localeCompare(b.title)))
    } catch (error) {
      setTestsError(
        resolveResultsComparisonErrorMessage(error, t("errors.generic")),
      )
    } finally {
      setTestsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadTests()
  }, [loadTests])

  useEffect(() => {
    if (!testId) {
      setLinks([])
      setLinksError(null)
      return
    }
    let cancelled = false
    setLinksLoading(true)
    setLinksError(null)
    setLinks([])
    listAssessmentTestLinks(testId)
      .then((rows) => {
        if (!cancelled) setLinks(rows)
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLinksError(
            resolveResultsComparisonErrorMessage(error, t("errors.generic")),
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLinksLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [testId, t])

  const selectedTest = useMemo(
    () => tests.find((test) => test.id === testId) ?? null,
    [tests, testId],
  )
  const isPsychometric = selectedTest?.kind === "psychometric"

  const vacancyOptions = useMemo(() => vacancyOptionsFromLinks(links), [links])
  const versionOptions = useMemo(
    () => versionOptionsForVacancy(links, vacancyId),
    [links, vacancyId],
  )

  // Each selector clears the ones that depend on it.
  function handleTestChange(next: string) {
    setTestId(next || null)
    setVacancyId(null)
    setVersionId(null)
    setPicked([])
  }

  function handleVacancyChange(next: string) {
    setVacancyId(next || null)
    // Default to the most recent version linked to that vacancy.
    setVersionId(versionOptionsForVacancy(links, next || null)[0]?.id ?? null)
    setPicked([])
  }

  function handleVersionChange(next: string) {
    setVersionId(next || null)
    setPicked([])
  }

  // CA-6: una prueba, vacante o versión de la URL que ya no existe se ignora.
  useEffect(() => {
    if (testsLoading || !testId) return
    if (!tests.some((test) => test.id === testId)) {
      setTestId(null)
      setVacancyId(null)
      setVersionId(null)
    }
  }, [tests, testsLoading, testId])

  useEffect(() => {
    if (linksLoading || links.length === 0 || !vacancyId) return
    if (!vacancyOptions.some((v) => v.id === vacancyId)) {
      setVacancyId(null)
      setVersionId(null)
      return
    }
    if (!versionId || !versionOptions.some((v) => v.id === versionId)) {
      setVersionId(versionOptions[0]?.id ?? null)
    }
  }, [links, linksLoading, vacancyId, versionId, vacancyOptions, versionOptions])

  useEffect(() => {
    const params = new URLSearchParams()
    if (testId) params.set("test", testId)
    if (vacancyId) params.set("vacancy", vacancyId)
    if (versionId) params.set("version", versionId)
    const next = params.toString()
    if (next === (searchParams?.toString() ?? "")) return
    const href = next ? `${PRUEBAS_HOME_HREF}/resultados?${next}` : `${PRUEBAS_HOME_HREF}/resultados`
    router.replace(href, { scroll: false })
  }, [testId, vacancyId, versionId, router, searchParams])

  const openResult = useCallback(
    (assignmentId: string) => {
      router.push(`${PRUEBAS_HOME_HREF}/resultados/${encodeURIComponent(assignmentId)}`)
    },
    [router],
  )

  const topValue = parseTopValue(topInput)
  const topInvalid = mode === "top" && topValue == null

  const query = useMemo<ResultsComparisonQuery | null>(() => {
    // Personality tests have their own endpoint and panel (no ranking).
    if (!testId || !vacancyId || !versionId || isPsychometric) return null
    // Valores de la URL que no existen (CA-6) no disparan consultas.
    if (!vacancyOptions.some((v) => v.id === vacancyId)) return null
    if (!versionOptions.some((v) => v.id === versionId)) return null
    const candidate: Partial<ResultsComparisonQuery> = {
      vacancyId,
      testId,
      testVersionId: versionId,
      mode,
      candidateIds: picked.map((p) => p.id),
      top: topValue,
      orderBy,
    }
    return isResultsComparisonQueryReady(candidate) ? candidate : null
  }, [testId, vacancyId, versionId, isPsychometric, vacancyOptions, versionOptions, mode, picked, topValue, orderBy])

  const queryKey = query ? JSON.stringify(query) : null
  const latestRequest = useRef(0)

  useEffect(() => {
    latestRequest.current += 1
    const requestId = latestRequest.current
    if (!query) {
      setComparison(null)
      setFetchError(null)
      setIsFetching(false)
      return
    }
    setIsFetching(true)
    setFetchError(null)
    const handle = setTimeout(() => {
      fetchResultsComparison(query)
        .then((result) => {
          if (requestId === latestRequest.current) setComparison(result)
        })
        .catch((error: unknown) => {
          if (requestId !== latestRequest.current) return
          setComparison(null)
          setFetchError(
            resolveResultsComparisonErrorMessage(error, t("errors.generic")),
          )
        })
        .finally(() => {
          if (requestId === latestRequest.current) setIsFetching(false)
        })
    }, FETCH_DEBOUNCE_MS)
    return () => clearTimeout(handle)
    // `query` is captured through its serialized key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, reloadToken, t])

  function formatPercent(value: number | null): string {
    if (value == null) return "—"
    return `${format.number(value, { maximumFractionDigits: 2 })}%`
  }

  const filtersIncomplete = !testId || !vacancyId || !versionId
  let emptyHint: string | null = null
  if (!testId) emptyHint = t("states.selectTest")
  else if (!linksLoading && !linksError && links.length === 0) {
    emptyHint = t("states.noLinks")
  } else if (filtersIncomplete) emptyHint = t("states.selectVacancy")
  else if (isPsychometric) emptyHint = null
  else if (mode === "manual" && picked.length === 0) {
    emptyHint = t("states.selectCandidates")
  } else if (topInvalid) emptyHint = t("states.invalidTop")

  const modeLabelId = "results-comparison-mode-label"

  return (
    <div className={PAGE_CLASS}>
      <PortalPageHeader title={t("title")} description={t("description")} />

      <ResponsiveFilters
        title={t("filters.title")}
        toggleLabel={t("filters.toggle")}
        regionLabel={t("filters.regionLabel")}
        hasActiveFilters={testId != null}
      >
        <div className="flex flex-col gap-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="results-comparison-test"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("filters.test")}
              </label>
              <select
                id="results-comparison-test"
                data-testid="results-comparison-test"
                className={CONTROL_CLASS}
                value={testId ?? ""}
                disabled={testsLoading}
                onChange={(event) => handleTestChange(event.target.value)}
              >
                <option value="">{t("filters.testPlaceholder")}</option>
                {tests.map((test) => (
                  <option key={test.id} value={test.id}>
                    {test.title}
                  </option>
                ))}
              </select>
              {selectedTest ? (
                <AssessmentTypeBadge
                  kind={selectedTest.kind}
                  label={tKind(selectedTest.kind)}
                />
              ) : null}
              {testsError ? (
                <p role="alert" className="font-sans text-xs text-red-700">
                  {testsError}{" "}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void loadTests()}
                  >
                    {t("errors.retry")}
                  </button>
                </p>
              ) : null}
              {!testsLoading && !testsError && tests.length === 0 ? (
                <p className="font-sans text-xs text-muted-foreground">
                  {t("filters.noTests")}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="results-comparison-vacancy"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("filters.vacancy")}
              </label>
              <select
                id="results-comparison-vacancy"
                data-testid="results-comparison-vacancy"
                className={CONTROL_CLASS}
                value={vacancyId ?? ""}
                disabled={!testId || linksLoading || vacancyOptions.length === 0}
                onChange={(event) => handleVacancyChange(event.target.value)}
              >
                <option value="">{t("filters.vacancyPlaceholder")}</option>
                {vacancyOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.title}
                  </option>
                ))}
              </select>
              {linksError ? (
                <p role="alert" className="font-sans text-xs text-red-700">
                  {linksError}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="results-comparison-version"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("filters.version")}
              </label>
              <select
                id="results-comparison-version"
                data-testid="results-comparison-version"
                className={CONTROL_CLASS}
                value={versionId ?? ""}
                disabled={!vacancyId}
                onChange={(event) => handleVersionChange(event.target.value)}
              >
                <option value="">{t("filters.versionPlaceholder")}</option>
                {versionOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.active
                      ? t("filters.versionValue", { version: option.versionNumber })
                      : t("filters.versionInactive", {
                          version: option.versionNumber,
                        })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isPsychometric ? null : (
          <fieldset
            className="flex flex-col gap-4 border-t border-border pt-4"
            disabled={filtersIncomplete}
          >
            <legend id={modeLabelId} className="mb-2 font-sans text-sm font-medium text-foreground">
              {t("candidates.title")}
            </legend>
            <div
              role="radiogroup"
              aria-labelledby={modeLabelId}
              className="grid gap-2 sm:grid-cols-3"
            >
              {MODES.map((option) => (
                <label
                  key={option}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 font-sans text-sm font-medium shadow-sm transition-colors focus-within:ring-2 focus-within:ring-vo-purple/30 ${
                    mode === option
                      ? "border-vo-purple bg-vo-purple/10 text-emerald-900"
                      : "border-slate-300 bg-white text-foreground hover:border-vo-purple/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="results-comparison-mode"
                    value={option}
                    checked={mode === option}
                    onChange={() => setMode(option)}
                    data-testid={`results-comparison-mode-${option}`}
                    className="h-4 w-4 accent-[color:var(--color-green-deep)]"
                  />
                  {t(`candidates.mode.${option}`)}
                </label>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="results-comparison-order"
                  className="font-sans text-sm font-medium text-foreground"
                >
                  {t("candidates.orderBy")}
                </label>
                <select
                  id="results-comparison-order"
                  data-testid="results-comparison-order"
                  className={CONTROL_CLASS}
                  value={orderBy}
                  onChange={(event) =>
                    setOrderBy(event.target.value as ComparisonOrderBy)
                  }
                >
                  {COMPARISON_ORDER_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {t(`candidates.order.${option}`)}
                    </option>
                  ))}
                </select>
              </div>

              {mode === "top" ? (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="results-comparison-top"
                    className="font-sans text-sm font-medium text-foreground"
                  >
                    {t("candidates.topLabel")}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {TOP_QUICK_OPTIONS.map((quick) => (
                      <button
                        key={quick}
                        type="button"
                        data-testid={`results-comparison-top-${quick}`}
                        aria-pressed={topValue === quick}
                        onClick={() => setTopInput(String(quick))}
                        className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 font-sans text-sm font-medium shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/30 ${
                          topValue === quick
                            ? "border-vo-purple bg-vo-purple/10 text-emerald-900"
                            : "border-slate-300 bg-white text-foreground hover:border-vo-purple/60"
                        }`}
                      >
                        {quick}
                      </button>
                    ))}
                    <input
                      id="results-comparison-top"
                      data-testid="results-comparison-top"
                      inputMode="numeric"
                      className={CONTROL_CLASS.replace("w-full", "w-28")}
                      value={topInput}
                      aria-invalid={topInvalid ? true : undefined}
                      aria-describedby={topInvalid ? "results-comparison-top-error" : undefined}
                      onChange={(event) => setTopInput(event.target.value)}
                    />
                  </div>
                  {topInvalid ? (
                    <p
                      id="results-comparison-top-error"
                      role="alert"
                      className="font-sans text-xs text-red-700"
                    >
                      {t("candidates.topInvalid")}
                    </p>
                  ) : (
                    <p
                      className="font-sans text-xs text-muted-foreground"
                      data-testid="results-comparison-range-hint"
                    >
                      {t("candidates.rangeHint", { count: topValue ?? 0 })}
                    </p>
                  )}
                </div>
              ) : null}
            </div>

            {mode === "manual" && testId && vacancyId && versionId ? (
              <PruebasResultsCandidatePicker
                testId={testId}
                vacancyId={vacancyId}
                testVersionId={versionId}
                selected={picked}
                onChange={setPicked}
              />
            ) : null}
          </fieldset>
          )}
        </div>
      </ResponsiveFilters>

      {emptyHint ? (
        <EmptyState
          title={emptyHint}
          description={undefined}
          className="results-comparison-hint"
        />
      ) : null}

      {query && isFetching && !comparison ? (
        <div aria-busy="true" aria-live="polite">
          <LoadingSkeleton rows={5} />
          <span className="sr-only">{t("states.loading")}</span>
        </div>
      ) : null}

      {query && fetchError ? (
        <ErrorState
          title={t("errors.title")}
          description={fetchError}
          action={
            <button
              type="button"
              className={RETRY_CLASS}
              onClick={() => setReloadToken((token) => token + 1)}
            >
              {t("errors.retry")}
            </button>
          }
        />
      ) : null}

      {isPsychometric && testId && vacancyId && versionId ? (
        <PruebasResultsPsychometricPanel
          vacancyId={vacancyId}
          testId={testId}
          testVersionId={versionId}
          testTitle={selectedTest?.title ?? null}
          onOpen={openResult}
        />
      ) : null}

      {query && comparison && !fetchError ? (
        <div
          className={`flex flex-col gap-6 transition-opacity ${isFetching ? "opacity-60" : ""}`}
          aria-busy={isFetching}
          data-testid="results-comparison-content"
        >
          <p
            className="font-sans text-sm text-foreground"
            data-testid="results-comparison-summary"
          >
            {t("summary.line", {
              count: comparison.summary.count,
              average: formatPercent(comparison.summary.averagePercent),
              best: formatPercent(comparison.summary.bestPercent),
              pending: comparison.summary.pendingReview,
            })}
          </p>

          {comparison.truncated ? (
            <p
              role="status"
              data-testid="results-comparison-truncated"
              className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-800"
            >
              {t("notices.truncated", {
                shown: comparison.items.length,
                total: comparison.totalCount,
              })}
            </p>
          ) : null}
          {comparison.otherVersionCount > 0 ? (
            <p
              role="status"
              data-testid="results-comparison-other-version"
              className="rounded-md border border-border bg-muted/40 px-4 py-3 font-sans text-sm text-foreground"
            >
              {t("notices.otherVersion", { count: comparison.otherVersionCount })}
            </p>
          ) : null}

          {comparison.items.length === 0 ? (
            <EmptyState title={t("states.noItems")} />
          ) : (
            <>
              <PruebasResultsComparisonChart items={comparison.items} />
              <PruebasResultsComparisonTable
                // A different selection starts on page 1; a re-fetch after
                // grading (same query) keeps the page and the sort.
                key={queryKey ?? "none"}
                items={comparison.items}
                onOpen={(item) => openResult(item.assignmentId)}
              />
            </>
          )}
        </div>
      ) : null}

    </div>
  )
}
