import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  EvaluationAxisMiniBars,
  EvaluationOverviewRanking,
  EvaluationScoreStatusBadge,
  evaluationAxisBarWidth,
} from "@/components/rrhh/evaluation-dashboard/evaluation-overview-ranking"
import { EvaluationOverviewAxisMatrix } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-charts"
import { EvaluationOverviewRadar } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-radar"
import { EvaluationOverviewHistogram } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-charts"
import {
  CANDIDATE_EVALUATION_AXES,
  buildCandidateEvaluationReportFixture,
  buildRadarSeries,
  emptyCandidateEvaluationAxes,
  formatRankDeltaText,
  isCandidateEvaluationReport,
  modelFromReport,
  normalizeScoreBuckets,
  parseCandidateEvaluationReport,
  scoreDistributionHasData,
  vacancyHeadingText,
  vacancyTitleNote,
  type CandidateEvaluationVacancy,
} from "@/lib/rrhh/candidate-evaluation-report"
import { preserveWordGapsForHtml2Canvas } from "@/lib/pdf/html2canvas-prepare-clone"
import { releaseFixedLayoutForPdf } from "@/lib/pdf/release-fixed-layout-for-pdf"
import { createDefaultEvaluationOverviewFilters } from "@/lib/rrhh/evaluation-overview"
import { renderWithIntl } from "../helpers/render-with-intl"

