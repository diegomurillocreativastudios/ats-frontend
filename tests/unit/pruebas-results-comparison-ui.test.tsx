import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasResultsComparisonScreen } from "@/components/pruebas/results/pruebas-results-comparison-screen"
import esMessages from "@/messages/es.json"
import type { ResultsComparison } from "@/lib/api/recruiter-assessments-results"

const { listTests, listLinks, fetchComparison, fetchResult } = vi.hoisted(() => ({
  listTests: vi.fn(),
  listLinks: vi.fn(),
  fetchComparison: vi.fn(),
  fetchResult: vi.fn(),
}))

vi.mock("@/lib/api/recruiter-assessments-tests", () => ({
  listAssessmentTests: listTests,
}))
vi.mock("@/lib/api/recruiter-assessments-links", () => ({
  listAssessmentTestLinks: listLinks,
}))
vi.mock("@/lib/api/recruiter-assessments-results", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-results")
  >("@/lib/api/recruiter-assessments-results")
  return { ...actual, fetchResultsComparison: fetchComparison, fetchAssignmentResult: fetchResult }
})
// Recharts needs real layout; the chart gets its own manual verification.
vi.mock("@/components/pruebas/results/pruebas-results-comparison-chart", () => ({
  PruebasResultsComparisonChart: ({ items }: { items: { candidateName: string }[] }) => (
    <ul data-testid="results-comparison-chart">
      {items.map((item) => (
        <li key={item.candidateName}>{item.candidateName}</li>
      ))}
    </ul>
  ),
}))
vi.mock("@/components/pruebas/results/webcam-section", () => ({
  WebcamSection: () => <div data-testid="webcam-section" />,
}))
vi.mock("@/components/pruebas/results/integrity-timeline", () => ({
  IntegrityTimelineToggle: () => <div data-testid="integrity-timeline-toggle" />,
}))
vi.mock("@/components/pruebas/results/technical-ai-summary", () => ({
  TechnicalAiSummary: () => <div data-testid="technical-ai-summary" />,
}))
const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: new URLSearchParams(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => nav.params,
  usePathname: () => "/portal-pruebas/resultados",
}))
vi.mock("@/hooks/use-is-below-lg", () => ({ useIsBelowLg: () => false }))

