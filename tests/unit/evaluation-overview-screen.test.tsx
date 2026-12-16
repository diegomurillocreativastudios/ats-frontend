import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EvaluationOverviewScreen } from "@/components/rrhh/evaluation-dashboard/evaluation-overview-screen"
import type {
  EvaluationDashboardDto,
  EvaluationDashboardPageDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { renderWithIntl } from "../helpers/render-with-intl"

const replaceMock = vi.fn()
const searchParamsState = new URLSearchParams()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: vi.fn(),
  }),
  usePathname: () => "/portal-rrhh/pruebas",
  useSearchParams: () => searchParamsState,
  useParams: () => ({}),
}))

vi.mock("@/components/rrhh/interviews/rrhh-interviews-shell", () => ({
  RrhhInterviewsShell: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("@/hooks/use-is-below-lg", () => ({
  useIsBelowLg: () => false,
}))

vi.mock("@/lib/pdf/download-element-as-pdf", () => ({
  downloadElementAsPdf: vi.fn(),
}))

vi.mock("@/lib/pdf/export-evaluation-overview-pdf", () => ({
  exportEvaluationOverviewPdfFromRoot: vi.fn(),
}))

vi.mock("@/lib/rrhh/evaluation-overview", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/rrhh/evaluation-overview")>()
  return {
    ...actual,
    fetchAllEvaluationDashboardPages: vi.fn(),
  }
})

vi.mock("@/lib/api/recruiter-evaluation-dashboard", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/api/recruiter-evaluation-dashboard")
    >()
  return {
    ...actual,
    fetchEvaluationDashboardPage: vi.fn(),
    fetchEvaluationDashboardRaw: vi.fn(),
    fetchEvaluationReportRaw: vi.fn(),
    fetchEvaluationDashboardVacancies: vi.fn(),
    fetchEvaluationDashboard: vi.fn(),
  }
})

import {
  fetchEvaluationDashboard,
  fetchEvaluationDashboardRaw,
  fetchEvaluationDashboardVacancies,
  fetchEvaluationReportRaw,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { downloadElementAsPdf } from "@/lib/pdf/download-element-as-pdf"
import { exportEvaluationOverviewPdfFromRoot } from "@/lib/pdf/export-evaluation-overview-pdf"

function makeItem(
  overrides: Partial<EvaluationDashboardDto> = {},
): EvaluationDashboardDto {
  return {
    applicationId: "app-1",
    vacancyId: "vac-1",
    vacancyTitle: "Backend Developer",
    candidateProfileId: "prof-1",
    candidateName: "Ana López",
    generatedAtUtc: "2026-12-11T17:30:00Z",
    axes: [
      { key: "cv", percent: 78.5, provisional: false, weight: 1 },
      { key: "technical", percent: 82, provisional: true, weight: 1 },
      { key: "psychometric", percent: 66.7, provisional: false, weight: 1 },
      { key: "interview", percent: null, provisional: false, weight: 1 },
    ],
    overallPercent: 75.7,
    ranking: {
      initialPosition: 4,
      finalPosition: 2,
      initialRankedCount: 12,
      finalRankedCount: 9,
      positionChange: 2,
    },
    tests: [
      {
        category: "Technical",
        title: "Prueba .NET",
        status: "Completed",
        percent: 82,
        passed: true,
        provisional: true,
        pendingManualReview: false,
        assignmentId: "as-1",
      },
    ],
    psychometricTraits: [
      {
        key: "conscientiousness",
        displayName: "Responsabilidad",
        percent: 71,
        level: "high",
      },
    ],
    report: {
      strongestAxisKey: "technical",
      weakestAxisKey: "psychometric",
      missingAxisKeys: ["interview"],
      positionChange: 2,
      testsTotal: 1,
      testsCompleted: 1,
      testsPassed: 1,
      testsFailed: 0,
      testsPendingReview: 0,
      aiSummaries: [
        {
          category: "Technical",
          title: "Resumen .NET",
          overview: "Buen dominio técnico.",
        },
      ],
      highlights: ["ranking_improved", "missing_axes"],
    },
    ...overrides,
  }
}

function makePage(
  overrides: Partial<EvaluationDashboardPageDto> = {},
): EvaluationDashboardPageDto {
  return {
    generatedAtUtc: "2026-12-11T17:30:00Z",
    items: [makeItem()],
    page: 1,
    pageSize: 10,
    totalCount: 1,
    totalPages: 1,
    aggregates: {
      overallAveragePercent: 75.7,
      axisAverages: [
        { key: "cv", averagePercent: 78.5, sampleCount: 1 },
        { key: "technical", averagePercent: 82, sampleCount: 1 },
        { key: "psychometric", averagePercent: 66.7, sampleCount: 1 },
        { key: "interview", averagePercent: null, sampleCount: 0 },
      ],
      distribution: [
        { bucket: "70-80", count: 1 },
        { bucket: "none", count: 0 },
      ],
      rankingChange: { improved: 1, declined: 0, unchanged: 0, unranked: 0 },
      highlightCounts: { ranking_improved: 1, missing_axes: 1 },
      tests: { assigned: 1, completed: 1, passed: 1, failed: 0, pendingReview: 0 },
      byVacancy: [
        {
          vacancyId: "vac-1",
          vacancyTitle: "Backend Developer",
          candidateCount: 1,
          axes: [{ key: "cv", avgPercent: 78.5, sampleCount: 1 }],
          testsByStatus: { Completed: 1 },
        },
      ],
      correlation: null,
    },
    ...overrides,
  }
}

describe("EvaluationOverviewScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    replaceMock.mockReset()
    Array.from(searchParamsState.keys()).forEach((key) =>
      searchParamsState.delete(key),
    )
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
    vi.mocked(fetchEvaluationDashboardVacancies).mockResolvedValue([
      { vacancyId: "vac-1", title: "Backend Developer", candidateCount: 1 },
    ])
    vi.mocked(fetchEvaluationReportRaw).mockRejectedValue(new Error("report unavailable"))
    vi.mocked(fetchEvaluationDashboardRaw).mockResolvedValue(makePage())
    vi.mocked(fetchEvaluationDashboard).mockResolvedValue(makeItem())
  })

  it("renders server aggregates and items and keeps null as Sin datos", async () => {
    searchParamsState.set("applicationId", "app-1")
    renderWithIntl(<EvaluationOverviewScreen />)

    expect(
      await screen.findByRole("heading", {
        name: /evaluación de candidatos/i,
      }),
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getAllByText("Ana López").length).toBeGreaterThan(0)
    })
    expect(screen.getAllByText("Backend Developer").length).toBeGreaterThan(0)

    const detailHeading = screen.getByText(/^Detalle$/i)
    const aside = detailHeading.closest("aside") as HTMLElement
    expect(within(aside).getByText("75.7%")).toBeInTheDocument()
    expect(within(aside).getAllByText("Sin datos").length).toBeGreaterThan(0)
    expect(within(aside).queryByText(/^0\.0%$/)).not.toBeInTheDocument()
  })

  it("requests the list endpoint with the active filters from the URL", async () => {
    searchParamsState.set("vacancyId", "vac-1")
    searchParamsState.set("testStatus", "passed")
    renderWithIntl(<EvaluationOverviewScreen />)

    await waitFor(() => {
      const query = vi
        .mocked(fetchEvaluationDashboardRaw)
        .mock.calls.at(-1)?.[0]
      expect(query).toContain("vacancyIds=vac-1")
    })
    const query = vi.mocked(fetchEvaluationDashboardRaw).mock.calls.at(-1)?.[0]
    expect(query).toContain("testStatus=passed")
    expect(query).toContain("sortBy=finalPosition")
  })

  it("closing the detail clears applicationId in the URL", async () => {
    searchParamsState.set("applicationId", "app-1")
    renderWithIntl(<EvaluationOverviewScreen />)

    await waitFor(() => {
      expect(screen.getAllByText("Ana López").length).toBeGreaterThan(0)
    })

    fireEvent.click(screen.getByRole("button", { name: /cerrar detalle/i }))

    expect(replaceMock).toHaveBeenCalled()
    const lastCall = replaceMock.mock.calls.at(-1)?.[0] as string
    expect(lastCall).toContain("/portal-rrhh/pruebas")
    expect(lastCall).not.toContain("applicationId=")
  })

  it("shows the correlation empty state when the server returns null correlation", async () => {
    renderWithIntl(<EvaluationOverviewScreen />)

    expect(
      await screen.findByText(/datos insuficientes/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/se necesitan al menos 10 candidatos con datos/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Selecciona un candidato de la tabla"),
    ).toBeInTheDocument()
    const aside = screen.getByRole("complementary", { name: "Detalle" })
    expect(aside.className).toContain("sticky")
    expect(aside.className).toContain("overflow-y-auto")
  })

  it("shows a loading state while the dashboard PDF is generating", async () => {
    let releaseExport: () => void = () => {}
    vi.mocked(exportEvaluationOverviewPdfFromRoot).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releaseExport = resolve
        }),
    )

    renderWithIntl(<EvaluationOverviewScreen />)

    await screen.findByText("▲2")
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))

    const busyButton = await screen.findByRole("button", {
      name: "Generando PDF…",
    })
    expect(busyButton).toBeDisabled()
    expect(busyButton).toHaveAttribute("aria-busy", "true")
    await waitFor(() => {
      expect(exportEvaluationOverviewPdfFromRoot).toHaveBeenCalledTimes(1)
    })

    releaseExport()

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Exportar PDF" })).toBeEnabled()
    })
  })

  it("shows a loading state while the candidate PDF is generating", async () => {
    searchParamsState.set("applicationId", "app-1")
    let releaseExport: () => void = () => {}
    vi.mocked(downloadElementAsPdf).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          releaseExport = resolve
        }),
    )

    renderWithIntl(<EvaluationOverviewScreen />)

    const exportButton = await screen.findByRole("button", {
      name: "Exportar PDF del candidato",
    })
    fireEvent.click(exportButton)

    const busyButton = await screen.findByRole("button", {
      name: "Generando PDF…",
    })
    expect(busyButton).toBeDisabled()
    expect(busyButton).toHaveAttribute("aria-busy", "true")
    expect(downloadElementAsPdf).toHaveBeenCalledTimes(1)

    releaseExport()

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Exportar PDF del candidato" }),
      ).toBeEnabled()
    })
  })

  it("sorts by combined score when no single vacancy is selected", async () => {
    renderWithIntl(<EvaluationOverviewScreen />)

    await waitFor(() => {
      const query = vi
        .mocked(fetchEvaluationDashboardRaw)
        .mock.calls.at(-1)?.[0]
      expect(query).toContain("sortBy=overall")
      expect(query).toContain("sortDir=desc")
    })
    expect(await screen.findByText("▲2")).toBeInTheDocument()
    expect(screen.getByText("#2")).toBeInTheDocument()
    expect(screen.queryByText(/#2 de 9/)).not.toBeInTheDocument()
  })
})
