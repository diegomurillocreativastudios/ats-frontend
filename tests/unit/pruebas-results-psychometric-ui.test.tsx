import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasResultsComparisonScreen } from "@/components/pruebas/results/pruebas-results-comparison-screen"
import {
  buildPsychometricRespondentsPath,
  classifyPsychometricRespondentsError,
  normalizePsychometricRespondents,
  type PsychometricRespondents,
} from "@/lib/api/recruiter-assessments-results"
import esMessages from "@/messages/es.json"

const { listTests, listLinks, fetchComparison, fetchRespondents, fetchResult } =
  vi.hoisted(() => ({
    listTests: vi.fn(),
    listLinks: vi.fn(),
    fetchComparison: vi.fn(),
    fetchRespondents: vi.fn(),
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
  return {
    ...actual,
    fetchResultsComparison: fetchComparison,
    fetchPsychometricRespondents: fetchRespondents,
    fetchAssignmentResult: fetchResult,
  }
})
vi.mock("@/hooks/use-is-below-lg", () => ({ useIsBelowLg: () => false }))

function renderScreen() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasResultsComparisonScreen />
    </NextIntlClientProvider>,
  )
}

const respondents = (
  over: Partial<PsychometricRespondents> = {},
): PsychometricRespondents => ({
  testVersionId: "ver-1",
  versionNumber: 1,
  totalCount: 3,
  truncated: false,
  page: 1,
  pageSize: 20,
  items: [
    { candidateProfileId: "c1", applicationId: "a1", assignmentId: "as1", sessionId: "s1", candidateName: "Ana Pérez", attempts: 1, lastSubmittedAt: "2026-11-30T17:42:10Z", status: "scored", validityStatus: "caution", hasAiSummary: false, profileFit: null, integrityLevel: "medium" },
    { candidateProfileId: "c2", applicationId: "a2", assignmentId: "as2", sessionId: "s2", candidateName: "Luis Gómez", attempts: 2, lastSubmittedAt: "2026-11-29T10:05:00Z", status: "scored", validityStatus: "reliable", hasAiSummary: true, profileFit: null, integrityLevel: "low" },
    { candidateProfileId: "c3", applicationId: "a3", assignmentId: "as3", sessionId: "s3", candidateName: "Eva Ríos", attempts: 1, lastSubmittedAt: null, status: "pending_review", validityStatus: null, hasAiSummary: false, profileFit: null, integrityLevel: null },
  ],
  ...over,
})

async function pickPsychometric() {
  await waitFor(() =>
    expect(screen.getByTestId("results-comparison-test")).not.toBeDisabled(),
  )
  fireEvent.change(screen.getByTestId("results-comparison-test"), {
    target: { value: "test-psy" },
  })
  await waitFor(() =>
    expect(screen.getByTestId("results-comparison-vacancy")).not.toBeDisabled(),
  )
  fireEvent.change(screen.getByTestId("results-comparison-vacancy"), {
    target: { value: "vac-1" },
  })
}

beforeEach(() => {
  listTests.mockReset()
  listLinks.mockReset()
  fetchComparison.mockReset()
  fetchRespondents.mockReset()
  fetchResult.mockReset()
  listTests.mockResolvedValue([
    { id: "test-1", title: "Backend", kind: "technical", lifecycleStatus: "published", description: "", draftVersion: 0, createdAt: "" },
    { id: "test-psy", title: "IPIP", kind: "psychometric", lifecycleStatus: "published", description: "", draftVersion: 0, createdAt: "" },
  ])
  listLinks.mockResolvedValue([
    { id: "1", testVersionId: "ver-1", testId: "test-psy", testTitle: "IPIP", versionNumber: 1, vacancyId: "vac-1", vacancyTitle: "Dev", companyId: "c", companyName: "C", active: true, linkedAt: "2026-01-01" },
  ])
  fetchRespondents.mockResolvedValue(respondents())
  fetchResult.mockResolvedValue({ assignmentId: "as1", sessions: [] })
})

