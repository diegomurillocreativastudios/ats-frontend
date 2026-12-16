import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { CandidateAssessmentTake } from "@/components/candidato/assessments/candidate-assessment-take"
import {
  normalizeCandidateAssessmentSession,
  normalizeCandidateAssessmentTakePayload,
} from "@/lib/api/candidate-assessments"
import esMessages from "@/messages/es.json"

// T2851 — docs/t2851-take-ui.md (ruta del portal)

const getMyAssessmentTake = vi.fn()
const startSession = vi.fn()
const saveAnswers = vi.fn()
const submitSession = vi.fn()

vi.mock("@/lib/api/candidate-assessments", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/candidate-assessments")>(
    "@/lib/api/candidate-assessments",
  )
  return {
    ...actual,
    getMyAssessmentTake: (...args: unknown[]) => getMyAssessmentTake(...args),
    startOrResumeMyAssessmentSession: (...args: unknown[]) => startSession(...args),
    saveMyAssessmentSessionAnswers: (...args: unknown[]) => saveAnswers(...args),
    submitMyAssessmentSession: (...args: unknown[]) => submitSession(...args),
  }
})

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}))

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock("@/components/branding/ProductBrand", () => ({ default: () => <span /> }))

const choice = (id: string, prompt: string, sectionKey = "logic", sectionTitle = "Lógica") => ({
  id,
  kind: "single_choice",
  prompt,
  sectionKey,
  sectionTitle,
  options: [
    { id: `${id}a`, label: `${prompt} A` },
    { id: `${id}b`, label: `${prompt} B` },
  ],
})

const defaultQuestions = [
  choice("q1", "Primera"),
  choice("q2", "Segunda"),
  choice("q3", "Tercera", "people", "Personas"),
]

function rawSession(answers: Array<{ questionId: string; value: unknown }> = [], remainingSeconds = 1200) {
  return {
    id: "s1",
    assignmentId: "as1",
    attemptNumber: 1,
    startedAt: new Date().toISOString(),
    deadlineAt: new Date(Date.now() + remainingSeconds * 1000).toISOString(),
    status: "in_progress",
    answers,
    serverNowUtc: new Date().toISOString(),
    remainingSeconds,
  }
}

function payload(session: Record<string, unknown> | null, questions: unknown[] = defaultQuestions) {
  return normalizeCandidateAssessmentTakePayload({
    assignment: {
      id: "as1",
      vacancyId: "v1",
      vacancyTitle: "Backend",
      testTitle: "Prueba mixta",
      status: session ? "in_progress" : "pending",
      expiresAt: "2026-12-10T00:00:00Z",
      instructions: "Lee bien",
      durationMinutes: 30,
    },
    questions,
    session,
  })
}

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <CandidateAssessmentTake assignmentId="as1" />
    </NextIntlClientProvider>,
  )
}

async function start() {
  renderTake()
  fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
}

const apiError = (status: number, code: string) =>
  Object.assign(new Error("x"), { status, body: { code, message: "backend text" } })

function beforeUnloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe("CandidateAssessmentTake · T2851", () => {
  beforeEach(() => {
    getMyAssessmentTake.mockReset()
    startSession.mockReset().mockResolvedValue(normalizeCandidateAssessmentSession(rawSession()))
    saveAnswers.mockReset().mockImplementation(async (_id: string, rows: Array<{ questionId: string; value: unknown }>) =>
      normalizeCandidateAssessmentSession(rawSession(rows)),
    )
    submitSession.mockReset().mockResolvedValue({ sessionId: "s1", sessionStatus: "submitted", assignmentStatus: "completed" })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("T2851_CA3_PortalTrueFalse_ShowsStoredLabels_WritesWireValue", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(null, [
        {
          id: "tf",
          kind: "true_false",
          prompt: "La Tierra es redonda",
          options: [
            { id: "t", label: "Cierto", wireValue: true },
            { id: "f", label: "Falso", wireValue: false },
          ],
        },
      ]),
    )
    await start()
    fireEvent.click(await screen.findByRole("radio", { name: "Falso" }))
    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }))
    await waitFor(() => expect(saveAnswers).toHaveBeenCalledWith("s1", [{ questionId: "tf", value: false }]))
  })

  it("T2851_CA1_PortalLikert_WritesScaleValue", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(null, [
        {
          id: "lk",
          kind: "likert",
          prompt: "Me gusta el orden",
          scaleMin: 0,
          scaleMax: 2,
          options: [
            { id: "a", label: "Nada", scaleValue: 0 },
            { id: "b", label: "Algo", scaleValue: 1 },
            { id: "c", label: "Mucho", scaleValue: 2 },
          ],
        },
      ]),
    )
    await start()
    expect(await screen.findAllByRole("radio")).toHaveLength(3)
    fireEvent.click(screen.getByRole("radio", { name: "Mucho" }))
    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }))
    await waitFor(() => expect(saveAnswers).toHaveBeenCalledWith("s1", [{ questionId: "lk", value: 2 }]))
  })

  it("T2851_CA4_Welcome_ListsSections_WithCounts", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    renderTake()
    expect(await screen.findByText(/Lógica · 2 preguntas/)).toBeTruthy()
    expect(screen.getByText(/Personas · 1 pregunta/)).toBeTruthy()
  })

  it("T2851_CA4_Taking_ShowsSectionProgressAndAnsweredTotal", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(rawSession([{ questionId: "q1", value: "q1a" }])))
    await start()
    expect(await screen.findByText("Lógica · Pregunta 2 de 2")).toBeTruthy()
    expect(screen.getByText("Respondidas 1 de 3")).toBeTruthy()
  })

  it("T2851_CA4_NoQuestions_ShowsMessage_WithoutStart", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null, []))
    renderTake()
    expect(await screen.findByText(/no tiene preguntas disponibles/i)).toBeTruthy()
    expect(screen.queryByTestId("candidate-assessment-start")).toBeNull()
  })

  it("T2851_CA5_Next_AdvancesWithoutAnswer", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    await start()
    expect(await screen.findByText("Primera")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(await screen.findByText("Segunda")).toBeTruthy()
  })

  it("T2851_CA5_PortalResume_OpensFirstUnanswered", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(rawSession([{ questionId: "q1", value: "q1a" }, { questionId: "q2", value: "q2b" }])),
    )
    await start()
    expect(await screen.findByText("Tercera")).toBeTruthy()
  })

  it("T2851_CA5_Confirm_ShowsUnansweredCount", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(rawSession([{ questionId: "q1", value: "q1a" }])))
    await start()
    fireEvent.click(await screen.findByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar evaluación/i }))
    expect(await screen.findByText("Te faltan 2 de 3 preguntas.")).toBeTruthy()
  })

  it("T2851_CA6_UnansweredRequired_ShowsMessage_GoesToFirstUnanswered", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(rawSession([{ questionId: "q1", value: "q1a" }, { questionId: "q3", value: "q3a" }])),
    )
    submitSession.mockRejectedValue(apiError(422, "unanswered_required"))
    await start()
    expect(await screen.findByText("Segunda")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /enviar evaluación/i }))
    fireEvent.click(await screen.findByRole("button", { name: /^enviar$/i }))
    expect(await screen.findByText(/responde todas las preguntas para enviar/i)).toBeTruthy()
    expect(screen.getByText("Segunda")).toBeTruthy()
  })

  it("T2851_CA7_BeforeUnload_Prevented_WhenChangeNotConfirmed", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    await start()
    expect(beforeUnloadPrevented()).toBe(false)
    fireEvent.click(await screen.findByLabelText("Primera A"))
    expect(beforeUnloadPrevented()).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    await screen.findByText("Segunda")
    expect(beforeUnloadPrevented()).toBe(false)
  })

  // Cambiado por T2853 CA-3: un fallo de guardado ya no bloquea; la respuesta queda en la cola.
  it("T2851_CA8_SaveFails_KeepsValue_NavigatesAndKeepsPending_T2853CA3", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    saveAnswers.mockRejectedValueOnce(apiError(500, "unknown"))
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    expect(await screen.findByText("Segunda")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    await waitFor(() => expect((screen.getByLabelText("Primera B") as HTMLInputElement).checked).toBe(true))
  })

  it("T2851_CA9_TimerThreshold_AnnouncedOnce_NotLiveEverySecond", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    getMyAssessmentTake.mockResolvedValue(payload(rawSession([], 5 * 60 + 2)))
    await start()
    await screen.findByText("Primera")
    // T2853 CA-12 añade la región del autoguardado; la del temporizador sigue siendo única.
    const live = document.querySelectorAll('[aria-live]:not([data-testid="autosave-live"])')
    expect(live).toHaveLength(1)
    expect(live[0].textContent).toBe("")
    await act(async () => { vi.advanceTimersByTime(4000) })
    expect(live[0].textContent).toBe("Quedan 5 minutos")
  })

  it("T2851_CA9_QuestionChange_MovesFocusToPrompt", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    await start()
    await screen.findByText("Primera")
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    const prompt = await screen.findByText("Segunda")
    await waitFor(() => expect(document.activeElement).toBe(prompt))
  })

  it("T2851_CA11_DoubleClickConfirm_SingleSubmit", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null, [choice("q1", "Única", "default", "General")]))
    submitSession.mockImplementation(() => new Promise(() => {}))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }))
    const confirm = await screen.findByRole("button", { name: /^enviar$/i })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() => expect(submitSession).toHaveBeenCalledTimes(1))
  })

  it("T2851_CA11_TimeUpWithConfirmOpen_ShowsTimeUp", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    getMyAssessmentTake.mockResolvedValue(payload(rawSession([], 3), [choice("q1", "Única", "default", "General")]))
    await start()
    fireEvent.click(await screen.findByRole("button", { name: /enviar evaluación/i }))
    await screen.findByRole("button", { name: /^enviar$/i })
    await act(async () => { vi.advanceTimersByTime(4000) })
    expect(await screen.findByText(/tiempo agotado/i)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^enviar$/i })).toBeNull()
  })

  it("T2851_CA11_Done_NoScore_NoWayBack", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null, [choice("q1", "Única", "default", "General")]))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /enviar evaluación/i }))
    fireEvent.click(await screen.findByRole("button", { name: /^enviar$/i }))
    expect(await screen.findByTestId("candidate-assessment-done")).toBeTruthy()
    expect(screen.queryByText(/puntaje:|\d+ ?%/i)).toBeNull()
    expect(screen.queryByRole("button", { name: /siguiente|anterior/i })).toBeNull()
  })
})