describe("candidate evaluation report contract", () => {
  it("keeps null scores as null and zero as zero", () => {
    const report = parseCandidateEvaluationReport({
      generatedAt: "2026-12-15T15:00:00.000Z",
      kpis: {
        totalApplications: 2,
        uniqueCandidates: 2,
        avgCv: 0,
        avgCombined: null,
        testsCompleted: 1,
        testsApproved: 0,
        pendingReview: 0,
        rankUp: 1,
      },
      axesRadar: { cv: 0, tecnica: null, psicometrica: null, entrevista: null },
      vacancies: [
        {
          vacancyId: "vac-1",
          title: "Desarrollador Java",
          code: "DEV-1",
          createdAt: "2026-03-01T00:00:00.000Z",
          isTest: false,
          axesExpected: ["cv", "tecnica"],
          avgByAxis: {
            cv: { value: 0, n: 1 },
            tecnica: { value: null, n: 0 },
            psicometrica: { value: null, n: 0 },
            entrevista: { value: null, n: 0 },
          },
          ranking: [
            {
              candidateId: "cand-1",
              displayName: "Claudia Figueroa",
              possibleDuplicateOf: null,
              rank: 1,
              rankTotal: 1,
              prevRank: 3,
              rankDelta: 2,
              scores: { cv: 0, tecnica: null, psicometrica: null, entrevista: null },
              combined: 0,
              axesUsed: ["cv"],
              isPartial: true,
              scoreStatus: "cv_only",
            },
          ],
          unranked: [
            {
              candidateId: "cand-2",
              displayName: "Luis Pérez",
              unrankedReason: "cv_sin_procesar",
            },
          ],
          testsStatus: { assigned: 2, completed: 1, pending: 1, approved: 0 },
        },
      ],
      scoreDistribution: { source: "combined", buckets: [{ range: "0-10", count: 1 }] },
      findings: {
        withTests: 1,
        withoutTests: 1,
        unranked: 1,
        rankUp: 1,
        rankDown: 0,
        rankSame: 0,
      },
    })

    expect(report.axesRadar.cv).toBe(0)
    expect(report.axesRadar.tecnica).toBeNull()
    expect(report.kpis.avgCombined).toBeNull()
    expect(report.vacancies[0]?.ranking[0]?.scores.tecnica).toBeNull()
    expect(report.vacancies[0]?.ranking[0]?.scores.cv).toBe(0)
    expect(report.vacancies[0]?.vacancyLabel).toBe("")
    expect(report.vacancies[0]?.hasDisplayNameIssue).toBe(false)
    expect(isCandidateEvaluationReport({ items: [], aggregates: {} })).toBe(false)
  })

  it("reads vacancyLabel and maps a none score to no_score", () => {
    const report = parseCandidateEvaluationReport({
      generatedAt: "2026-12-15T15:00:00.000Z",
      kpis: {
        totalApplications: 1,
        uniqueCandidates: 1,
        avgCv: null,
        avgCombined: null,
        testsCompleted: 0,
        testsApproved: 0,
        pendingReview: 0,
        rankUp: 0,
      },
      axesRadar: { cv: null, tecnica: null, psicometrica: null, entrevista: null },
      vacancies: [
        {
          vacancyId: "8f1c2a10-6b4e-4d2a-9c11-0a1b2c3d4e5f",
          title: "8f1c2a10-6b4e-4d2a-9c11-0a1b2c3d4e5f",
          vacancyLabel: "Asistente Administrativo",
          hasDisplayNameIssue: false,
          code: "",
          createdAt: "",
          isTest: false,
          axesExpected: ["cv"],
          avgByAxis: {
            cv: { value: null, n: 0 },
            tecnica: { value: null, n: 0 },
            psicometrica: { value: null, n: 0 },
            entrevista: { value: null, n: 0 },
          },
          ranking: [
            {
              candidateId: "cand-1",
              displayName: "Ana",
              possibleDuplicateOf: null,
              rank: 1,
              rankTotal: 1,
              prevRank: null,
              rankDelta: null,
              scores: { cv: null, tecnica: null, psicometrica: null, entrevista: null },
              combined: null,
              axesUsed: [],
              isPartial: false,
              scoreStatus: "none",
            },
          ],
          unranked: [],
          testsStatus: { assigned: 0, completed: 0, pending: 0, approved: 0 },
        },
      ],
      scoreDistribution: { source: "combined", buckets: [] },
      findings: {
        withTests: 0,
        withoutTests: 0,
        unranked: 0,
        rankUp: 0,
        rankDown: 0,
        rankSame: 0,
      },
    })

    const vacancyRow = report.vacancies[0]!
    expect(vacancyRow.vacancyLabel).toBe("Asistente Administrativo")
    expect(vacancyRow.hasDisplayNameIssue).toBe(false)
    expect(vacancyRow.ranking[0]?.scoreStatus).toBe("no_score")
    expect(
      vacancyHeadingText(vacancyRow, report.vacancies, "Sin nombre").text,
    ).toBe("Asistente Administrativo")
  })

  it("omits null radar axes and refuses a polygon with fewer than three axes", () => {
    const onlyCv = emptyCandidateEvaluationAxes()
    onlyCv.cv = 0
    expect(buildRadarSeries(onlyCv, null).isEmpty).toBe(true)
    expect(buildRadarSeries(onlyCv, null).points).toHaveLength(0)

    const three = emptyCandidateEvaluationAxes()
    three.cv = 0
    three.tecnica = 10
    three.psicometrica = 20
    const series = buildRadarSeries(three, null)
    expect(series.isEmpty).toBe(false)
    expect(series.points.map((point) => point.key)).toEqual([
      "cv",
      "tecnica",
      "psicometrica",
    ])
    expect(series.points[0]?.average).toBe(0)
    expect(series.points.some((point) => point.average === null && point.key === "entrevista")).toBe(
      false,
    )
  })

  it("does not draw a null candidate axis as zero beside a full average", () => {
    const average = emptyCandidateEvaluationAxes()
    average.cv = 40
    average.tecnica = 50
    average.psicometrica = 60
    average.entrevista = 70
    const candidate = emptyCandidateEvaluationAxes()
    candidate.cv = 80
    candidate.tecnica = null
    candidate.psicometrica = 90
    candidate.entrevista = 30
    const series = buildRadarSeries(average, candidate)
    const technical = series.points.find((point) => point.key === "tecnica")
    expect(technical?.average).toBe(50)
    expect(technical?.candidate).toBeNull()
  })

  it("formats rank movement without a concatenated position sentence", () => {
    expect(formatRankDeltaText(2)).toBe("▲2")
    expect(formatRankDeltaText(-1)).toBe("▼1")
    expect(formatRankDeltaText(0)).toBe("=")
    expect(formatRankDeltaText(null)).toBeNull()
  })

  it("disambiguates vacancies that share a title", () => {
    const shared = {
      title: "Desarrollador Java",
      createdAt: "2026-01-15T00:00:00.000Z",
    }
    const vacancies = [
      { vacancyId: "a", code: "DEV-01", ...shared },
      { vacancyId: "b", code: "DEV-02", ...shared },
      { vacancyId: "c", code: "UX-1", title: "Diseño", createdAt: "" },
    ]
    expect(vacancyTitleNote(vacancies[0]!, vacancies)).toBe("DEV-01")
    expect(vacancyTitleNote(vacancies[1]!, vacancies)).toBe("DEV-02")
    expect(vacancyTitleNote(vacancies[2]!, vacancies)).toBeNull()
    const sharedId = "8f1c2a10-6b4e-4d2a-9c11-0a1b2c3d4e5f"
    expect(
      vacancyTitleNote(
        { vacancyId: sharedId, title: "Misma", code: "", createdAt: "" },
        [
          { vacancyId: sharedId, title: "Misma", code: "", createdAt: "" },
          { vacancyId: "other", title: "Misma", code: "", createdAt: "" },
        ],
      ),
    ).toBeNull()
  })

  it("uses vacancyLabel and never prints a UUID", () => {
    const id = "8f1c2a10-6b4e-4d2a-9c11-0a1b2c3d4e5f"
    const labeled = vacancyHeadingText(
      {
        vacancyId: id,
        title: id,
        vacancyLabel: "Asistente Administrativo",
        code: "",
        createdAt: "",
      },
      [],
      "Sin nombre",
    )
    expect(labeled).toEqual({ text: "Asistente Administrativo", muted: false })

    const unnamed = vacancyHeadingText(
      {
        vacancyId: id,
        title: id,
        hasDisplayNameIssue: true,
        vacancyLabel: "Asistente Administrativo",
        code: "",
        createdAt: "",
      },
      [],
      "Sin nombre",
    )
    expect(unnamed).toEqual({ text: "Sin nombre", muted: true })
    expect(unnamed.text).not.toContain(id)
  })

  it("builds ten histogram buckets and treats an all-zero series as empty", () => {
    const buckets = normalizeScoreBuckets([
      { range: "90-100", count: 4 },
      { range: "none", count: 9 },
    ])
    expect(buckets).toHaveLength(10)
    expect(buckets.find((bucket) => bucket.range === "90-100")?.count).toBe(4)
    expect(buckets.find((bucket) => bucket.range === "0-10")?.count).toBe(0)
    expect(scoreDistributionHasData(buckets)).toBe(true)
    expect(
      scoreDistributionHasData(normalizeScoreBuckets([])),
    ).toBe(false)
  })

  it("builds a fixture with at least 180 applications and 10 vacancies", () => {
    const report = buildCandidateEvaluationReportFixture()
    const applications = report.vacancies.reduce(
      (sum, vacancy) => sum + vacancy.ranking.length + vacancy.unranked.length,
      0,
    )
    expect(report.vacancies).toHaveLength(10)
    expect(applications).toBeGreaterThanOrEqual(180)
    expect(report.kpis.totalApplications).toBeGreaterThanOrEqual(180)
    expect(report.kpis.uniqueCandidates).toBeLessThan(report.kpis.totalApplications)
    const java = report.vacancies.filter((vacancy) => vacancy.title === "Desarrollador Java")
    expect(java).toHaveLength(2)
    expect(java[0]?.code).not.toBe(java[1]?.code)
    const partial = report.vacancies.some((vacancy) =>
      vacancy.ranking.some((row) => row.scores.tecnica === null && row.scores.cv !== null),
    )
    expect(partial).toBe(true)
    const zero = report.vacancies.some((vacancy) =>
      vacancy.ranking.some((row) => row.scores.cv === 0),
    )
    expect(zero).toBe(true)
    expect(report.scoreDistribution.buckets).toHaveLength(10)
    expect(modelFromReport(report).legacyPage).toBeNull()
  })
})