describe("psychometric results", () => {
  it("uses the psychometric endpoint, never the score comparison", async () => {
    renderScreen()
    await pickPsychometric()
    await waitFor(() => expect(fetchRespondents).toHaveBeenCalled())
    expect(fetchRespondents).toHaveBeenCalledWith(
      expect.objectContaining({
        vacancyId: "vac-1",
        testId: "test-psy",
        testVersionId: "ver-1",
        orderBy: "date_desc",
        page: 1,
      }),
    )
    expect(fetchComparison).not.toHaveBeenCalled()
  })

  it("shows the type pill, the respondent columns and no ranking UI", async () => {
    renderScreen()
    await pickPsychometric()
    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument()
    expect(screen.getAllByTestId("assessment-type-badge")[0]).toHaveTextContent("Psicométrica")
    for (const name of ["Candidato", "Intentos", "Último envío", "Estado", "Validez", "Resumen IA"]) {
      expect(screen.getByRole("columnheader", { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole("columnheader", { name: /Mejor %|Puntaje/ })).not.toBeInTheDocument()
    expect(screen.queryByTestId("results-comparison-chart")).not.toBeInTheDocument()
    expect(screen.queryByTestId("results-comparison-mode-top")).not.toBeInTheDocument()
    // No score ordering.
    const options = screen.getAllByRole("option").map((o) => o.textContent)
    expect(options).not.toContain("Mayor puntaje")
    expect(screen.getByRole("option", { name: "Último envío (más reciente)" })).toBeInTheDocument()
  })

  it("renders validity chips (neutral/orange/none) and the AI summary column", async () => {
    renderScreen()
    await pickPsychometric()
    await screen.findByText("Ana Pérez")
    const chips = screen.getAllByTestId("psychometric-validity-chip")
    expect(chips.map((c) => c.getAttribute("data-validity"))).toEqual(["caution", "reliable"])
    expect(chips[0]).toHaveTextContent("Con cautela")
    expect(chips[0].className).toContain("orange")
    expect(chips[1]).toHaveTextContent("Confiable")
    expect(chips.map((c) => c.className).join(" ")).not.toMatch(/red|green|emerald/)
    expect(screen.getByText("Generado")).toBeInTheDocument()
    expect(screen.getByText("En revisión")).toBeInTheDocument()
    expect(screen.getByTestId("psychometric-count")).toHaveTextContent("3 candidatos")
  })

  it("opens the detail with the assignmentId of the clicked row", async () => {
    renderScreen()
    await pickPsychometric()
    fireEvent.click(await screen.findByRole("button", { name: "Luis Gómez" }))
    await waitFor(() => expect(fetchResult).toHaveBeenCalledWith("as2"))
  })

  // Spec docs/results-inline-integrity.md · CA-9.
  it("CA9_PsychometricRow_OpensInlinePanel_NoDialog", async () => {
    Element.prototype.scrollIntoView = vi.fn()
    renderScreen()
    await pickPsychometric()
    fireEvent.click(await screen.findByRole("button", { name: "Luis Gómez" }))
    const panel = await screen.findByTestId("results-detail-panel")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    const heading = within(panel).getByRole("heading", { name: "Resultado de Luis Gómez" })
    await waitFor(() => expect(heading).toHaveFocus())
    const before = fetchRespondents.mock.calls.length
    fireEvent.click(within(panel).getByRole("button", { name: "Cerrar" }))
    expect(screen.queryByTestId("results-detail-panel")).not.toBeInTheDocument()
    await waitFor(() => expect(fetchRespondents.mock.calls.length).toBeGreaterThan(before))
  })

  it("explains a pre-interpretation result instead of an empty card", async () => {
    fetchResult.mockResolvedValue({
      assignmentId: "as1",
      sessions: [
        { sessionId: "s1", attemptNumber: 1, scoringStatus: "scored", rawScore: null, maxScore: null, normalizedScore: null, openAnswers: [], interpretation: null, aiSummary: null },
      ],
    })
    renderScreen()
    await pickPsychometric()
    fireEvent.click(await screen.findByRole("button", { name: "Ana Pérez" }))
    expect(await screen.findByTestId("results-comparison-legacy-note")).toHaveTextContent(
      "Este resultado no incluye interpretación",
    )
    expect(screen.queryByTestId("psychometric-generate")).not.toBeInTheDocument()
  })

  it("only shows open answers: no grading inputs, pending ones link to Review", async () => {
    fetchResult.mockResolvedValue({
      assignmentId: "as1",
      sessions: [
        {
          sessionId: "sess-9",
          attemptNumber: 1,
          scoringStatus: "pending_review",
          rawScore: null,
          maxScore: null,
          normalizedScore: null,
          openAnswers: [
            { answerId: "a1", prompt: "Pregunta uno", text: "Respuesta uno", maxPoints: 5, manualPoints: null, reviewed: false },
            { answerId: "a2", prompt: "Pregunta dos", text: "Respuesta dos", maxPoints: 5, manualPoints: 4, reviewed: true },
          ],
          interpretation: null,
          aiSummary: null,
        },
      ],
    })
    renderScreen()
    await pickPsychometric()
    fireEvent.click(await screen.findByRole("button", { name: "Ana Pérez" }))
    expect(await screen.findByText("Respuesta uno")).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Calificar|Actualizar/ })).not.toBeInTheDocument()
    const link = screen.getByTestId("results-comparison-go-review")
    expect(link).toHaveAttribute("href", "/portal-pruebas/revision/sess-9")
    expect(screen.getAllByTestId("results-comparison-go-review")).toHaveLength(1)
    expect(screen.getByTestId("results-comparison-answer-points")).toHaveTextContent("Puntos otorgados: 4 / 5")
  })

  it("refetches when the order changes and goes back to page 1", async () => {
    renderScreen()
    await pickPsychometric()
    await screen.findByText("Ana Pérez")
    fireEvent.change(screen.getByLabelText("Ordenar por"), { target: { value: "name_asc" } })
    await waitFor(() =>
      expect(fetchRespondents).toHaveBeenLastCalledWith(
        expect.objectContaining({ orderBy: "name_asc", page: 1 }),
      ),
    )
  })

  it("shows the empty state and a status-based error", async () => {
    fetchRespondents.mockResolvedValueOnce(respondents({ totalCount: 0, items: [] }))
    renderScreen()
    await pickPsychometric()
    expect(await screen.findByText("Ningún candidato ha enviado esta prueba.")).toBeInTheDocument()
  })

  it("maps a 404 to our own text, not the English backend message", async () => {
    fetchRespondents.mockRejectedValue(Object.assign(new Error("x"), { status: 404, body: { message: "English" } }))
    renderScreen()
    await pickPsychometric()
    expect(await screen.findByText("No se encontró la prueba para esta vacante.")).toBeInTheDocument()
    expect(screen.queryByText("English")).not.toBeInTheDocument()
  })
})

