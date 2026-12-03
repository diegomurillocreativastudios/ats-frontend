import { describe, it, expect, vi, beforeEach } from "vitest"
import { apiClient } from "@/lib/api"
import {
  getPublicTake,
  getPublicTakeErrorCode,
  normalizePublicTake,
  savePublicTakeAnswer,
  startPublicTake,
  submitPublicTake,
  toAnswerJson,
} from "@/lib/api/public-assessment-take"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), request: vi.fn() },
}))

const RAW = {
  assignmentId: "as1",
  title: "SQL",
  instructions: "Lee bien",
  durationMinutes: 30,
  maxAttempts: 1,
  attemptsUsed: 0,
  expiresAtUtc: "2026-12-10T22:22:47Z",
  serverNowUtc: "2026-11-26T22:00:00Z",
  remainingSeconds: null,
  assignmentStatus: "Pending",
  sessionId: null,
  sessionStatus: null,
  deadlineAtUtc: null,
  canAnswer: true,
  questions: [
    {
      versionQuestionId: "q2",
      sortOrder: 2,
      type: "MultipleChoice",
      prompt: "Elige",
      options: [
        { optionId: "o3", label: "C", value: "c", sortOrder: 1 },
        { optionId: "o4", label: "D", value: "d", sortOrder: 2 },
      ],
    },
    {
      versionQuestionId: "q1",
      sortOrder: 1,
      type: "Likert",
      prompt: "Me gusta",
      options: [
        { optionId: "o2", label: "2", value: "2", sortOrder: 2 },
        { optionId: "o1", label: "1", value: "1", sortOrder: 1 },
      ],
    },
    { versionQuestionId: "q3", sortOrder: 3, type: "OpenText", prompt: "Explica", options: [] },
    { versionQuestionId: "q4", sortOrder: 4, type: "ShortText", prompt: "Palabra", options: [] },
  ],
  answers: [
    {
      versionQuestionId: "q2",
      answerJson: '{"optionIds":["o3"]}',
      savedAtUtc: "2026-11-26T22:01:00Z",
    },
  ],
}

describe("public-assessment-take", () => {
  beforeEach(() => vi.clearAllMocks())

  it("normaliza preguntas en orden y mapea tipos al formulario existente", () => {
    const take = normalizePublicTake(RAW)!
    expect(take.questions.map((q) => q.id)).toEqual(["q1", "q2", "q3", "q4"])
    expect(take.questions[0]).toMatchObject({
      kind: "likert", // T2851 CA-1: Likert usa su propia escala (antes single_choice)
      options: [{ id: "o1", value: "o1" }, { id: "o2", value: "o2" }],
    })
    expect(take.questions[1].kind).toBe("multiple_choice")
    expect(take.questions[2].kind).toBe("open")
    expect(take.questions[3].kind).toBe("short_text")
    expect(take.answers).toEqual({ q2: ["o3"] })
    expect(take.assignmentStatus).toBe("pending")
  })

  it("convierte la respuesta de la UI al answerJson del backend", () => {
    expect(JSON.parse(toAnswerJson("single_choice", "o1"))).toEqual({ optionId: "o1" })
    expect(JSON.parse(toAnswerJson("multiple_choice", ["o3", "o4"]))).toEqual({
      optionIds: ["o3", "o4"],
    })
    expect(JSON.parse(toAnswerJson("open", "  hola "))).toEqual({ text: "hola" })
    expect(JSON.parse(toAnswerJson("short_text", "x"))).toEqual({ text: "x" })
  })

  it("llama a los endpoints anónimos con el token en la ruta", async () => {
    vi.mocked(apiClient.get).mockResolvedValue(RAW)
    vi.mocked(apiClient.request).mockResolvedValue({
      sessionId: "s1",
      attemptNumber: 1,
      startedAtUtc: "x",
      deadlineAtUtc: "2026-11-26T22:30:00Z",
      status: "InProgress",
    })
    vi.mocked(apiClient.put).mockResolvedValue({})
    await getPublicTake("a/b")
    expect(apiClient.get).toHaveBeenCalledWith("/api/assessments/take/a%2Fb")
    const session = await startPublicTake("tok")
    // T2799: el start viaja por request para poder llevar X-Take-Device.
    expect(apiClient.request).toHaveBeenCalledWith(
      "/api/assessments/take/tok/start",
      expect.objectContaining({ method: "POST", body: "{}" }),
    )
    expect(session.deadlineAtUtc).toBe("2026-11-26T22:30:00Z")
    await savePublicTakeAnswer("tok", "q1", "single_choice", "o1")
    expect(apiClient.put).toHaveBeenCalledWith("/api/assessments/take/tok/answers/q1", {
      answerJson: '{"optionId":"o1"}',
    })
    await submitPublicTake("tok")
    expect(apiClient.post).toHaveBeenLastCalledWith("/api/assessments/take/tok/submit", {})
  })

  it("T2799: manda X-Take-Device en el start y no revienta sin almacenamiento", async () => {
    vi.mocked(apiClient.request).mockResolvedValue({ sessionId: "s1" })
    window.localStorage.setItem("take-device-id", "dev-1")
    await startPublicTake("tok")
    expect(vi.mocked(apiClient.request).mock.calls[0][1]).toMatchObject({
      headers: { "X-Take-Device": "dev-1" },
    })
    window.localStorage.removeItem("take-device-id")
  })

  it("T2799: lee canResume, isResumed y las respuestas bloqueadas", () => {
    const take = normalizePublicTake({
      ...RAW,
      canResume: true,
      isResumed: true,
      answers: [
        { versionQuestionId: "q2", answerJson: '{"optionIds":["o3"]}', isLocked: true },
        { versionQuestionId: "q3", answerJson: '{"text":"hola"}', isLocked: false },
      ],
    })!
    expect(take.canResume).toBe(true)
    expect(take.isResumed).toBe(true)
    expect(take.lockedIds).toEqual(["q2"])
    expect(normalizePublicTake(RAW)!.canResume).toBe(false)
    expect(normalizePublicTake(RAW)!.lockedIds).toEqual([])
  })

  it("T2799: answer_locked es un code conocido", () => {
    expect(getPublicTakeErrorCode({ status: 422, body: { code: "answer_locked" } })).toBe("answer_locked")
  })

  it("lee el code del error", () => {
    expect(getPublicTakeErrorCode({ status: 410, body: { code: "assessment_expired" } })).toBe(
      "assessment_expired",
    )
    expect(getPublicTakeErrorCode({ status: 429, body: {} })).toBe("rate_limited")
    expect(getPublicTakeErrorCode({ status: 404, body: {} })).toBe("link_invalid")
    expect(getPublicTakeErrorCode(new Error("x"))).toBe("unknown")
  })
})
