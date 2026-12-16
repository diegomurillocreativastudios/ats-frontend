import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { CandidateAssessmentTake } from "@/components/candidato/assessments/candidate-assessment-take"
import {
  normalizeCandidateAssessmentSession,
  normalizeCandidateAssessmentTakePayload,
} from "@/lib/api/candidate-assessments"
import esMessages from "@/messages/es.json"

// T2799: retomar un intento cortado por tiempo (portal del candidato).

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
  options: [
    { id: `${id}a`, label: `${prompt} A` },
    { id: `${id}b`, label: `${prompt} B` },
  ],
})

const questions = [choice("q1", "Primera"), choice("q2", "Segunda")]

function rawSession(over: Record<string, unknown> = {}) {
  return {
    id: "s1",
    assignmentId: "as1",
    attemptNumber: 1,
    startedAt: new Date(Date.now() - 3_600_000).toISOString(),
    deadlineAt: new Date(Date.now() + 600_000).toISOString(),
    status: "in_progress",
    isResumed: false,
    answers: [{ questionId: "q1", value: "q1a", isLocked: true }],
    serverNowUtc: new Date().toISOString(),
    remainingSeconds: 600,
    ...over,
  }
}

function payload(canResume: boolean, session: Record<string, unknown> | null) {
  return normalizeCandidateAssessmentTakePayload({
    assignment: {
      id: "as1",
      vacancyId: "v1",
      vacancyTitle: "Backend",
      testTitle: "Prueba mixta",
      // Cortado por tiempo: el estado ya no es continuable sin el permiso.
      status: canResume ? "expired" : "in_progress",
      expiresAt: "2026-12-10T00:00:00Z",
      instructions: "Lee bien",
      durationMinutes: 30,
      canResume,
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

describe("CandidateAssessmentTake T2799: retomar", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ token: "csrf" }), { status: 202, headers: { "content-type": "application/json" } }),
    )
    vi.stubGlobal("fetch", fetchMock)
    saveAnswers.mockResolvedValue(normalizeCandidateAssessmentSession(rawSession()))
    submitSession.mockResolvedValue(null)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("con assignment.canResume muestra el aviso y Continuar en vez de la pantalla de estado", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(true, rawSession({ status: "submitted", remainingSeconds: null })),
    )
    renderTake()
    expect(await screen.findByText(/Tu prueba se interrumpió por tiempo/)).toBeInTheDocument()
    expect(screen.getByTestId("candidate-assessment-start")).toHaveTextContent("Continuar")
    expect(screen.queryByTestId("candidate-assessment-gate-expired")).not.toBeInTheDocument()
  })

  it("Continuar crea la sesión, salta lo bloqueado y deja la respondida en solo lectura", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(true, rawSession({ status: "submitted", remainingSeconds: null })),
    )
    startSession.mockResolvedValue(normalizeCandidateAssessmentSession(rawSession({ isResumed: true })))
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    expect(await screen.findByText("Segunda")).toBeInTheDocument()
    expect(startSession).toHaveBeenCalledWith("as1", null, null)
    expect(screen.getByText("Respondidas 1 de 2")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /anterior/i }))
    expect(await screen.findByText("Primera")).toBeInTheDocument()
    expect(screen.getByText("Respondida antes de la interrupción")).toBeInTheDocument()
    expect(screen.getByLabelText("Primera A")).toBeChecked()
    expect(screen.getByLabelText("Primera A")).toBeDisabled()
  })

  it("no envía guardados de preguntas bloqueadas y el envío sigue igual", async () => {
    getMyAssessmentTake.mockResolvedValue(
      payload(false, rawSession({ isResumed: true })),
    )
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    fireEvent.click(await screen.findByLabelText("Segunda A"))
    fireEvent.click(screen.getByRole("button", { name: /enviar|finalizar/i }))
    await waitFor(() => expect(saveAnswers).toHaveBeenCalled())
    const rows = saveAnswers.mock.calls.flatMap((call) => call[1] as { questionId: string }[])
    expect(rows.map((row) => row.questionId)).toEqual(["q2"])
  })
})