function vacancy(overrides: Partial<CandidateEvaluationVacancy> = {}): CandidateEvaluationVacancy {
  return {
    vacancyId: "vac-1",
    title: "Desarrollador Java",
    code: "DEV-01",
    createdAt: "2026-01-15T00:00:00.000Z",
    isTest: false,
    axesExpected: ["cv", "tecnica", "psicometrica", "entrevista"],
    avgByAxis: {
      cv: { value: 70, n: 2 },
      tecnica: { value: null, n: 0 },
      psicometrica: { value: 40, n: 1 },
      entrevista: { value: null, n: 0 },
    },
    ranking: [
      {
        candidateId: "cand-1",
        displayName: "Claudia Figueroa",
        possibleDuplicateOf: "cand-9",
        rank: 1,
        rankTotal: 2,
        prevRank: 3,
        rankDelta: 2,
        scores: { cv: 0, tecnica: null, psicometrica: 40, entrevista: null },
        combined: 20,
        axesUsed: ["cv", "psicometrica"],
        isPartial: true,
        scoreStatus: "partial",
      },
    ],
    unranked: [
      {
        candidateId: "cand-2",
        displayName: "Luis Pérez",
        unrankedReason: "cv_sin_procesar",
      },
    ],
    testsStatus: { assigned: 4, completed: 3, pending: 1, approved: 2 },
    ...overrides,
  }
}