function renderScreen(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

const link = (over: Record<string, unknown>) => ({
  id: "l",
  testVersionId: "ver-1",
  testId: "test-1",
  testTitle: "Backend",
  versionNumber: 1,
  vacancyId: "vac-1",
  vacancyTitle: "Dev Senior",
  companyId: "c",
  companyName: "C",
  active: true,
  linkedAt: "2026-01-01",
  ...over,
})

const comparison = (over: Partial<ResultsComparison> = {}): ResultsComparison => ({
  testVersionId: "ver-2",
  versionNumber: 2,
  summary: { count: 2, averagePercent: 74, bestPercent: 92, pendingReview: 1 },
  totalCount: 2,
  truncated: false,
  otherVersionCount: 0,
  items: [
    {
      candidateProfileId: "c1",
      applicationId: "app1",
      assignmentId: "as1",
      sessionId: "s1",
      candidateName: "Ana Perez",
      bestScorePercent: 92,
      rawScore: 46,
      maxScore: 50,
      attempts: 2,
      versionNumber: 2,
      provisional: false,
      status: "scored",
      bestSubmittedAt: "2026-11-12T15:04:05Z",
      integrityLevel: "high",
    },
    {
      candidateProfileId: "c2",
      applicationId: "app2",
      assignmentId: "as2",
      sessionId: "s2",
      candidateName: "Beto Ruiz",
      bestScorePercent: 56,
      rawScore: 28,
      maxScore: 50,
      attempts: 1,
      versionNumber: 2,
      provisional: true,
      status: "pending_review",
      bestSubmittedAt: "2026-11-10T10:00:00Z",
      integrityLevel: null,
    },
  ],
  ...over,
})

async function pickFilters() {
  await waitFor(() =>
    expect(screen.getByTestId("results-comparison-test")).not.toBeDisabled(),
  )
  fireEvent.change(screen.getByTestId("results-comparison-test"), {
    target: { value: "test-1" },
  })
  await waitFor(() =>
    expect(screen.getByTestId("results-comparison-vacancy")).not.toBeDisabled(),
  )
  fireEvent.change(screen.getByTestId("results-comparison-vacancy"), {
    target: { value: "vac-1" },
  })
}

beforeEach(() => {
  nav.push.mockReset()
  nav.replace.mockReset()
  nav.params = new URLSearchParams()
  listTests.mockReset()
  listLinks.mockReset()
  fetchComparison.mockReset()
  listTests.mockResolvedValue([
    { id: "test-1", title: "Backend", kind: "technical", lifecycleStatus: "published", description: "", draftVersion: 0, createdAt: "" },
    { id: "test-psy", title: "Psico", kind: "psychometric", lifecycleStatus: "published", description: "", draftVersion: 0, createdAt: "" },
  ])
  listLinks.mockResolvedValue([
    link({ id: "1", testVersionId: "ver-2", versionNumber: 2 }),
    link({ id: "2", testVersionId: "ver-1", versionNumber: 1, active: false }),
  ])
  fetchComparison.mockResolvedValue(comparison())
  fetchResult.mockReset()
  fetchResult.mockImplementation(async (assignmentId: string) => ({
    assignmentId,
    sessions: [
      {
        sessionId: `ses-${assignmentId}`,
        attemptNumber: 1,
        scoringStatus: "scored",
        rawScore: 46,
        maxScore: 50,
        normalizedScore: 0.92,
        openAnswers: [],
        interpretation: null,
        aiSummary: null,
        profileFit: null,
        integrityLevel: "high",
        integrity: { level: "high", reasons: [] },
        globalStatus: "final",
      },
    ],
  }))
  Element.prototype.scrollIntoView = vi.fn()
})

describe("PruebasResultsComparisonScreen", () => {
  it("shows a type pill for the selected test and hides score UI for psychometric", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Psico" })).toBeInTheDocument(),
    )
    const select = screen.getByTestId("results-comparison-test")
    fireEvent.change(select, { target: { value: "test-1" } })
    expect(screen.getByTestId("assessment-type-badge")).toHaveAttribute("data-status", "technical")
    expect(screen.getByTestId("assessment-type-badge")).toHaveTextContent("Técnica")
    fireEvent.change(select, { target: { value: "test-psy" } })
    expect(screen.getByTestId("assessment-type-badge")).toHaveAttribute("data-status", "psychometric")
    expect(screen.getByTestId("assessment-type-badge")).toHaveTextContent("Psicométrica")
  })

  it("lists technical and psychometric tests and asks to pick one first", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await waitFor(() =>
      expect(screen.getByRole("option", { name: "Backend" })).toBeInTheDocument(),
    )
    expect(screen.getByRole("option", { name: "Psico" })).toBeInTheDocument()
    expect(screen.getByText("Selecciona una prueba para empezar.")).toBeInTheDocument()
    expect(fetchComparison).not.toHaveBeenCalled()
  })

  it("defaults to the latest version, queries once and shows summary, chart and table", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()

    expect(screen.getByTestId("results-comparison-version")).toHaveValue("ver-2")
    await waitFor(() => expect(fetchComparison).toHaveBeenCalledTimes(1))
    expect(fetchComparison).toHaveBeenCalledWith({
      vacancyId: "vac-1",
      testId: "test-1",
      testVersionId: "ver-2",
      mode: "all",
      candidateIds: [],
      top: 10,
      orderBy: "score_desc",
    })

    await waitFor(() =>
      expect(screen.getByTestId("results-comparison-summary")).toHaveTextContent(
        "2 candidatos · Promedio: 74% · Mejor: 92% · Pendientes de revisión: 1",
      ),
    )
    expect(screen.getByTestId("results-comparison-chart")).toBeInTheDocument()
    expect(screen.getAllByTestId("results-comparison-row")).toHaveLength(2)
    expect(screen.queryByTestId("results-comparison-truncated")).not.toBeInTheDocument()
  })

  it("clears dependent selectors when the test changes", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() => expect(fetchComparison).toHaveBeenCalled())

    fireEvent.change(screen.getByTestId("results-comparison-test"), {
      target: { value: "" },
    })
    expect(screen.getByTestId("results-comparison-vacancy")).toHaveValue("")
    expect(screen.getByTestId("results-comparison-version")).toHaveValue("")
    await waitFor(() =>
      expect(screen.queryByTestId("results-comparison-summary")).not.toBeInTheDocument(),
    )
  })

  it("does not call the backend in manual mode without candidates", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() => expect(fetchComparison).toHaveBeenCalledTimes(1))
    fetchComparison.mockClear()

    fireEvent.click(screen.getByTestId("results-comparison-mode-manual"))
    await waitFor(() =>
      expect(
        screen.getByText("Elige al menos un candidato para comparar."),
      ).toBeInTheDocument(),
    )
    // Only the candidate picker may call (mode=all to list options), never a manual query.
    for (const [query] of fetchComparison.mock.calls) {
      expect(query.mode).not.toBe("manual")
    }
  })

  it("requires N >= 1 in top mode and sends top otherwise", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() => expect(fetchComparison).toHaveBeenCalledTimes(1))
    fetchComparison.mockClear()

    fireEvent.click(screen.getByTestId("results-comparison-mode-top"))
    fireEvent.change(screen.getByTestId("results-comparison-top"), {
      target: { value: "0" },
    })
    expect(screen.getByText("Ingresa un número entero mayor o igual a 1.")).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 450))
    expect(fetchComparison).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId("results-comparison-top-20"))
    await waitFor(() =>
      expect(fetchComparison).toHaveBeenCalledWith(
        expect.objectContaining({ mode: "top", top: 20 }),
      ),
    )
  })

  it("shows the truncated and other-version notices", async () => {
    fetchComparison.mockResolvedValue(
      comparison({ truncated: true, totalCount: 230, otherVersionCount: 3 }),
    )
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() =>
      expect(screen.getByTestId("results-comparison-truncated")).toHaveTextContent(
        "Mostrando 2 de 230 candidatos",
      ),
    )
    expect(screen.getByTestId("results-comparison-other-version")).toHaveTextContent(
      "3 candidatos hicieron otra versión de esta prueba.",
    )
  })

  it("handles an empty result and null summary values", async () => {
    fetchComparison.mockResolvedValue(
      comparison({
        items: [],
        totalCount: 0,
        summary: { count: 0, averagePercent: null, bestPercent: null, pendingReview: 0 },
      }),
    )
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() =>
      expect(screen.getByTestId("results-comparison-summary")).toHaveTextContent(
        "0 candidatos · Promedio: — · Mejor: —",
      ),
    )
    expect(screen.getByText("Ningún candidato ha enviado esta prueba.")).toBeInTheDocument()
    expect(screen.queryByTestId("results-comparison-chart")).not.toBeInTheDocument()
  })

  it("shows the backend message on a 400/404", async () => {
    fetchComparison.mockRejectedValue(
      Object.assign(new Error("x"), { status: 404, body: { message: "Vacante no encontrada" } }),
    )
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() =>
      expect(screen.getByText("Vacante no encontrada")).toBeInTheDocument(),
    )
  })

  it("sorts the table by column without touching the chart order", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() =>
      expect(screen.getAllByTestId("results-comparison-row")).toHaveLength(2),
    )
    fireEvent.click(screen.getByTestId("results-comparison-sort-candidateName"))
    fireEvent.click(screen.getByTestId("results-comparison-sort-candidateName"))
    const names = screen
      .getAllByTestId("results-comparison-row")
      .map((row) => row.querySelector("td")?.textContent)
    expect(names).toEqual(["Beto Ruiz", "Ana Perez"])
    const chartNames = screen
      .getByTestId("results-comparison-chart")
      .querySelectorAll("li")
    expect([...chartNames].map((n) => n.textContent)).toEqual(["Ana Perez", "Beto Ruiz"])
  })
})

