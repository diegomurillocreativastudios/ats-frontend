import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { PublicAssessmentTake } from "@/components/candidato/assessments/public-assessment-take"
import * as api from "@/lib/api/public-assessment-take"
import esMessages from "@/messages/es.json"

// T2853 — docs/t2853-autosave.md (ruta por enlace)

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

const q = (id: string, sortOrder: number, prompt: string) => ({
  versionQuestionId: id,
  sortOrder,
  type: "SingleChoice",
  prompt,
  sectionKey: "default",
  sectionTitle: "General",
  options: [
    { optionId: `${id}a`, label: `${prompt} A`, value: "", sortOrder: 1 },
    { optionId: `${id}b`, label: `${prompt} B`, value: "", sortOrder: 2 },
  ],
})

const take = (over: Record<string, unknown> = {}) =>
  api.normalizePublicTake({
    assignmentId: "as1",
    title: "Prueba",
    instructions: "Lee bien",
    durationMinutes: 30,
    expiresAtUtc: "2026-12-10T22:22:47Z",
    serverNowUtc: new Date().toISOString(),
    assignmentStatus: "Pending",
    sessionStatus: null,
    deadlineAtUtc: null,
    canAnswer: true,
    questions: [q("q1", 1, "Primera"), q("q2", 2, "Segunda")],
    answers: [],
    ...over,
  })!

const resumed = (
  answers: Array<{ versionQuestionId: string; answerJson: string }>,
  remainingSeconds = 1200,
  over: Record<string, unknown> = {},
) =>
  take({
    assignmentStatus: "InProgress",
    sessionStatus: "InProgress",
    deadlineAtUtc: new Date(Date.now() + remainingSeconds * 1000).toISOString(),
    remainingSeconds,
    answers: answers.map((a) => ({ ...a, savedAtUtc: new Date().toISOString() })),
    ...over,
  })

const apiError = (status: number, code?: string) =>
  Object.assign(new Error("x"), { status, body: code ? { code } : {} })
const networkError = () => new TypeError("Failed to fetch")
const autosave = esMessages.AssessmentTake.autosave

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <PublicAssessmentTake token="tok" />
    </NextIntlClientProvider>,
  )
}

async function start() {
  renderTake()
  fireEvent.click(await screen.findByRole("button", { name: /comenzar|continuar/i }))
}

function beforeUnloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe("PublicAssessmentTake · T2853", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 30 * 60_000).toISOString(),
      status: "InProgress",
    })
    vi.mocked(api.savePublicTakeAnswer).mockResolvedValue(undefined)
    vi.mocked(api.submitPublicTake).mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("CA3_NavigatesEvenWhenSaveFailsByNetwork", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValue(networkError())
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

    expect(await screen.findByText("Segunda")).toBeTruthy()
    expect(api.savePublicTakeAnswer).toHaveBeenCalledWith("tok", "q1", "single_choice", "q1b")
    expect(screen.getAllByText(autosave.offlinePending).length).toBeGreaterThan(0)
  })

  it("CA8_ClosingCodeClosesWithoutRetry", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValue(apiError(410, "assessment_expired"))
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

    expect(await screen.findByText(/venci/i)).toBeTruthy()
    expect(api.savePublicTakeAnswer).toHaveBeenCalledTimes(1)
  })

  it("CA8_RejectedAnswerRevertsAndOthersContinue", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed([{ versionQuestionId: "q1", answerJson: '{"optionId":"q1a"}' }]),
    )
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValueOnce(apiError(400, "answer_invalid"))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /continuar/i }))
    // Reanuda en la primera sin responder (q2); vuelve a q1 para cambiarla.
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))

    await waitFor(() => expect((screen.getByLabelText("Primera A") as HTMLInputElement).checked).toBe(true))
    expect(screen.getByText(autosave.answerRejected)).toBeTruthy()
  })

  it("CA9_SubmitBlockedWhenFlushLeavesPending", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [q("q1", 1, "Única")] }))
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValue(apiError(503))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))

    expect(await screen.findByText(autosave.submitBlocked)).toBeTruthy()
    expect(api.submitPublicTake).not.toHaveBeenCalled()
  })

  it("CA9_SubmitsWhenEverythingIsConfirmed", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [q("q1", 1, "Única")] }))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))

    expect(await screen.findByText(/recibimos tus respuestas/i)).toBeTruthy()
    expect(api.submitPublicTake).toHaveBeenCalledTimes(1)
  })

  it("CA10_FlushesBeforeDeadline", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(api.getPublicTake).mockResolvedValue(resumed([], 7))
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 7000).toISOString(),
      status: "InProgress",
      remainingSeconds: 7,
    } as Awaited<ReturnType<typeof api.startPublicTake>>)
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /continuar/i }))
    fireEvent.click(await screen.findByLabelText("Primera A"))
    expect(api.savePublicTakeAnswer).not.toHaveBeenCalled()

    // Antes de que venza la pausa de 1,5 s ya faltan menos de 5 s: se vacía la cola.
    await act(async () => {
      vi.advanceTimersByTime(2100)
    })
    await waitFor(() => expect(api.savePublicTakeAnswer).toHaveBeenCalled())
  })

  it("CA11_BeforeUnloadActiveWhilePending", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValue(networkError())
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    await screen.findByText("Segunda")

    // Ya no hay cambios en pantalla, pero q1 sigue sin confirmar en la cola.
    expect(beforeUnloadPrevented()).toBe(true)
  })

  it("CA13_ReloadRestoresConfirmedAndServerTime", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed([{ versionQuestionId: "q1", answerJson: '{"optionId":"q1b"}' }], 600),
    )
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /continuar/i }))

    expect(await screen.findByText("Segunda")).toBeTruthy()
    expect(api.startPublicTake).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    await waitFor(() => expect((screen.getByLabelText("Primera B") as HTMLInputElement).checked).toBe(true))
  })
})