describe("evaluation overview ranking and charts", () => {
  const filters = createDefaultEvaluationOverviewFilters()

  it("renders null axes as an em dash and a real zero as 0", () => {
    renderWithIntl(
      <EvaluationAxisMiniBars
        scores={{ cv: 0, tecnica: null, psicometrica: 40.6, entrevista: null }}
      />,
    )
    const cv = screen.getByLabelText("CV: 0.0%")
    const technical = screen.getByLabelText("Técnica: sin dato")
    const psychometric = screen.getByLabelText("Psicométrica: 40.6%")
    expect(cv.querySelector("[data-axis-value]")?.textContent).toBe("0")
    expect(cv.textContent).not.toContain("—")
    expect(technical.querySelector("[data-axis-value]")?.textContent).toBe("—")
    expect(technical.textContent).not.toMatch(/\d/)
    expect(psychometric.querySelector("[data-axis-value]")?.textContent).toBe("41")
    expect(psychometric).toHaveAttribute("aria-label", "Psicométrica: 40.6%")
  })

  it("scales axis bars from 0 and null to 33 and 100 on one track", () => {
    expect(evaluationAxisBarWidth(0)).toBe(0)
    expect(evaluationAxisBarWidth(null)).toBe(0)
    expect(evaluationAxisBarWidth(33)).toBe(9)
    expect(evaluationAxisBarWidth(100)).toBe(28)

    renderWithIntl(
      <EvaluationAxisMiniBars
        scores={{ cv: 0, tecnica: 33, psicometrica: 100, entrevista: null }}
      />,
    )
    const barWidth = (label: string) => {
      const bar = screen.getByLabelText(label).querySelector("[data-axis-bar]")
      return bar instanceof SVGElement ? bar.getAttribute("width") : "0"
    }
    expect(barWidth("CV: 0.0%")).toBe("0")
    expect(barWidth("Técnica: 33.0%")).toBe("9")
    expect(barWidth("Psicométrica: 100.0%")).toBe("28")
    expect(barWidth("Entrevista: sin dato")).toBe("0")
    const zeroTrack = screen.getByLabelText("CV: 0.0%").querySelector("[data-axis-track]")
    expect(zeroTrack?.tagName.toLowerCase()).toBe("svg")
    expect(zeroTrack?.querySelector("rect")).toHaveAttribute("width", "28")
    expect(zeroTrack?.querySelector("rect")).toHaveAttribute("height", "4")
    expect(zeroTrack?.querySelector("rect")).toHaveAttribute("fill", "#E6EBE4")
    expect(screen.getByLabelText("Entrevista: sin dato").querySelector("svg")).toBeNull()
    const filled = screen.getByLabelText("Técnica: 33.0%").querySelector("[data-axis-bar]")
    const full = screen.getByLabelText("Psicométrica: 100.0%").querySelector("[data-axis-bar]")
    expect(filled).toHaveAttribute("fill", "#256D35")
    expect(full).toHaveAttribute("fill", "#256D35")
  })

  it("keeps the svg track after the pdf layout unlock clears css heights", () => {
    const { container } = renderWithIntl(
      <EvaluationAxisMiniBars
        scores={{ cv: 0, tecnica: 40, psicometrica: null, entrevista: 100 }}
      />,
    )
    const root = container.firstElementChild as HTMLElement
    releaseFixedLayoutForPdf(root)
    const tracks = [...root.querySelectorAll("svg")]
    expect(tracks).toHaveLength(3)
    for (const track of tracks) {
      expect(track.getAttribute("height")).toBe("4")
      expect(track.getAttribute("width")).toBe("28")
      expect(track.style.height === "4px" || track.style.height === "4").toBe(true)
    }
    expect(screen.getByLabelText("CV: 0.0%").querySelector("[data-axis-bar]")).toBeNull()
    expect(screen.getByLabelText("Psicométrica: sin dato").querySelector("svg")).toBeNull()
    expect(screen.getByLabelText("Entrevista: 100.0%").querySelector("[data-axis-bar]")).toHaveAttribute(
      "width",
      "28",
    )
  })

  it("gives every numeric axis in the fixture an svg track and a number", () => {
    const report = buildCandidateEvaluationReportFixture()
    let cells = 0
    let withNumber = 0
    let withTrack = 0
    let withFill = 0
    for (const vacancy of report.vacancies) {
      for (const row of vacancy.ranking) {
        for (const key of CANDIDATE_EVALUATION_AXES) {
          cells += 1
          const value = row.scores[key]
          if (value === null || !Number.isFinite(value)) continue
          withNumber += 1
          withTrack += 1
          if (value > 0) withFill += 1
        }
      }
    }
    const { container } = renderWithIntl(
      <EvaluationOverviewRanking
        forPdf
        vacancies={report.vacancies}
        emptyVacancies={report.emptyVacancies}
        selectedKey={null}
        hoveredKey={null}
        sortBy={filters.sortBy}
        sortDir={filters.sortDir}
        isLoading={false}
        onSelect={() => {}}
        onHover={() => {}}
        onSortChange={() => {}}
      />,
    )
    expect(container.querySelectorAll("[data-axis-value]").length).toBe(cells)
    expect(container.querySelectorAll("[data-axis-track]").length).toBe(withTrack)
    expect(container.querySelectorAll("[data-axis-bar]").length).toBe(withFill)
    expect(withNumber).toBe(withTrack)
    expect(withTrack).toBeGreaterThan(0)
    const fills = new Set(
      [...container.querySelectorAll("[data-axis-bar]")].map((bar) =>
        bar.getAttribute("fill"),
      ),
    )
    expect([...fills]).toEqual(["#256D35"])
    const marks = [...container.querySelectorAll<HTMLElement>("[data-pdf-percent]")]
    expect(marks.length).toBeGreaterThan(0)
    for (const mark of marks) {
      expect(mark.style.marginLeft).toBe("0.06em")
      expect(mark.style.letterSpacing).toBe("0px")
    }
  })

  it("renders forty ranking rows with one badge markup", () => {
    const statuses = ["cv_only", "partial", "complete", "no_score"] as const
    const ranking = Array.from({ length: 40 }, (_, index) => ({
      candidateId: `cand-${index}`,
      displayName: index === 0 ? "Sin nombre" : `Persona ${index}`,
      hasDisplayNameIssue: index === 0,
      displayNameSource: index === 0 ? "email" : undefined,
      emailLocalPart: index === 0 ? "nelsonconta" : undefined,
      possibleDuplicateOf: index === 2 ? "cand-3" : null,
      rank: index + 1,
      rankTotal: 40,
      prevRank: null,
      rankDelta: null,
      scores: {
        cv: index,
        tecnica: index % 2 === 0 ? null : 33,
        psicometrica: null,
        entrevista: null,
      },
      combined: index,
      axesUsed: ["cv" as const],
      isPartial: true,
      scoreStatus: statuses[index % 4]!,
    }))
    const { container } = renderWithIntl(
      <EvaluationOverviewRanking
        forPdf
        vacancies={[vacancy({ ranking, unranked: [] })]}
        emptyVacancies={[
          { vacancyId: "empty-1", vacancyLabel: "React Engineer" },
        ]}
        selectedKey={null}
        hoveredKey={null}
        sortBy={filters.sortBy}
        sortDir={filters.sortDir}
        isLoading={false}
        onSelect={() => {}}
        onHover={() => {}}
        onSortChange={() => {}}
      />,
    )
    const badges = [...container.querySelectorAll<HTMLElement>("[data-score-status]")]
    const signature = {
      count: badges.length,
      className: badges[0]?.className ?? "",
      display: badges[0]?.style.display ?? "",
      unique: new Set(badges.map((badge) => `${badge.className}|${badge.style.display}`)).size,
    }
    expect(signature).toMatchInlineSnapshot(`
      {
        "className": "evaluation-score-badge",
        "count": 40,
        "display": "inline-block",
        "unique": 1,
      }
    `)
    expect(screen.getByText(/nelsonconta/)).toBeInTheDocument()
    expect(screen.getAllByText("Posible duplicado").length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Vacantes sin candidatos rankeados \(1\): React Engineer/)).toBeInTheDocument()
  })

  it("stacks every matrix cell the same way", () => {
    const { container } = renderWithIntl(
      <EvaluationOverviewAxisMatrix
        forPdf
        isLoading={false}
        vacancies={[
          vacancy(),
          vacancy({ vacancyId: "vac-2", title: "Otra", code: "DEV-02" }),
        ]}
      />,
    )
    const cells = [...container.querySelectorAll("[data-matrix-cell]")]
    expect(cells.length).toBeGreaterThan(0)
    const shapes = cells.map((cell) => {
      const rows = cell.querySelectorAll("tr")
      return `${cell.className}|${rows.length}|${rows[0]?.textContent}|${rows[1]?.textContent}`
    })
    expect(new Set(cells.map((cell) => cell.getAttribute("data-matrix-cell")))).toEqual(
      new Set(["stacked"]),
    )
    expect(cells.every((cell) => cell.querySelectorAll("tr").length === 2)).toBe(true)
    expect(shapes.every((shape) => shape.startsWith("evaluation-matrix-cell|2|"))).toBe(true)
  })

  it("renders one badge per score status and ignores isPartial as a second badge", () => {
    const { rerender } = renderWithIntl(
      <EvaluationScoreStatusBadge
        status="cv_only"
        isPartial
        axesUsed={1}
        axesExpected={4}
      />,
    )
    expect(screen.getAllByText("Solo CV")).toHaveLength(1)
    expect(screen.queryByText("Parcial")).not.toBeInTheDocument()
    expect(screen.getByText("Solo CV")).toHaveStyle({ whiteSpace: "nowrap" })
    expect(document.querySelectorAll("[data-score-status]")).toHaveLength(1)

    const cases = [
      ["partial", "Parcial"],
      ["complete", "Completo"],
      ["no_score", "Sin puntaje"],
      ["none", "Sin puntaje"],
    ] as const
    for (const [status, label] of cases) {
      rerender(
        <EvaluationScoreStatusBadge
          status={status}
          isPartial
          axesUsed={1}
          axesExpected={4}
        />,
      )
      expect(screen.getAllByText(label)).toHaveLength(1)
      expect(document.querySelectorAll("[data-score-status]")).toHaveLength(1)
    }
  })

  it("groups the ranking by vacancy and shows the position delta", () => {
    renderWithIntl(
      <EvaluationOverviewRanking
        vacancies={[
          vacancy(),
          vacancy({
            vacancyId: "vac-2",
            code: "DEV-02",
            createdAt: "2026-06-01T00:00:00.000Z",
            ranking: [
              {
                candidateId: "cand-3",
                displayName:
                  "María del Carmen Guadalupe Hernández-López de la Cuesta y Montesinos",
                possibleDuplicateOf: null,
                rank: 4,
                rankTotal: 22,
                prevRank: 3,
                rankDelta: -1,
                scores: { cv: 10, tecnica: null, psicometrica: null, entrevista: null },
                combined: 10,
                axesUsed: ["cv"],
                isPartial: true,
                scoreStatus: "cv_only",
              },
            ],
            unranked: [],
          }),
        ]}
        selectedKey={null}
        hoveredKey={null}
        sortBy={filters.sortBy}
        sortDir={filters.sortDir}
        isLoading={false}
        onSelect={() => {}}
        onHover={() => {}}
        onSortChange={() => {}}
      />,
    )

    expect(screen.getAllByRole("heading", { name: /Desarrollador Java/ })).toHaveLength(2)
    expect(screen.getByText(/DEV-01/)).toBeInTheDocument()
    expect(screen.getByText(/DEV-02/)).toBeInTheDocument()
    expect(screen.getByText("#1")).toBeInTheDocument()
    expect(screen.getByText("▲2")).toBeInTheDocument()
    expect(screen.getByText("▼1")).toBeInTheDocument()
    expect(screen.queryByText(/#4 de 22/)).not.toBeInTheDocument()
    expect(screen.getByText("Posible duplicado")).toBeInTheDocument()
    expect(screen.getByText("CV sin procesar")).toBeInTheDocument()
    expect(screen.getAllByText("Solo CV")).toHaveLength(1)
    expect(screen.getAllByText("Parcial")).toHaveLength(1)
    const longName = screen.getByText(/María del Carmen Guadalupe/)
    expect(longName.className).toContain("truncate")
  })

  it("shows an explanatory empty radar instead of a degenerate polygon", () => {
    const axes = emptyCandidateEvaluationAxes()
    axes.cv = 80
    const { container } = renderWithIntl(
      <EvaluationOverviewRadar
        axesRadar={axes}
        selectedScores={null}
        selectedLabel={null}
        isLoading={false}
      />,
    )
    expect(screen.getByText(/menos de 3 ejes/i)).toBeInTheDocument()
    expect(container.querySelector("[data-radar]")).toBeNull()
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === "DD" && element.textContent === "80.0%",
      ),
    ).toBeInTheDocument()
    expect(screen.getAllByText("—").length).toBeGreaterThan(0)
  })

  it("shows the histogram source and hides it when every bucket is empty", () => {
    const { rerender } = renderWithIntl(
      <EvaluationOverviewHistogram
        distribution={{
          source: "cv",
          buckets: [{ range: "90-100", count: 3 }],
        }}
        isLoading={false}
      />,
    )
    expect(screen.getByText(/Basado en CV · n=3/)).toBeInTheDocument()
    expect(screen.getByLabelText("90-100: 3")).toBeInTheDocument()

    rerender(
      <EvaluationOverviewHistogram
        distribution={{ source: "combined", buckets: [] }}
        isLoading={false}
      />,
    )
    expect(
      screen.getByText("No hay puntajes numéricos para distribuir."),
    ).toBeInTheDocument()
  })
})

