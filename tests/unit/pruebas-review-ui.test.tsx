import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasReviewDetailScreen } from "@/components/pruebas/review/pruebas-review-detail-screen"
import { PruebasReviewQueueScreen } from "@/components/pruebas/review/pruebas-review-queue-screen"
import esMessages from "@/messages/es.json"
import type {
  ReviewDetail,
  ReviewQueueItem,
} from "@/lib/api/recruiter-assessments-reviews"

const SESSION_ID = "11111111-1111-4111-8111-111111111111"

const pushMock = vi.fn()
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
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/portal-pruebas/revision",
}))

vi.mock("@/lib/api/recruiter-assessments-reviews", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/lib/api/recruiter-assessments-reviews")
    >()
  return { ...actual, ...api }
})

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

function queueItem(overrides: Partial<ReviewQueueItem> = {}): ReviewQueueItem {
  return {
    sessionId: SESSION_ID,
    candidateName: "Ana Prueba",
    candidateEmail: "ana@test.dev",
    vacancyId: "vac-1",
    vacancyTitle: "Backend Dev",
    assessmentTitle: "Prueba técnica",
    versionNumber: 2,
    attemptNumber: 1,
    openCount: 100,
    gradedCount: 50,
    submittedAtUtc: "2026-05-01T10:00:00Z",
    lock: null,
    lastSaved: null,
    ...overrides,
  }
}

