import { describe, expect, it } from "vitest"
import type { EvaluationDashboardCorrelationDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  buildEvaluationDashboardApiQuery,
  buildEvaluationOverviewPath,
  clearEvaluationOverviewFilters,
  createDefaultEvaluationOverviewFilters,
  findStrongestCorrelationPair,
  hasActiveEvaluationOverviewFilters,
  hasCorrelationData,
  orderHighlightFindings,
  OVERVIEW_VACANCY_PREVIEW_LIMIT,
  parseEvaluationOverviewSearchParams,
  rankOverviewVacancies,
  resolveCorrelationBand,
  serializeEvaluationOverviewFilters,
  splitEvaluationDistribution,
} from "@/lib/rrhh/evaluation-overview"

describe("evaluation-overview URL state", () => {
  it("parses defaults and omits them on serialize", () => {
    const parsed = parseEvaluationOverviewSearchParams(new URLSearchParams())
    expect(parsed).toEqual(createDefaultEvaluationOverviewFilters())
    expect(serializeEvaluationOverviewFilters(parsed)).toBe("")
  })

  it("round-trips filters, clamps/swaps scores and keeps single-value facets", () => {
    const raw = new URLSearchParams(
      "vacancyId=vac-1&vacancyId=vac-2&search=ana&minScore=120&maxScore=-10&testStatus=pending&testStatus=bogus&axisWithData=cv&axisWithData=nope&axisMissing=interview&provisional=1&rankingChange=improved&sortBy=name&sortDir=desc&page=3&pageSize=50&applicationId=app-9",
    )
    const parsed = parseEvaluationOverviewSearchParams(raw)
    expect(parsed.minScore).toBe(0)
    expect(parsed.maxScore).toBe(100)
    expect(parsed.testStatus).toBe("pending")
    expect(parsed.axesWithData).toEqual(["cv"])
    expect(parsed.axesMissing).toEqual(["interview"])
    expect(parsed.provisionalOnly).toBe(true)
    expect(parsed.rankingChange).toBe("improved")
    expect(parsed.sortBy).toBe("name")
    expect(parsed.sortDir).toBe("desc")
    expect(parsed.page).toBe(3)
    expect(parsed.pageSize).toBe(50)
    expect(parsed.vacancyIds).toEqual(["vac-1", "vac-2"])
    expect(parsed.applicationId).toBe("app-9")

    const again = parseEvaluationOverviewSearchParams(
      new URLSearchParams(
        serializeEvaluationOverviewFilters({
          ...parsed,
          minScore: 40,
          maxScore: 90,
        }),
      ),
    )
    expect(again.minScore).toBe(40)
    expect(again.maxScore).toBe(90)
    expect(again.vacancyIds).toEqual(["vac-1", "vac-2"])
    expect(again.testStatus).toBe("pending")
    expect(again.rankingChange).toBe("improved")
  })

  it("ignores unknown enum tokens", () => {
    const parsed = parseEvaluationOverviewSearchParams(
      new URLSearchParams("testStatus=xxx&rankingChange=up&sortBy=bogus"),
    )
    expect(parsed.testStatus).toBeNull()
    expect(parsed.rankingChange).toBeNull()
    expect(parsed.sortBy).toBe("finalPosition")
  })

  it("builds the overview path and clear keeps the drawer selection", () => {
    expect(buildEvaluationOverviewPath()).toBe("/portal-rrhh/pruebas")
    expect(
      buildEvaluationOverviewPath({
        vacancyId: "vac-1",
        applicationId: "app-9",
      }),
    ).toBe("/portal-rrhh/pruebas?vacancyId=vac-1&applicationId=app-9")

    const cleared = clearEvaluationOverviewFilters({
      ...createDefaultEvaluationOverviewFilters(),
      search: "x",
      provisionalOnly: true,
      page: 4,
      applicationId: "app-1",
    })
    expect(cleared.search).toBe("")
    expect(cleared.provisionalOnly).toBe(false)
    expect(cleared.page).toBe(1)
    expect(cleared.applicationId).toBe("app-1")
  })

  it("flags active filters but ignores sort / paging / drawer selection", () => {
    const base = createDefaultEvaluationOverviewFilters()
    expect(hasActiveEvaluationOverviewFilters(base)).toBe(false)
    expect(
      hasActiveEvaluationOverviewFilters({
        ...base,
        sortBy: "name",
        page: 5,
        applicationId: "app-1",
      }),
    ).toBe(false)
    expect(
      hasActiveEvaluationOverviewFilters({ ...base, testStatus: "passed" }),
    ).toBe(true)
  })
})

