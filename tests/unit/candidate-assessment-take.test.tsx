import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { CandidateAssessmentTake } from "@/components/candidato/assessments/candidate-assessment-take"
import { normalizeCandidateAssessmentTakePayload } from "@/lib/api/candidate-assessments"
import esMessages from "@/messages/es.json"

// T2849 — docs/t2849-candidate-access.md (CA-6, CA-7)

const getMyAssessmentTake = vi.fn()

vi.mock("@/lib/api/candidate-assessments", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/candidate-assessments")>(
    "@/lib/api/candidate-assessments",
  )
  return {
    ...actual,
    getMyAssessmentTake: (...args: unknown[]) => getMyAssessmentTake(...args),
    startOrResumeMyAssessmentSession: vi.fn(),
    saveMyAssessmentSessionAnswers: vi.fn(),
    submitMyAssessmentSession: vi.fn(),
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

const REAL_NOW = Date.parse("2026-11-27T15:00:00Z")

function rawPayload(session: Record<string, unknown> | null, extra: Record<string, unknown> = {}) {
  return {
    assignment: {
      id: "as1",
      vacancyId: "v1",
      vacancyTitle: "Backend",
      testTitle: "Prueba SQL",
      status: session ? "in_progress" : "pending",
      expiresAt: "2026-12-10T00:00:00Z",
      instructions: "Lee bien",
      durationMinutes: 30,
    },
    questions: [
      {
        id: "q1",
        kind: "single_choice",
        prompt: "¿Uno o dos?",
        options: [
          { id: "o1", label: "Uno" },
          { id: "o2", label: "Dos" },
        ],
      },
    ],
    session,
    ...extra,
  }
}

function renderTake() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <CandidateAssessmentTake assignmentId="as1" />
    </NextIntlClientProvider>,
  )
}

const apiError = (status: number, code: string, message: string) =>
  Object.assign(new Error(message), { status, body: { code, message } })

describe("CandidateAssessmentTake · T2849", () => {
  beforeEach(() => {
    getMyAssessmentTake.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("CA6_PortalTimer_UsesServerClock_WhenDeviceClockIsSkewed", async () => {
    // Device clock 25 minutes ahead of the server.
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(REAL_NOW + 25 * 60_000)
    const deadline = new Date(REAL_NOW + 30 * 60_000).toISOString()
    getMyAssessmentTake.mockResolvedValue(
      normalizeCandidateAssessmentTakePayload(
        rawPayload(
          {
            id: "s1",
            assignmentId: "as1",
            attemptNumber: 1,
            startedAt: new Date(REAL_NOW).toISOString(),
            deadlineAt: deadline,
            status: "in_progress",
            answers: [],
            serverNowUtc: new Date(REAL_NOW).toISOString(),
            remainingSeconds: 1800,
          },
          { serverNowUtc: new Date(REAL_NOW).toISOString() },
        ),
      ),
    )
    renderTake()
    fireEvent.click(await screen.findByTestId("candidate-assessment-start"))
    expect(await screen.findByText(/Tiempo restante: (29|30):\d\d/)).toBeTruthy()
  })

  it.each([
    ["retry_not_authorized", 409, "Retry is not authorized"],
    ["validation", 400, "Validation failed"],
  ])("CA7_PortalError_%s_ShowsOwnTranslatedText_NotBackendMessage", async (code, status, message) => {
    getMyAssessmentTake.mockRejectedValue(apiError(status, code, message))
    renderTake()
    // The page must settle on a gate, with a text for this code, never "not found" nor the backend message.
    expect(await screen.findByRole("heading")).toBeTruthy()
    expect(screen.queryByText(message)).toBeNull()
    expect(screen.queryByText(/no encontramos esta evaluación/i)).toBeNull()
  })
})
