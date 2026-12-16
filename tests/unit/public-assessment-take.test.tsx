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
    markPublicTakeOpened: vi.fn(),
  }
})

const take = (over: Record<string, unknown> = {}) =>
  api.normalizePublicTake({
    assignmentId: "as1",
    title: "Prueba SQL",
    instructions: "Lee bien",
    durationMinutes: 30,
    maxAttempts: 1,
    attemptsUsed: 0,
    expiresAtUtc: "2026-12-10T22:22:47Z",
    serverNowUtc: new Date().toISOString(),
    assignmentStatus: "Pending",
    sessionId: null,
    sessionStatus: null,
    deadlineAtUtc: null,
    canAnswer: true,
    questions: [
      {
        versionQuestionId: "q1",
        sortOrder: 1,
        type: "SingleChoice",
        prompt: "¿Uno o dos?",
        options: [
          { optionId: "o1", label: "Uno", value: "1", sortOrder: 1 },
          { optionId: "o2", label: "Dos", value: "2", sortOrder: 2 },
        ],
      },
    ],
    answers: [],
    ...over,
  })!

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <PublicAssessmentTake token="tok" />
    </NextIntlClientProvider>,
  )
}

const apiError = (status: number, code: string) =>
  Object.assign(new Error("x"), { status, body: { code } })

describe("PublicAssessmentTake", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 30 * 60_000).toISOString(),
      status: "InProgress",
    })
    vi.mocked(api.savePublicTakeAnswer).mockResolvedValue(undefined)
    vi.mocked(api.submitPublicTake).mockResolvedValue(undefined)
    vi.mocked(api.markPublicTakeOpened).mockResolvedValue(undefined)
  })

  it("muestra la bienvenida con título, instrucciones y botón para comenzar", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    renderTake()
    expect(await screen.findByRole("heading", { name: /prueba sql/i })).toBeTruthy()
    expect(screen.getByText(/lee bien/i)).toBeTruthy()
    expect(screen.getByRole("button", { name: /comenzar/i })).toBeTruthy()
  })

  it.each([
    ["link_invalid", 404, /enlace no es válido/i],
    ["assessment_expired", 410, /venció/i],
    ["assessment_completed", 410, /ya completaste/i],
    ["rate_limited", 429, /demasiados intentos/i],
  ])("muestra el estado %s", async (code, status, text) => {
    vi.mocked(api.getPublicTake).mockRejectedValue(apiError(status, code))
    renderTake()
    expect(await screen.findByText(text)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /comenzar/i })).toBeNull()
  })

  it("comienza, guarda la respuesta y envía", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /comenzar/i }))
    expect(await screen.findByText("¿Uno o dos?")).toBeTruthy()
    expect(api.startPublicTake).toHaveBeenCalledWith("tok", null, null)
    fireEvent.click(screen.getByLabelText("Dos"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    await waitFor(() =>
      expect(api.savePublicTakeAnswer).toHaveBeenCalledWith("tok", "q1", "single_choice", "o2"),
    )
    fireEvent.click(await screen.findByRole("button", { name: /enviar respuestas/i }))
    await waitFor(() => expect(api.submitPublicTake).toHaveBeenCalledWith("tok"))
    expect(await screen.findByText(/recibimos tus respuestas/i)).toBeTruthy()
  })

  // "exige responder antes de avanzar" se reemplazó por T2851_CA5_Next_AdvancesWithoutAnswer (decisión P2).

  it("muestra tiempo agotado si el backend lo indica al guardar", async () => {
    vi.mocked(api.getPublicTake).mockResolvedValue(take())
    vi.mocked(api.savePublicTakeAnswer).mockRejectedValue(apiError(400, "time_up"))
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /comenzar/i }))
    fireEvent.click(await screen.findByLabelText("Uno"))
    fireEvent.click(screen.getByRole("button", { name: /finalizar/i }))
    expect(await screen.findByText(/se acabó el tiempo/i)).toBeTruthy()
  })
})

// T2849 — docs/t2849-candidate-access.md
describe("PublicAssessmentTake · T2849", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 20 * 60_000).toISOString(),
      status: "InProgress",
    })
  })

  it("CA3_ShowsCancelledState_WithoutStartButton", async () => {
    vi.mocked(api.getPublicTake).mockRejectedValue(apiError(410, "assessment_cancelled"))
    renderTake()
    expect(await screen.findByText(/cancel/i)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /comenzar|continuar/i })).toBeNull()
  })

  it("CA4_ResumesWithSameLink_RestoresSavedAnswers", async () => {
    const deadline = new Date(Date.now() + 20 * 60_000).toISOString()
    vi.mocked(api.getPublicTake).mockResolvedValue(
      take({
        assignmentStatus: "InProgress",
        sessionId: "s1",
        sessionStatus: "InProgress",
        attemptNumber: 1,
        deadlineAtUtc: deadline,
        remainingSeconds: 1200,
        answers: [{ versionQuestionId: "q1", answerJson: '{"optionId":"o2"}', savedAtUtc: new Date().toISOString() }],
      }),
    )
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /comenzar|continuar/i }))
    const dos = (await screen.findByLabelText("Dos")) as HTMLInputElement
    expect(dos.checked).toBe(true)
  })
})