describe("buildEvaluationDashboardApiQuery", () => {
  it("maps filters to server params and omits the drawer selection", () => {
    const params = new URLSearchParams(
      buildEvaluationDashboardApiQuery({
        ...createDefaultEvaluationOverviewFilters(),
        vacancyIds: ["vac-1", "vac-2"],
        search: "ana",
        minScore: 20,
        testStatus: "passed",
        axesWithData: ["cv", "technical"],
        axesMissing: ["interview"],
        provisionalOnly: true,
        rankingChange: "improved",
        sortBy: "overall",
        sortDir: "desc",
        page: 2,
        pageSize: 50,
        applicationId: "app-should-not-leak",
      }),
    )
    expect(params.getAll("vacancyIds")).toEqual(["vac-1", "vac-2"])
    expect(params.get("search")).toBe("ana")
    expect(params.get("minScore")).toBe("20")
    expect(params.has("maxScore")).toBe(false)
    expect(params.get("testStatus")).toBe("passed")
    expect(params.getAll("axisWithData")).toEqual(["cv", "technical"])
    expect(params.getAll("axisMissing")).toEqual(["interview"])
    expect(params.get("provisionalOnly")).toBe("true")
    expect(params.get("rankingChange")).toBe("improved")
    expect(params.get("sortBy")).toBe("overall")
    expect(params.get("sortDir")).toBe("desc")
    expect(params.get("page")).toBe("2")
    expect(params.get("pageSize")).toBe("50")
    expect(params.has("applicationId")).toBe(false)
  })

  it("always sends sort + paging even with no filters", () => {
    const params = new URLSearchParams(
      buildEvaluationDashboardApiQuery(
        createDefaultEvaluationOverviewFilters(),
      ),
    )
    expect(params.getAll("vacancyIds")).toEqual([])
    expect(params.get("sortBy")).toBe("finalPosition")
    expect(params.get("sortDir")).toBe("asc")
    expect(params.get("page")).toBe("1")
    expect(params.has("provisionalOnly")).toBe(false)
  })
})

describe("presentational helpers", () => {
  it("splits the distribution into numeric bins plus the none (Sin datos) count", () => {
    const { bins, noneCount } = splitEvaluationDistribution([
      { bucket: "0-10", count: 1 },
      { bucket: "10-20", count: 0 },
      { bucket: "90-100", count: 4 },
      { bucket: "none", count: 3 },
    ])
    expect(bins.map((bin) => bin.label)).toEqual(["0-10", "10-20", "90-100"])
    expect(bins[2]?.count).toBe(4)
    expect(noneCount).toBe(3)
  })

  it("orders highlight findings, drops unknown and zero counts", () => {
    expect(
      orderHighlightFindings({
        missing_axes: 2,
        ranking_improved: 5,
        future_unknown_code: 9,
        tests_failed: 0,
      }),
    ).toEqual([
      { code: "ranking_improved", count: 5 },
      { code: "missing_axes", count: 2 },
    ])
  })

  it("resolves correlation strength bands", () => {
    expect(resolveCorrelationBand(0.85)).toBe("strong")
    expect(resolveCorrelationBand(0.5)).toBe("moderate")
    expect(resolveCorrelationBand(0.25)).toBe("weak")
    expect(resolveCorrelationBand(0.1)).toBe("muted")
    expect(resolveCorrelationBand(null)).toBe("muted")
  })

  it("treats correlation as unavailable below the minimum sample", () => {
    const belowMin: EvaluationDashboardCorrelationDto = {
      variables: [
        { key: "a", label: "A" },
        { key: "b", label: "B" },
      ],
      matrix: [
        [1, 0.8],
        [0.8, 1],
      ],
      sampleCount: 6,
      minSample: 10,
    }
    expect(hasCorrelationData(belowMin)).toBe(false)
    expect(hasCorrelationData(null)).toBe(false)
    expect(findStrongestCorrelationPair(belowMin)).toBeNull()
  })

  it("finds the strongest off-diagonal correlation pair from dynamic variables", () => {
    const correlation: EvaluationDashboardCorrelationDto = {
      variables: [
        { key: "resp", label: "Responsabilidad" },
        { key: "emp", label: "Empatía" },
        { key: "lead", label: "Liderazgo" },
      ],
      matrix: [
        [1, 0.2, -0.9],
        [0.2, 1, 0.3],
        [-0.9, 0.3, 1],
      ],
      sampleCount: 12,
      minSample: 10,
    }
    expect(hasCorrelationData(correlation)).toBe(true)
    const strongest = findStrongestCorrelationPair(correlation)
    expect(strongest).toEqual({
      rowLabel: "Responsabilidad",
      colLabel: "Liderazgo",
      r: -0.9,
    })
  })
})

describe("rankOverviewVacancies", () => {
  it("keeps vacancies with data, highest candidate count first, and caps the preview", () => {
    const ranked = rankOverviewVacancies(
      [
        { vacancyId: "empty", vacancyTitle: "Sin actividad", candidateCount: 40, hasData: false },
        { vacancyId: "b", vacancyTitle: "Beta", candidateCount: 3, hasData: true },
        { vacancyId: "a", vacancyTitle: "Alfa", candidateCount: 9, hasData: true },
        { vacancyId: "c", vacancyTitle: "Gamma", candidateCount: 9, hasData: true },
      ],
      (vacancy) => vacancy.hasData,
    )
    expect(ranked.map((vacancy) => vacancy.vacancyId)).toEqual(["a", "c", "b"])
    expect(OVERVIEW_VACANCY_PREVIEW_LIMIT).toBe(8)
    expect(ranked.slice(0, OVERVIEW_VACANCY_PREVIEW_LIMIT)).toHaveLength(3)
  })
})
