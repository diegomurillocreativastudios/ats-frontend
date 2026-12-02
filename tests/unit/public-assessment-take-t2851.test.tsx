import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { PublicAssessmentTake } from "@/components/candidato/assessments/public-assessment-take"
import * as api from "@/lib/api/public-assessment-take"
import esMessages from "@/messages/es.json"

// T2851 — docs/t2851-take-ui.md (ruta por enlace)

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

const q = (id: string, sortOrder: number, sectionKey: string, sectionTitle: string, prompt: string) => ({
  versionQuestionId: id,
  sortOrder,
  type: "SingleChoice",
  prompt,
  sectionKey,
  sectionTitle,
  options: [
    { optionId: `${id}a`, label: `${prompt} A`, value: "", sortOrder: 1 },
    { optionId: `${id}b`, label: `${prompt} B`, value: "", sortOrder: 2 },
  ],
})

const twoSections = [
  q("q1", 1, "logic", "Lógica", "Primera"),
  q("q2", 2, "logic", "Lógica", "Segunda"),
  q("q3", 3, "people", "Personas", "Tercera"),
]

const take = (over: Record<string, unknown> = {}) =>
  api.normalizePublicTake({
    assignmentId: "as1",
    title: "Prueba mixta",
    instructions: "Lee bien",
    durationMinutes: 30,
    expiresAtUtc: "2026-12-10T22:22:47Z",
    serverNowUtc: new Date().toISOString(),
    assignmentStatus: "Pending",
    sessionStatus: null,
    deadlineAtUtc: null,
    canAnswer: true,
    questions: twoSections,
    answers: [],
    ...over,
  })!

const resumed = (answers: Array<{ versionQuestionId: string; answerJson: string }>, over: Record<string, unknown> = {}) =>
  take({
    assignmentStatus: "InProgress",
    sessionStatus: "InProgress",
    deadlineAtUtc: new Date(Date.now() + 20 * 60_000).toISOString(),
    remainingSeconds: 1200,
    answers: answers.map((a) => ({ ...a, savedAtUtc: new Date().toISOString() })),
    ...over,
  })

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <PublicAssessmentTake token="tok" />
    </NextIntlClientProvider>,
  )
}

const apiError = (status: number, code: string) => Object.assign(new Error("x"), { status, body: { code } })

async function start() {
  renderTake()
  fireEvent.click(await screen.findByRole("button", { name: /comenzar|continuar/i }))
}

function beforeUnloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe("PublicAssessmentTake · T2851", () => {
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

  it("T2851_CA1_LinkLikert_UsesScaleComponent_WritesOptionId", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      take({
        questions: [
          {
            versionQuestionId: "lk",
            sortOrder: 1,
            type: "Likert",
            prompt: "Me gusta el orden",
            sectionKey: "default",
            sectionTitle: "General",
            options: [
              { optionId: "l3", label: "De acuerdo", value: "", sortOrder: 3 },
              { optionId: "l1", label: "En desacuerdo", value: "", sortOrder: 1 },
              { optionId: "l2", label: "Neutral", value: "", sortOrder: 2 },
            ],
          },
        ],
      }),
    )
    await start()
    const radios = await screen.findAllByRole("radio")
    expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(["En desacuerdo", "Neutral", "De acuerdo"])
    fireEvent.click(screen.getByRole("radio", { name: "Neutral" }))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    await waitFor(() => expect(api.savePublicTakeAnswer).toHaveBeenCalledWith("tok", "lk", "likert", "l2"))
  })

  it("T2851_CA4_Welcome_ListsSections_WithCounts", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    renderTake()
    expect(await screen.findByText(/Lógica · 2 preguntas/)).toBeTruthy()
    expect(screen.getByText(/Personas · 1 pregunta/)).toBeTruthy()
  })

  it("T2851_CA4_Taking_ShowsSectionProgressAndAnsweredTotal", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(resumed([{ versionQuestionId: "q1", answerJson: '{"optionId":"q1a"}' }]))
    await start()
    // Resumes on the first unanswered (q2): second question of "Lógica".
    expect(await screen.findByText("Lógica · Pregunta 2 de 2")).toBeTruthy()
    expect(screen.getByText("Respondidas 1 de 3")).toBeTruthy()
  })

  it("T2851_CA4_SingleSection_HidesSectionName", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      take({ questions: [q("q1", 1, "default", "General", "Única")] }),
    )
    await start()
    expect(await screen.findByText("Única")).toBeTruthy()
    expect(screen.queryByText(/General/)).toBeNull()
    expect(screen.getByText("Respondidas 0 de 1")).toBeTruthy()
  })

  it("T2851_CA4_NoQuestions_ShowsMessage_WithoutStart", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [] }))
    renderTake()
    expect(await screen.findByText(/no tiene preguntas disponibles/i)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /comenzar|continuar/i })).toBeNull()
  })

  it("T2851_CA5_Next_AdvancesWithoutAnswer", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    await start()
    expect(await screen.findByText("Primera")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(await screen.findByText("Segunda")).toBeTruthy()
    expect(api.savePublicTakeAnswer).not.toHaveBeenCalled()
  })

  it("T2851_CA5_Confirm_ShowsUnansweredCount", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed([
        { versionQuestionId: "q1", answerJson: '{"optionId":"q1a"}' },
        { versionQuestionId: "q2", answerJson: '{"optionId":"q2a"}' },
      ]),
    )
    await start()
    expect(await screen.findByText("Tercera")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    expect(await screen.findByText("Te faltan 1 de 3 preguntas.")).toBeTruthy()
  })

  it("T2851_CA5_MultipleClearAll_KeepsConfirmedAnswer", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed(
        [{ versionQuestionId: "m1", answerJson: '{"optionIds":["ma"]}' }],
        {
          questions: [
            {
              versionQuestionId: "m1",
              sortOrder: 1,
              type: "MultipleChoice",
              prompt: "Varias",
              options: [
                { optionId: "ma", label: "Alfa", value: "", sortOrder: 1 },
                { optionId: "mb", label: "Beta", value: "", sortOrder: 2 },
              ],
            },
            q("q2", 2, "default", "General", "Segunda"),
          ],
        },
      ),
    )
    await start()
    // All answered except q2 → resumes on q2; go back to m1.
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))
    fireEvent.click(await screen.findByLabelText("Alfa"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(await screen.findByText(/tu última respuesta guardada se mantiene/i)).toBeTruthy()
    expect(api.savePublicTakeAnswer).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    expect(((await screen.findByLabelText("Alfa")) as HTMLInputElement).checked).toBe(true)
  })

  it("T2851_CA6_UnansweredRequired_ShowsMessage_GoesToFirstUnanswered", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed([
        { versionQuestionId: "q1", answerJson: '{"optionId":"q1a"}' },
        { versionQuestionId: "q3", answerJson: '{"optionId":"q3a"}' },
      ]),
    )
    vi.mocked(api.submitPublicTake).mockRejectedValue(apiError(422, "unanswered_required"))
    await start()
    expect(await screen.findByText("Segunda")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))
    expect(await screen.findByText(/responde todas las preguntas para enviar/i)).toBeTruthy()
    expect(screen.getByText("Segunda")).toBeTruthy()
  })

  it("T2851_CA7_BeforeUnload_Prevented_WhenChangeNotConfirmed", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    await start()
    fireEvent.click(await screen.findByLabelText("Primera A"))
    expect(beforeUnloadPrevented()).toBe(true)
  })

  it("T2851_CA7_BeforeUnload_Prevented_WhilePutInFlight", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    let resolvePut: () => void = () => {}
    vi.mocked(api.savePublicTakeAnswer).mockImplementation(
      () => new Promise<void>((resolve) => { resolvePut = resolve }),
    )
    await start()
    fireEvent.click(await screen.findByLabelText("Primera A"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(beforeUnloadPrevented()).toBe(true)
    await act(async () => resolvePut())
    expect(beforeUnloadPrevented()).toBe(false)
  })

  it("T2851_CA7_BeforeUnload_NotPrevented_WhenAllConfirmed_OrSubmitted", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [q("q1", 1, "default", "General", "Única")] }))
    await start()
    expect(beforeUnloadPrevented()).toBe(false)
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))
    expect(await screen.findByText(/recibimos tus respuestas/i)).toBeTruthy()
    expect(beforeUnloadPrevented()).toBe(false)
  })

  // Cambiado por T2853 CA-3: un fallo de guardado ya no bloquea; la respuesta queda en la cola.
  it("T2851_CA8_SaveFails_KeepsValue_NavigatesAndKeepsPending_T2853CA3", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValueOnce(apiError(500, "unknown"))
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(await screen.findByText("Segunda")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    await waitFor(() => expect((screen.getByLabelText("Primera B") as HTMLInputElement).checked).toBe(true))
  })

  it("T2851_CA9_TimerThreshold_AnnouncedOnce_NotLiveEverySecond", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(api.getPublicTake).mockResolvedValue(resumed([], { remainingSeconds: 5 * 60 + 2 }))
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + (5 * 60 + 2) * 1000).toISOString(),
      status: "InProgress",
      remainingSeconds: 5 * 60 + 2,
    } as Awaited<ReturnType<typeof api.startPublicTake>>)
    await start()
    await screen.findByText("Primera")
    // T2853 CA-12 añade la región del autoguardado; la del temporizador sigue siendo única.
    const timerLive = '[aria-live]:not([data-testid="autosave-live"])'
    const live = document.querySelectorAll(timerLive)
    expect(live).toHaveLength(1)
    expect(live[0].textContent).toBe("")
    await act(async () => { vi.advanceTimersByTime(4000) })
    expect(live[0].textContent).toBe("Quedan 5 minutos")
    await act(async () => { vi.advanceTimersByTime(5000) })
    expect(document.querySelectorAll(timerLive)).toHaveLength(1)
    expect(live[0].textContent).toBe("Quedan 5 minutos")
  })

  // T2853: un 500 se reintenta sin error en la pregunta; el error de pregunta es ahora el rechazo (CA-8).
  it("T2851_CA9_Error_LinkedByAriaDescribedBy", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValueOnce(apiError(400, "answer_invalid"))
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))
    const alert = await screen.findByRole("alert")
    expect(alert.id).toBeTruthy()
    expect(screen.getByRole("radiogroup").getAttribute("aria-describedby")).toContain(alert.id)
  })

  it("T2851_CA9_QuestionChange_MovesFocusToPrompt", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    await start()
    await screen.findByText("Primera")
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    const prompt = await screen.findByText("Segunda")
    await waitFor(() => expect(document.activeElement).toBe(prompt))
  })

  it("T2851_CA11_DoubleClickConfirm_SingleSubmit", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [q("q1", 1, "default", "General", "Única")] }))
    vi.mocked(api.submitPublicTake).mockImplementation(() => new Promise(() => {}))
    await start()
    fireEvent.click(await screen.findByRole("button", { name: /finalizar/i }))
    const confirm = await screen.findByRole("button", { name: /enviar respuestas/i })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(api.submitPublicTake).toHaveBeenCalledTimes(1))
  })

  it("T2851_CA11_TimeUpWithConfirmOpen_ShowsTimeUp", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(api.getPublicTake).mockResolvedValue(
      resumed([], { remainingSeconds: 3, questions: [q("q1", 1, "default", "General", "Única")] }),
    )
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 3000).toISOString(),
      status: "InProgress",
      remainingSeconds: 3,
    } as Awaited<ReturnType<typeof api.startPublicTake>>)
    await start()
    fireEvent.click(await screen.findByRole("button", { name: /finalizar/i }))
    await screen.findByRole("button", { name: /enviar respuestas/i })
    await act(async () => { vi.advanceTimersByTime(4000) })
    expect(await screen.findByText(/se acabó el tiempo/i)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /enviar respuestas/i })).toBeNull()
  })

  it("T2851_CA11_Done_NoScore_NoWayBack", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take({ questions: [q("q1", 1, "default", "General", "Única")] }))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))
    expect(await screen.findByText(/recibimos tus respuestas/i)).toBeTruthy()
    expect(screen.queryByText(/puntaje|puntos|%/i)).toBeNull()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
