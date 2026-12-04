import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasReviewDetailScreen } from "@/components/pruebas/review/pruebas-review-detail-screen"
import { PruebasReviewQueueScreen } from "@/components/pruebas/review/pruebas-review-queue-screen"
import esMessages from "@/messages/es.json"
import {
  AI_GRADING_REFRESH_MS,
  normalizeAiGradingStatus,
  normalizeAiSuggestion,
  normalizeReviewDetail,
  normalizeReviewQueueItem,
  truncateCriterion,
  type ReviewDetail,
  type ReviewQueueItem,
} from "@/lib/api/recruiter-assessments-reviews"

const SESSION_ID = "11111111-1111-4111-8111-111111111111"

const api = vi.hoisted(() => ({
  listReviewQueue: vi.fn(),
  getReview: vi.fn(),
  lockReview: vi.fn(),
  unlockReview: vi.fn(),
  saveReviewDraft: vi.fn(),
  completeReview: vi.fn(),
  reopenReview: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useParams: () => ({ sessionId: SESSION_ID }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/portal-pruebas/revision",
}))

vi.mock("@/lib/api/recruiter-assessments-reviews", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-reviews")>()
  return { ...actual, ...api }
})

function renderEs(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

function answer(over: Record<string, unknown>) {
  return {
    answerId: "a1",
    sortOrder: 1,
    prompt: "Explica un sprint",
    text: "Es una iteración",
    rubric: "Claridad",
    maxPoints: 5,
    points: null,
    comment: null,
    checked: false,
    reviewed: false,
    graded: false,
    aiSuggestion: null,
    ...over,
  }
}

function detail(answers: ReturnType<typeof answer>[], over: Partial<ReviewDetail> = {}): ReviewDetail {
  return {
    sessionId: SESSION_ID,
    status: "pending",
    candidateName: "Ana Prueba",
    vacancyTitle: "Backend Dev",
    assessmentTitle: "Prueba técnica",
    versionNumber: 1,
    category: "Technical",
    isPsychometric: false,
    instructions: null,
    openCount: answers.length,
    gradedCount: 0,
    lock: null,
    lastSaved: null,
    answers,
    ...over,
  } as ReviewDetail
}

const ACCEPTED = {
  status: "accepted",
  reason: null,
  points: 4,
  justification: "Explica bien <b>el concepto</b>",
  confidence: 0.92,
  criteria: [{ criterion: "Menciona iteraciones", met: "met" as const }],
  gradedAtUtc: "2026-12-04T10:00:00Z",
}
const NEEDS_REVIEW = {
  status: "needs_review",
  reason: "low_confidence",
  points: 3.5,
  justification: "Respuesta parcial",
  confidence: 0.6,
  criteria: [],
  gradedAtUtc: "2026-12-04T10:00:00Z",
}

beforeEach(() => {
  vi.clearAllMocks()
  api.lockReview.mockResolvedValue(undefined)
  api.unlockReview.mockResolvedValue(undefined)
})
afterEach(() => vi.useRealTimers())

describe("T2855 normalización", () => {
  it("lee el estado de IA de la cola y descarta valores desconocidos", () => {
    expect(normalizeAiGradingStatus("running")).toBe("running")
    expect(normalizeAiGradingStatus("otro")).toBeNull()
    expect(normalizeAiGradingStatus(null)).toBeNull()
    const item = normalizeReviewQueueItem({ sessionId: "s", aiGradingStatus: "failed" })
    expect(item?.aiGradingStatus).toBe("failed")
  })

  it("normaliza la sugerencia: estado desconocido es not_graded sin puntos, confianza acotada", () => {
    const unknown = normalizeAiSuggestion({ status: "raro", points: 4, confidence: 3 })
    expect(unknown).toMatchObject({ status: "not_graded", points: null, confidence: 1 })
    const ok = normalizeAiSuggestion({
      status: "needs_review",
      reason: "low_confidence",
      points: 3.5,
      criteria: [{ criterion: "A", met: "partial" }, { met: "met" }, { criterion: "B", met: "x" }],
    })
    expect(ok?.points).toBe(3.5)
    expect(ok?.criteria).toEqual([
      { criterion: "A", met: "partial" },
      { criterion: "B", met: "not_met" },
    ])
    expect(normalizeAiSuggestion(null)).toBeNull()
  })

  it("el detalle trae aiSuggestion por respuesta y null si no pasó por IA", () => {
    const d = normalizeReviewDetail({
      sessionId: "s",
      answers: [{ answerId: "a", aiSuggestion: ACCEPTED }, { answerId: "b" }],
    })
    expect(d?.answers[0].aiSuggestion?.status).toBe("accepted")
    expect(d?.answers[1].aiSuggestion).toBeNull()
  })

  it("recorta criterios largos con elipsis", () => {
    expect(truncateCriterion("corto")).toBe("corto")
    const long = truncateCriterion("x".repeat(500))
    expect(long).toHaveLength(160)
    expect(long.endsWith("…")).toBe(true)
  })
})

describe("T2855 detalle de revisión", () => {
  it("una respuesta aceptada por la IA cuenta como calificada y no precarga puntos", async () => {
    api.getReview.mockResolvedValue(
      detail([
        answer({ answerId: "a1", graded: true, aiSuggestion: ACCEPTED }),
        answer({ answerId: "a2", sortOrder: 2, points: 2, graded: true }),
      ]),
    )
    renderEs(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    expect(screen.getByTestId("review-progress")).toHaveTextContent("2/2 calificadas")
    expect(screen.getByTestId("review-finish")).toBeEnabled()
    expect(screen.getByTestId("review-points-a1")).toHaveValue(null)
    expect(screen.getByTestId("review-ai-points-a1")).toHaveTextContent("Sugiere 4 de 5 puntos · Confianza 92 %")
    expect(screen.getByTestId("review-ai-counts-a1")).toBeInTheDocument()
  })

  it("muestra la justificación como texto plano, nunca como HTML", async () => {
    api.getReview.mockResolvedValue(detail([answer({ graded: true, aiSuggestion: ACCEPTED })]))
    renderEs(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    const block = screen.getByTestId("review-ai-a1")
    expect(block).toHaveTextContent("Explica bien <b>el concepto</b>")
    expect(block.querySelector("b")).toBeNull()
  })

  it("needs_review: muestra el motivo y 'Usar sugerencia' copia los puntos al campo", async () => {
    api.getReview.mockResolvedValue(detail([answer({ aiSuggestion: NEEDS_REVIEW })]))
    api.saveReviewDraft.mockResolvedValue(detail([answer({ points: 3.5, aiSuggestion: NEEDS_REVIEW })]))
    renderEs(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    expect(screen.getByTestId("review-finish")).toBeDisabled()
    expect(screen.getByText("La IA no está segura de esta nota.")).toBeInTheDocument()

    fireEvent.click(screen.getByTestId("review-ai-use-a1"))
    expect(screen.getByTestId("review-points-a1")).toHaveValue(3.5)
    expect(screen.getByTestId("review-ai-manual-a1")).toBeInTheDocument()
    expect(screen.queryByTestId("review-ai-use-a1")).toBeNull()
    expect(screen.getByTestId("review-finish")).toBeEnabled()

    fireEvent.click(screen.getByTestId("review-save"))
    await waitFor(() =>
      expect(api.saveReviewDraft).toHaveBeenCalledWith(SESSION_ID, [{ answerId: "a1", points: 3.5, comment: null }]),
    )
  })

  it("not_graded: muestra el motivo y no ofrece usar sugerencia", async () => {
    api.getReview.mockResolvedValue(
      detail([
        answer({
          aiSuggestion: { ...NEEDS_REVIEW, status: "not_graded", reason: "missing_rubric", points: null, justification: null, confidence: null },
        }),
      ]),
    )
    renderEs(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    expect(screen.getByText("La pregunta no tiene rúbrica.")).toBeInTheDocument()
    expect(screen.queryByTestId("review-ai-use-a1")).toBeNull()
    expect(screen.queryByTestId("review-ai-points-a1")).toBeNull()
  })

  it("una respuesta sin IA no muestra el bloque", async () => {
    api.getReview.mockResolvedValue(detail([answer({})]))
    renderEs(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    expect(screen.queryByTestId("review-ai-a1")).toBeNull()
  })
})

describe("T2855 cola de revisión", () => {
  function item(over: Partial<ReviewQueueItem>): ReviewQueueItem {
    return {
      sessionId: SESSION_ID,
      candidateName: "Ana",
      candidateEmail: "a@test.dev",
      vacancyId: "v1",
      vacancyTitle: "Backend",
      assessmentTitle: "Técnica",
      versionNumber: 1,
      attemptNumber: 1,
      openCount: 3,
      gradedCount: 1,
      submittedAtUtc: "2026-12-04T10:00:00Z",
      lock: null,
      lastSaved: null,
      ...over,
    }
  }
  const page = (items: ReviewQueueItem[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, hasNextPage: false })

  it("muestra el estado de IA y no muestra nada si no hubo IA", async () => {
    api.listReviewQueue.mockResolvedValue(
      page([item({ aiGradingStatus: "completed" }), item({ sessionId: "s2", aiGradingStatus: null })]),
    )
    renderEs(<PruebasReviewQueueScreen />)
    await waitFor(() => expect(screen.getAllByTestId("review-ai-status").length).toBeGreaterThan(0))
    expect(screen.getAllByTestId("review-ai-status")[0]).toHaveAttribute("data-ai-grading", "completed")
    expect(screen.getAllByText("Calificada con IA").length).toBeGreaterThan(0)
  })

  it("mientras la IA trabaja refresca sola y se detiene al terminar", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.listReviewQueue
      .mockResolvedValueOnce(page([item({ aiGradingStatus: "running" })]))
      .mockResolvedValue(page([item({ aiGradingStatus: "completed" })]))
    renderEs(<PruebasReviewQueueScreen />)
    await waitFor(() => expect(screen.getAllByText("Calificando con IA…").length).toBeGreaterThan(0))
    expect(api.listReviewQueue).toHaveBeenCalledTimes(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AI_GRADING_REFRESH_MS + 100)
    })
    await waitFor(() => expect(screen.getAllByText("Calificada con IA").length).toBeGreaterThan(0))
    const calls = api.listReviewQueue.mock.calls.length
    expect(calls).toBe(2)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AI_GRADING_REFRESH_MS * 3)
    })
    expect(api.listReviewQueue).toHaveBeenCalledTimes(calls)
  })
})