// Spec docs/results-inline-integrity.md · CA-3, CA-6.
describe("PruebasResultsComparisonScreen · página del resultado y URL", () => {
  it("CA3_RowClick_NavigatesToResultPage", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() =>
      expect(screen.getAllByTestId("results-comparison-row")).toHaveLength(2),
    )
    const row = screen.getAllByTestId("results-comparison-row")[0]
    fireEvent.click(within(row).getByRole("button"))
    expect(nav.push).toHaveBeenCalledWith("/portal-pruebas/resultados/as1")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByTestId("results-detail-panel")).not.toBeInTheDocument()
  })

  it("CA6_SelectionWrittenToUrl", async () => {
    renderScreen(<PruebasResultsComparisonScreen />)
    await pickFilters()
    await waitFor(() => expect(fetchComparison).toHaveBeenCalled())
    const last = nav.replace.mock.calls.at(-1)?.[0] as string
    const url = new URL(last, "http://x.test")
    expect(url.pathname).toBe("/portal-pruebas/resultados")
    expect(url.searchParams.get("test")).toBe("test-1")
    expect(url.searchParams.get("vacancy")).toBe("vac-1")
    expect(url.searchParams.get("version")).toBe("ver-2")
  })

  it("CA6_SelectionRestoredFromUrl", async () => {
    nav.params = new URLSearchParams({ test: "test-1", vacancy: "vac-1", version: "ver-1" })
    renderScreen(<PruebasResultsComparisonScreen />)
    await waitFor(() => expect(fetchComparison).toHaveBeenCalled())
    expect(fetchComparison.mock.calls.at(-1)?.[0]).toMatchObject({ testVersionId: "ver-1" })
    expect(screen.getByTestId("results-comparison-test")).toHaveValue("test-1")
    expect(screen.getByTestId("results-comparison-vacancy")).toHaveValue("vac-1")
  })

  it("CA6_UnknownUrlValuesAreIgnored", async () => {
    nav.params = new URLSearchParams({ test: "nope", vacancy: "nope", version: "nope" })
    renderScreen(<PruebasResultsComparisonScreen />)
    await waitFor(() =>
      expect(screen.getByTestId("results-comparison-test")).not.toBeDisabled(),
    )
    expect(screen.getByTestId("results-comparison-test")).toHaveValue("")
    expect(fetchComparison).not.toHaveBeenCalled()
  })
})