describe("PublicAssessmentTake · T2849 CA-10", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("CA10_LinkTimer_UsesServerClock_WhenDeviceClockIsSkewed", async () => {
    const realNow = Date.parse("2026-11-27T15:00:00Z")
    const deadline = new Date(realNow + 30 * 60_000).toISOString()
    // Device clock 25 minutes ahead of the server.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(realNow + 25 * 60_000)
    vi.mocked(api.getPublicTake).mockResolvedValue(
      take({
        assignmentStatus: "InProgress",
        sessionId: "s1",
        sessionStatus: "InProgress",
        attemptNumber: 1,
        deadlineAtUtc: deadline,
        serverNowUtc: new Date(realNow).toISOString(),
        remainingSeconds: 1800,
      }),
    )
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: deadline,
      status: "InProgress",
      serverNowUtc: new Date(realNow).toISOString(),
      remainingSeconds: 1800,
    } as Awaited<ReturnType<typeof api.startPublicTake>>)
    renderTake()
    fireEvent.click(await screen.findByRole("button", { name: /continuar/i }))
    expect(await screen.findByText(/^(29|30):\d\d$/)).toBeTruthy()
  })

})

describe("PublicAssessmentTake · T2850", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.startPublicTake).mockResolvedValue({
      sessionId: "s1",
      deadlineAtUtc: new Date(Date.now() + 30 * 60_000).toISOString(),
      status: "InProgress",
    })
    vi.mocked(api.markPublicTakeOpened).mockResolvedValue(undefined)
  })

  // Spec docs/t2850-invitations.md · CA-3: la toma usa la hora local del navegador.
  it("CA3_TakeScreenShowsBrowserLocalTime", async () => {
    const prevTz = process.env.TZ
    process.env.TZ = "America/El_Salvador"
    try {
      const iso = "2026-12-10T22:22:47Z"
      vi.mocked(api.getPublicTake).mockResolvedValue(take({ expiresAtUtc: iso }))
      renderTake()
      const when = new Date(iso)
      const format = (timeZone?: string) =>
        new Intl.DateTimeFormat("es", {
          dateStyle: "long",
          timeStyle: "short",
          ...(timeZone ? { timeZone } : {}),
        }).format(when)
      // El texto cambia entre ICU de macOS ("a las") y el de Linux (coma).
      // 22:22 UTC = 16:22 en El Salvador, aunque el proveedor de i18n diga UTC.
      const local = format()
      const utc = format("UTC")
      expect(local).not.toBe(utc)
      expect(await screen.findByText(local, { exact: false })).toBeTruthy()
      expect(screen.queryByText(utc, { exact: false })).toBeNull()
    } finally {
      if (prevTz === undefined) delete process.env.TZ
      else process.env.TZ = prevTz
    }
  })

  // Spec docs/t2850-invitations.md · CA-4: POST …/opened una vez, solo con la página visible.
  describe("CA4_PostsOpenedOnceWhenVisible", () => {
    let visibility: DocumentVisibilityState = "visible"
    beforeEach(() => {
      visibility = "visible"
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => visibility,
      })
    })
    afterEach(() => {
      delete (document as unknown as Record<string, unknown>).visibilityState
    })

    it("CA4_PostsOpenedOnceWhenVisible", async () => {
      vi.mocked(api.getPublicTake).mockResolvedValue(take())
      renderTake()
      await screen.findByRole("button", { name: /comenzar/i })
      await waitFor(() => expect(api.markPublicTakeOpened).toHaveBeenCalledWith("tok"))
      // Volver a la pestaña o recargar el payload no repite la llamada.
      document.dispatchEvent(new Event("visibilitychange"))
      fireEvent.click(screen.getByRole("button", { name: /comenzar/i }))
      await screen.findByText(/¿uno o dos\?/i)
      document.dispatchEvent(new Event("visibilitychange"))
      expect(api.markPublicTakeOpened).toHaveBeenCalledTimes(1)
    })

    it("CA4_PostsOpenedOnceWhenVisible · espera a que la pestaña sea visible", async () => {
      visibility = "hidden"
      vi.mocked(api.getPublicTake).mockResolvedValue(take())
      renderTake()
      await screen.findByRole("button", { name: /comenzar/i })
      expect(api.markPublicTakeOpened).not.toHaveBeenCalled()
      visibility = "visible"
      document.dispatchEvent(new Event("visibilitychange"))
      await waitFor(() => expect(api.markPublicTakeOpened).toHaveBeenCalledTimes(1))
      document.dispatchEvent(new Event("visibilitychange"))
      expect(api.markPublicTakeOpened).toHaveBeenCalledTimes(1)
    })

    it("CA4_PostsOpenedOnceWhenVisible · un fallo no se muestra ni bloquea", async () => {
      vi.mocked(api.markPublicTakeOpened).mockRejectedValue(new Error("boom"))
      vi.mocked(api.getPublicTake).mockResolvedValue(take())
      renderTake()
      expect(await screen.findByRole("button", { name: /comenzar/i })).toBeEnabled()
      await waitFor(() => expect(api.markPublicTakeOpened).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole("alert")).toBeNull()
      expect(screen.queryByText(/boom/)).toBeNull()
    })
  })
})
