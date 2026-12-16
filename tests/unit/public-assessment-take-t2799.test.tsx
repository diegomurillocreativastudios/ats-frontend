import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { PublicAssessmentTake } from "@/components/candidato/assessments/public-assessment-take"
import * as api from "@/lib/api/public-assessment-take"
import esMessages from "@/messages/es.json"

vi.mock("@/lib/api/public-assessment-take", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/public-assessment-take")>()
  return {
    ...actual,
    getPublicTake: vi.fn(),
    startPublicTake: vi.fn(),
    savePublicTakeAnswer: vi.fn(),
    submitPublicTake: vi.fn(),
  }
})

const question = (id: string, prompt: string) => ({
  versionQuestionId: id,
  sortOrder: id === "q1" ? 1 : 2,
  type: "SingleChoice",
  prompt,
  options: [
    { optionId: `${id}a`, label: `${prompt} A`, value: "1", sortOrder: 1 },
    { optionId: `${id}b`, label: `${prompt} B`, value: "2", sortOrder: 2 },
  ],
})

const take = (over: Record<string, unknown> = {}) =>
  api.normalizePublicTake({
    assignmentId: "as1",
    title: "Prueba SQL",
    instructions: "Lee bien",
    durationMinutes: 30,
    expiresAtUtc: "2026-12-10T22:22:47Z",
    serverNowUtc: new Date().toISOString(),
    assignmentStatus: "InProgress",
    sessionStatus: "Submitted",
    deadlineAtUtc: null,
    canAnswer: false,
    questions: [question("q1", "Primera"), question("q2", "Segunda")],
    answers: [{ versionQuestionId: "q1", answerJson: '{"optionId":"q1a"}', isLocked: true }],
    canResume: true,
    isResumed: false,
    ...over,
  })!

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <PublicAssessmentTake token="tok" />
    </NextIntlClientProvider>,
  )
}

describe("PublicAssessmentTake T2799: retomar", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ token: "csrf" }), { status: 202, headers: { "content-type": "application/json" } }),
    )
    vi.stubGlobal("fetch", fetchMock)
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 10 * 60_000).toISOString(),
      status: "InProgress",
    })
    vi.mocked(api.savePublicTakeAnswer).mockResolvedValue(undefined)
    vi.mocked(api.submitPublicTake).mockResolvedValue(undefined)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("con canResume muestra el aviso y Continuar en vez de una pantalla final", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    renderTake()
    expect(await screen.findByText(/Tu prueba se interrumpió por tiempo/)).toBeInTheDocument()
    expect(screen.getByText(/las que ya respondiste no se pueden cambiar/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument()
    expect(screen.queryByText(/Ya completaste esta prueba/)).not.toBeInTheDocument()
  })

  it("Continuar llama al start, recarga la toma y salta la pregunta bloqueada", async () => {
    vi.mocked(api.getPublicTake)
      .mockResolvedValueOnce(take())
      .mockResolvedValueOnce(take({ canResume: false, isResumed: true, sessionStatus: "InProgress" }))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }))
    // La primera pregunta sin responder es la 2; la 1 cuenta como respondida y se salta.
    expect(await screen.findByText("Segunda")).toBeInTheDocument()
    expect(api.startPublicTake).toHaveBeenCalledWith("tok", null, null)
    expect(api.getPublicTake).toHaveBeenCalledTimes(2)
    expect(screen.getByText("Respondidas 1 de 2")).toBeInTheDocument()
  })

  it("la pregunta bloqueada se ve en solo lectura con su etiqueta", async () => {
    vi.mocked(api.getPublicTake)
      .mockResolvedValueOnce(take())
      .mockResolvedValueOnce(take({ canResume: false, isResumed: true, sessionStatus: "InProgress" }))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }))
    await screen.findByText("Segunda")
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    expect(await screen.findByText("Primera")).toBeInTheDocument()
    expect(screen.getByText("Respondida antes de la interrupción")).toBeInTheDocument()
    expect(screen.getByLabelText("Primera A")).toBeChecked()
    expect(screen.getByLabelText("Primera A")).toBeDisabled()
    expect(screen.getByLabelText("Primera B")).toBeDisabled()
  })

  it("nunca muestra nada de integridad al candidato", async () => {
    vi.mocked(api.getPublicTake)
      .mockResolvedValueOnce(take())
      .mockResolvedValueOnce(take({ canResume: false, isResumed: true, sessionStatus: "InProgress" }))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }))
    await screen.findByText("Segunda")
    expect(screen.queryByText(/integridad/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/riesgo/i)).not.toBeInTheDocument()
  })

  it("antes de enviar vacía la cola de señales con question_viewed de la pregunta actual", async () => {
    vi.mocked(api.getPublicTake)
      .mockResolvedValueOnce(take())
      .mockResolvedValueOnce(take({ canResume: false, isResumed: true, sessionStatus: "InProgress" }))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: "Continuar" }))
    await screen.findByText("Segunda")
    fireEvent.click(screen.getByLabelText("Segunda A"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))
    await waitFor(() => expect(api.submitPublicTake).toHaveBeenCalledWith("tok"))
    const integrityCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith("/api/assessments/take/tok/integrity-events"),
    )
    expect(integrityCall).toBeTruthy()
    const body = JSON.parse(String((integrityCall![1] as RequestInit).body)) as {
      events: { type: string; versionQuestionId?: string; durationMs?: number }[]
    }
    const viewed = body.events.find((e) => e.type === "question_viewed")
    expect(viewed).toMatchObject({ versionQuestionId: "q2" })
    expect(typeof viewed?.durationMs).toBe("number")
    // Nunca se envía el contenido de lo respondido o copiado.
    expect(JSON.stringify(body)).not.toContain("Segunda A")
  })
})