function detail(overrides: Partial<ReviewDetail> = {}): ReviewDetail {
  return {
    sessionId: SESSION_ID,
    status: "pending",
    candidateName: "Ana Prueba",
    vacancyTitle: "Backend Dev",
    assessmentTitle: "Prueba técnica",
    versionNumber: 1,
    category: "Technical",
    isPsychometric: false,
    instructions: "Lee con calma",
    openCount: 2,
    gradedCount: 1,
    lock: null,
    lastSaved: null,
    answers: [
      {
        answerId: "a1",
        sortOrder: 1,
        prompt: "Explica un sprint",
        text: "Es una iteración",
        rubric: "Claridad",
        maxPoints: 5,
        points: 2.5,
        comment: "ok",
        checked: false,
        reviewed: false,
        graded: true,
      },
      {
        answerId: "a2",
        sortOrder: 2,
        prompt: "Define deuda técnica",
        text: "Atajos",
        rubric: "Precisión",
        maxPoints: 5,
        points: null,
        comment: null,
        checked: false,
        reviewed: false,
        graded: false,
      },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  api.lockReview.mockResolvedValue(undefined)
  api.unlockReview.mockResolvedValue(undefined)
})

describe("PruebasReviewQueueScreen UI", () => {
  it("renders queue rows with progress, version, attempt and lock", async () => {
    api.listReviewQueue.mockResolvedValue({
      items: [
        queueItem({ attemptNumber: 2 }),
        queueItem({
          sessionId: "22222222-2222-4222-8222-222222222222",
          candidateName: "Luis",
          lock: { userName: "Marta", isMine: false },
        }),
      ],
      page: 1,
      pageSize: 20,
      totalCount: 7,
      hasNextPage: false,
    })
    renderWithIntl(<PruebasReviewQueueScreen />)

    await waitFor(() => {
      expect(screen.getAllByTestId("review-queue-row").length).toBeGreaterThan(0)
    })
    expect(screen.getAllByText("50/100").length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Prueba técnica · v2 · Intento 2/).length).toBeGreaterThan(0)
    expect(screen.getAllByText("En revisión por Marta").length).toBeGreaterThan(0)
    expect(screen.getByTestId("review-pending-count")).toHaveTextContent("7 pendientes")
    expect(
      screen.getAllByTestId(`review-open-${SESSION_ID}`)[0],
    ).toHaveAttribute("href", `/portal-pruebas/revision/${SESSION_ID}`)
  })

  it("debounces the search before calling the API", async () => {
    vi.useFakeTimers()
    try {
      api.listReviewQueue.mockResolvedValue({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
        hasNextPage: false,
      })
      renderWithIntl(<PruebasReviewQueueScreen />)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
      })
      api.listReviewQueue.mockClear()

      fireEvent.change(screen.getByTestId("review-filter-query"), {
        target: { value: "ana" },
      })
      expect(api.listReviewQueue).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400)
      })
      expect(api.listReviewQueue).toHaveBeenCalledTimes(1)
      expect(api.listReviewQueue).toHaveBeenCalledWith(
        expect.objectContaining({ search: "ana", page: 1 }),
      )
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("PruebasReviewDetailScreen UI", () => {
  it("loads detail, locks, and keeps Finalizar disabled until all are graded", async () => {
    api.getReview.mockResolvedValue(detail())
    renderWithIntl(<PruebasReviewDetailScreen />)

    await waitFor(() => {
      expect(screen.getByTestId("review-open-items")).toBeInTheDocument()
    })
    expect(api.getReview).toHaveBeenCalledWith(SESSION_ID)
    expect(api.lockReview).toHaveBeenCalledWith(SESSION_ID)
    expect(screen.getByTestId("review-points-a1")).toHaveValue(2.5)
    expect(screen.getByTestId("review-progress")).toHaveTextContent("1/2 calificadas")
    expect(screen.getByTestId("review-finish")).toBeDisabled()
    expect(screen.getByTestId("review-remaining")).toHaveTextContent("Falta 1 por calificar")
    expect(screen.getByTestId("review-save")).toBeEnabled()
    expect(screen.getByText("Lee con calma")).toBeInTheDocument()
  })

  it("hides instructions when null", async () => {
    api.getReview.mockResolvedValue(detail({ instructions: null }))
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    expect(screen.queryByText("Instrucciones de la evaluación")).toBeNull()
  })

  it("saves every answer with full state and refreshes from the response", async () => {
    api.getReview.mockResolvedValue(detail())
    api.saveReviewDraft.mockResolvedValue(detail({ gradedCount: 1 }))
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    fireEvent.change(screen.getByTestId("review-points-a1"), {
      target: { value: "" },
    })
    fireEvent.click(screen.getByTestId("review-save"))

    await waitFor(() => {
      expect(api.saveReviewDraft).toHaveBeenCalledWith(SESSION_ID, [
        { answerId: "a1", points: null, comment: "ok" },
        { answerId: "a2", points: null, comment: null },
      ])
    })
  })

  it("blocks out-of-range points without calling the API", async () => {
    api.getReview.mockResolvedValue(detail())
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    fireEvent.change(screen.getByTestId("review-points-a2"), {
      target: { value: "9" },
    })
    fireEvent.click(screen.getByTestId("review-save"))

    expect(await screen.findByTestId("review-points-error-a2")).toHaveTextContent(
      "Usa un número entre 0 y 5.",
    )
    expect(api.saveReviewDraft).not.toHaveBeenCalled()
  })

  it("saves the draft, completes and returns to the queue", async () => {
    api.getReview.mockResolvedValue(detail())
    api.saveReviewDraft.mockResolvedValue(detail())
    api.completeReview.mockResolvedValue(undefined)
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    fireEvent.change(screen.getByTestId("review-points-a2"), {
      target: { value: "4" },
    })
    expect(screen.getByTestId("review-finish")).toBeEnabled()
    fireEvent.click(screen.getByTestId("review-finish"))
    const dialog = await screen.findByRole("dialog", {
      name: "Finalizar revisión",
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Finalizar" }))

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/portal-pruebas/revision")
    })
    expect(api.saveReviewDraft).toHaveBeenCalledWith(SESSION_ID, [
      { answerId: "a1", points: 2.5, comment: "ok" },
      { answerId: "a2", points: 4, comment: null },
    ])
    expect(api.completeReview).toHaveBeenCalledWith(SESSION_ID)
    expect(
      api.saveReviewDraft.mock.invocationCallOrder[0],
    ).toBeLessThan(api.completeReview.mock.invocationCallOrder[0])
  })

  it("highlights missingAnswerIds when complete answers 400", async () => {
    api.getReview.mockResolvedValue(detail())
    api.saveReviewDraft.mockResolvedValue(detail())
    api.completeReview.mockRejectedValue(
      Object.assign(new Error("x"), {
        status: 400,
        body: { message: "Faltan respuestas", missingAnswerIds: ["a2"] },
      }),
    )
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")
    fireEvent.change(screen.getByTestId("review-points-a2"), {
      target: { value: "4" },
    })
    fireEvent.click(screen.getByTestId("review-finish"))
    const dialog = await screen.findByRole("dialog", {
      name: "Finalizar revisión",
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Finalizar" }))

    expect(await screen.findByTestId("review-missing-a2")).toBeInTheDocument()
    expect(pushMock).not.toHaveBeenCalled()
  })

  it("shows read-only with the server message when the lock returns 409", async () => {
    api.getReview.mockResolvedValue(detail())
    api.lockReview.mockRejectedValue(
      Object.assign(new Error("x"), {
        status: 409,
        body: { message: "This attempt is being reviewed by Ana." },
      }),
    )
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    expect(screen.getByTestId("review-lock-message")).toHaveTextContent(
      "This attempt is being reviewed by Ana.",
    )
    expect(screen.getByTestId("review-save")).toBeDisabled()
    expect(screen.getByTestId("review-finish")).toBeDisabled()
    expect(screen.getByTestId("review-points-a1")).toBeDisabled()
  })

  it("shows finalized reviews read-only with Reabrir, then reloads editable", async () => {
    api.getReview
      .mockResolvedValueOnce(detail({ status: "finalized", gradedCount: 2 }))
      .mockResolvedValueOnce(detail())
    api.reopenReview.mockResolvedValue(undefined)
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    expect(api.lockReview).not.toHaveBeenCalled()
    expect(screen.getByTestId("review-save")).toBeDisabled()
    fireEvent.click(screen.getByTestId("review-reopen"))

    await waitFor(() => {
      expect(api.reopenReview).toHaveBeenCalledWith(SESSION_ID)
      expect(api.lockReview).toHaveBeenCalledWith(SESSION_ID)
    })
    await waitFor(() => {
      expect(screen.getByTestId("review-save")).toBeEnabled()
    })
    expect(screen.queryByTestId("review-reopen")).toBeNull()
  })

  it("sends only { answerId, checked } for psychometric tests", async () => {
    const psy = detail({
      category: "Psychometric",
      isPsychometric: true,
      openCount: 1,
      gradedCount: 0,
      answers: [
        {
          answerId: "p1",
          sortOrder: 1,
          prompt: "Pregunta",
          text: "Respuesta",
          rubric: null,
          maxPoints: null,
          points: null,
          comment: null,
          checked: false,
          reviewed: false,
          graded: false,
        },
      ],
    })
    api.getReview.mockResolvedValue(psy)
    api.saveReviewDraft.mockResolvedValue(psy)
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    expect(screen.queryByTestId("review-points-p1")).toBeNull()
    fireEvent.click(screen.getByTestId("review-checked-p1"))
    fireEvent.click(screen.getByTestId("review-save"))

    await waitFor(() => {
      expect(api.saveReviewDraft).toHaveBeenCalledWith(SESSION_ID, [
        { answerId: "p1", checked: true },
      ])
    })
  })

  it("releases the lock when going back to the queue", async () => {
    api.getReview.mockResolvedValue(detail())
    renderWithIntl(<PruebasReviewDetailScreen />)
    await screen.findByTestId("review-open-items")

    fireEvent.click(screen.getByTestId("review-back-queue"))
    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/portal-pruebas/revision")
    })
    expect(api.unlockReview).toHaveBeenCalledWith(SESSION_ID)
  })
})