describe("preserveWordGapsForHtml2Canvas", () => {
  it("resets letter spacing and keeps a visible gap between words", () => {
    document.body.innerHTML = `<div id="root" style="letter-spacing:-0.05em"><h1>Evaluación de candidatos</h1></div>`
    const root = document.getElementById("root") as HTMLElement
    preserveWordGapsForHtml2Canvas(root)
    expect(root.style.letterSpacing).toBe("0px")
    const title = root.querySelector("h1")
    expect(title?.textContent?.replaceAll("\u00A0", " ")).toBe(
      "Evaluación de candidatos",
    )
    expect(title?.querySelectorAll("[data-pdf-word-gap]").length).toBe(2)
    const gap = title?.querySelector("[data-pdf-word-gap]") as HTMLElement
    expect(gap.style.width).toBe("0.28em")
  })

  it("keeps a fixed gap before the percent sign and proportional figures", () => {
    document.body.innerHTML = `<div id="root" style="font-kerning:none;font-variant-numeric:tabular-nums"><p>46.4%</p><p>71.1%</p></div>`
    const root = document.getElementById("root") as HTMLElement
    preserveWordGapsForHtml2Canvas(root)
    const marks = [...root.querySelectorAll<HTMLElement>("[data-pdf-percent]")]
    expect(marks).toHaveLength(2)
    for (const mark of marks) {
      expect(mark.textContent).toBe("%")
      expect(mark.style.marginLeft).toBe("0.06em")
      expect(mark.style.letterSpacing).toBe("0px")
      expect(mark.style.left).not.toBe("-0.22em")
      expect(mark.style.fontKerning).toBe("normal")
    }
    const hosts = marks.map((mark) => mark.parentElement as HTMLElement)
    for (const host of hosts) {
      expect(host.style.fontKerning).toBe("normal")
      expect(host.style.fontVariantNumeric).toBe("proportional-nums")
    }
    expect(root.textContent?.replaceAll("\u00A0", " ")).not.toMatch(/71\.1\s+%/)
  })
})
