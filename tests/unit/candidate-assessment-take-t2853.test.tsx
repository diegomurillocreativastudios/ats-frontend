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

// T2853 — docs/t2853-autosave.md (ruta del portal)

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

const choice = (id: string, prompt: string) => ({
  id,
  kind: "single_choice",
  prompt,
  sectionKey: "default",
  sectionTitle: "General",
  options: [
    { id: `${id}a`, label: `${prompt} A` },
    { id: `${id}b`, label: `${prompt} B` },
  ],
})

const defaultQuestions = [choice("q1", "Primera"), choice("q2", "Segunda")]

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
      testTitle: "Prueba",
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

const apiError = (status: number, code?: string) =>
  Object.assign(new Error("x"), { status, body: code ? { code } : {} })
const networkError = () => new TypeError("Failed to fetch")
const autosave = esMessages.AssessmentTake.autosave

function beforeUnloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

// Lo confirmado por el servidor: lo previo más lo de cada lote guardado.
let serverAnswers: Array<{ questionId: string; value: unknown }> = []
function serverSave(_id: string, rows: Array<{ questionId: string; value: unknown }>) {
  for (const row of rows) {
    serverAnswers = serverAnswers.filter((a) => a.questionId !== row.questionId).concat(row)
  }
  return normalizeCandidateAssessmentSession(rawSession(serverAnswers))
}

describe("CandidateAssessmentTake · T2853", () => {
  beforeEach(() => {
    serverAnswers = []
    getMyAssessmentTake.mockReset()
    startSession.mockReset().mockResolvedValue(normalizeCandidateAssessmentSession(rawSession()))
    saveAnswers.mockReset().mockImplementation(async (id: string, rows: Array<{ questionId: string; value: unknown }>) =>
      serverSave(id, rows),
    )
    submitSession.mockReset().mockResolvedValue({ sessionId: "s1", sessionStatus: "submitted", assignmentStatus: "completed" })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("CA3_NavigatesEvenWhenSaveFailsByNetwork", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    saveAnswers.mockRejectedValue(networkError())
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

    expect(await screen.findByText("Segunda")).toBeTruthy()
    expect(screen.getAllByText(autosave.offlinePending).length).toBeGreaterThan(0)
  })

  it("CA5_PortalBatchContainsOnlyPending", async () => {
    serverAnswers = [{ questionId: "q1", value: "q1a" }]
    getMyAssessmentTake.mockResolvedValue(payload(rawSession(serverAnswers)))
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    // Reanuda en q2 (primera sin responder) y la contesta.
    fireEvent.click(await screen.findByLabelText("Segunda B"))
    fireEvent.click(screen.getByRole("button", { name: /enviar|finalizar/i }))

    await waitFor(() => expect(saveAnswers).toHaveBeenCalled())
    expect(saveAnswers.mock.calls[0][1]).toEqual([{ questionId: "q2", value: "q2b" }])
  })

  it("CA8_ClosingCodeClosesWithoutRetry", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    saveAnswers.mockRejectedValue(apiError(409, "session_closed"))
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))

    expect(await screen.findByTestId("candidate-assessment-gate-session_closed")).toBeTruthy()
    expect(saveAnswers).toHaveBeenCalledTimes(1)
  })

  it("CA8_RejectedAnswerRevertsAndOthersContinue", async () => {
    serverAnswers = [{ questionId: "q1", value: "q1a" }]
    getMyAssessmentTake.mockResolvedValue(payload(rawSession(serverAnswers)))
    saveAnswers.mockRejectedValueOnce(apiError(400, "validation"))
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    fireEvent.click(await screen.findByRole("button", { name: /anterior/i }))

    await waitFor(() => expect((screen.getByLabelText("Primera A") as HTMLInputElement).checked).toBe(true))
    expect(screen.getByText(autosave.answerRejected)).toBeTruthy()
  })

  it("CA9_SubmitBlockedWhenFlushLeavesPending", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null, [choice("q1", "Única")]))
    saveAnswers.mockRejectedValue(apiError(503))
    await start()
    fireEvent.click(await screen.findByLabelText("Única A"))
    fireEvent.click(screen.getByRole("button", { name: /enviar|finalizar/i }))
    const dialog = await screen.findByRole("dialog")
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find((b) => /enviar/i.test(b.textContent ?? ""))!,
    )

    expect(await screen.findByText(autosave.submitBlocked)).toBeTruthy()
    expect(submitSession).not.toHaveBeenCalled()
  })

  it("CA10_FlushesBeforeDeadline", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    getMyAssessmentTake.mockResolvedValue(payload(rawSession([], 7)))
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    fireEvent.click(await screen.findByLabelText("Primera A"))
    expect(saveAnswers).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(2100)
    })
    await waitFor(() => expect(saveAnswers).toHaveBeenCalled())
  })

  it("CA11_BeforeUnloadActiveWhilePending", async () => {
    getMyAssessmentTake.mockResolvedValue(payload(null))
    saveAnswers.mockRejectedValue(networkError())
    await start()
    fireEvent.click(await screen.findByLabelText("Primera B"))
    fireEvent.click(screen.getByRole("button", { name: /siguiente/i }))
    await screen.findByText("Segunda")

    expect(beforeUnloadPrevented()).toBe(true)
  })

  it("CA13_ReloadRestoresConfirmedAndServerTime", async () => {
    serverAnswers = [{ questionId: "q1", value: "q1b" }]
    getMyAssessmentTake.mockResolvedValue(payload(rawSession(serverAnswers, 600)))
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))

    expect(await screen.findByText("Segunda")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    await waitFor(() => expect((screen.getByLabelText("Primera B") as HTMLInputElement).checked).toBe(true))
  })
})