describe("psychometric respondents client", () => {
  it("builds the path with only the allowed params", () => {
    expect(
      buildPsychometricRespondentsPath({
        vacancyId: "V",
        testId: "T",
        testVersionId: "TV",
        orderBy: "name_asc",
        search: " Ana ",
        page: 2,
        pageSize: 20,
      }),
    ).toBe(
      "/api/recruiter/assessments/results/psychometric?vacancyId=V&testId=T&testVersionId=TV&orderBy=name_asc&search=Ana&page=2&pageSize=20",
    )
  })

  it("normalizes items, keeping null validity and dropping malformed rows", () => {
    const result = normalizePsychometricRespondents({
      totalCount: 2,
      items: [
        { candidateProfileId: "c", assignmentId: "a", candidateName: "X", attempts: 1, status: "pending_review", validityStatus: null, hasAiSummary: true, profileFit: null },
        { foo: 1 },
      ],
    })
    expect(result?.items).toHaveLength(1)
    expect(result?.items[0]).toMatchObject({ validityStatus: null, status: "pending_review", hasAiSummary: true })
  })

  it("classifies errors by status", () => {
    expect(classifyPsychometricRespondentsError({ status: 400 })).toBe("invalid_order")
    expect(classifyPsychometricRespondentsError({ status: 404 })).toBe("not_found")
    expect(classifyPsychometricRespondentsError({ status: 500 })).toBe("generic")
  })
})
