import { describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  buildAssessmentTestsQuery,
  buildReusableQuestionsQuery,
  createAssessmentTest,
  getAssessmentApiErrorCode,
  listReusableQuestions,
  normalizeAssessmentQuestion,
  normalizeAssessmentTest,
  normalizeAssessmentTestDetail,
  normalizeAssessmentTestsList,
  normalizeAssessmentVersion,
  normalizeVersionSnapshot,
  publishAssessmentTest,
  resolveAssessmentErrorMessage,
  updateAssessmentTest,
} from "@/lib/api/recruiter-assessments-tests"
import type { MockQuestion } from "@/lib/pruebas/types"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

describe("buildAssessmentTestsQuery", () => {
  it("omits empty filters", () => {
    expect(buildAssessmentTestsQuery({})).toBe("")
  })

  it("maps FE filters to API query params", () => {
    const qs = buildAssessmentTestsQuery({
      type: "technical",
      status: "draft",
      q: "logic",
      ownerCompanyId: "c1",
      page: 2,
      pageSize: 20,
    })
    const params = new URLSearchParams(qs.slice(1))
    expect(params.get("type")).toBe("Technical")
    expect(params.get("status")).toBe("Draft")
    expect(params.get("q")).toBe("logic")
    expect(params.get("ownerCompanyId")).toBe("c1")
    expect(params.get("page")).toBe("2")
    expect(params.get("pageSize")).toBe("20")
  })
})

describe("normalizeAssessmentTest", () => {
  it("maps type/status/ownerCompanyId", () => {
    const test = normalizeAssessmentTest({
      id: "t1",
      title: "JS",
      description: "desc",
      type: "Technical",
      status: "Published",
      ownerCompanyId: "co-1",
      draftVersionNumber: 2,
      createdAtUtc: "2026-10-01T00:00:00Z",
    })
    expect(test).toMatchObject({
      id: "t1",
      kind: "technical",
      lifecycleStatus: "published",
      companyId: "co-1",
      draftVersion: 2,
      createdAt: "2026-10-01T00:00:00Z",
    })
  })

  it("keeps CreatedAtUtc and created_at without inventing epoch", () => {
    expect(
      normalizeAssessmentTest({
        id: "pascal",
        title: "Pascal",
        CreatedAtUtc: "2026-03-02T15:04:00Z",
      })?.createdAt,
    ).toBe("2026-03-02T15:04:00Z")
    expect(
      normalizeAssessmentTest({
        id: "snake",
        title: "Snake",
        created_at: "2026-04-03T08:00:00Z",
      })?.createdAt,
    ).toBe("2026-04-03T08:00:00Z")
    expect(
      normalizeAssessmentTest({
        id: "missing",
        title: "Missing",
      })?.createdAt,
    ).toBe("")
  })
})

describe("normalizeAssessmentVersion", () => {
  it("treats unpublished as draft without publishedAt", () => {
    const version = normalizeAssessmentVersion({
      id: "v1",
      testId: "t1",
      versionNumber: 1,
      instructions: "Go",
      durationMinutes: 30,
      maxAttempts: 2,
      isPublished: false,
      questionIds: ["q1"],
    })
    expect(version?.publishedAt).toBeUndefined()
    expect(version?.questionIds).toEqual(["q1"])
  })
})

describe("normalizeAssessmentQuestion", () => {
  it("maps OpenText to open", () => {
    const question = normalizeAssessmentQuestion({
      id: "q1",
      type: "OpenText",
      prompt: "Explain",
      rubric: "Clear",
      maxPoints: 5,
    })
    expect(question).toMatchObject({
      kind: "open",
      maxPoints: 5,
    })
  })

  it("maps OpenText points to maxPoints when maxPoints is absent", () => {
    const question = normalizeAssessmentQuestion({
      id: "q-open",
      type: "OpenText",
      prompt: "Explain",
      rubric: "Clear",
      points: 5,
    })
    expect(question).toMatchObject({
      kind: "open",
      rubric: "Clear",
      maxPoints: 5,
    })
  })

  it("keeps an explicit true/false answer", () => {
    const question = normalizeAssessmentQuestion({
      id: "q-tf",
      type: "TrueFalse",
      prompt: "True?",
      correct: true,
      points: 1,
      options: [
        { id: "o1", value: "true", isCorrect: false },
        { id: "o2", value: "false", isCorrect: true },
      ],
    })
    expect(question).toMatchObject({ kind: "true_false", correct: true })
  })

  it("reads true/false from the option whose value is true", () => {
    const question = normalizeAssessmentQuestion({
      questionId: "q-tf",
      versionQuestionId: "vq-tf",
      type: "TrueFalse",
      prompt: "¿Sí?",
      points: 1,
      options: [
        { id: "o1", label: "Verdadero", value: "true", isCorrect: false },
        { id: "o2", label: "Falso", value: "false", isCorrect: true },
      ],
    })
    expect(question).toMatchObject({
      id: "q-tf",
      versionQuestionId: "vq-tf",
      kind: "true_false",
      correct: false,
      points: 1,
    })
  })

  it("reads link ids from the wrapper when content is nested under question", () => {
    const question = normalizeAssessmentQuestion({
      id: "link-1",
      questionId: "q-nested",
      versionQuestionId: "vq-nested",
      question: {
        type: "SingleChoice",
        prompt: "Capital?",
        points: 1,
        options: [
          { id: "o1", label: "París", value: "París", isCorrect: true },
          { id: "o2", label: "Lyon", value: "Lyon", isCorrect: false },
        ],
      },
    })
    expect(question).toMatchObject({
      id: "q-nested",
      versionQuestionId: "vq-nested",
      kind: "single_choice",
      prompt: "Capital?",
      correctOptionId: "o1",
    })
  })

  it("maps dimensionKey and reverseScored for Likert", () => {
    const question = normalizeAssessmentQuestion({
      id: "qL",
      type: "Likert",
      prompt: "Agree?",
      dimensionKey: "Focus",
      reverseScored: true,
    })
    expect(question).toMatchObject({
      kind: "likert",
      dimension: "Focus",
      reversed: true,
    })
  })
})

describe("normalizeAssessmentTestDetail", () => {
  it("prefers openDraft questions as current", () => {
    const detail = normalizeAssessmentTestDetail({
      id: "t1",
      title: "Test",
      description: "d",
      type: "Psychometric",
      status: "Draft",
      createdAtUtc: "2026-10-01T00:00:00Z",
      openDraft: {
        id: "vd",
        versionNumber: 1,
        isPublished: false,
        instructions: "i",
        durationMinutes: 20,
        maxAttempts: 1,
        questions: [
          {
            id: "qL",
            type: "Likert",
            prompt: "Agree?",
            dimension: "Focus",
            reversed: false,
          },
        ],
      },
      versions: [
        {
          id: "vp",
          versionNumber: 1,
          isPublished: true,
          publishedAtUtc: "2026-09-01T00:00:00Z",
          instructions: "old",
          durationMinutes: 20,
          maxAttempts: 1,
          questions: [],
        },
      ],
    })
    expect(detail?.openDraft?.id).toBe("vd")
    expect(detail?.currentQuestions).toHaveLength(1)
    expect(detail?.currentQuestions[0]?.kind).toBe("likert")
    expect(detail?.versions.some((version) => version.id === "vd")).toBe(true)
  })

  it("keeps a nested question that only has the wrapper id", () => {
    const detail = normalizeAssessmentTestDetail({
      id: "t1",
      title: "Prueba",
      description: "d",
      type: "Technical",
      status: "Draft",
      createdAtUtc: "2026-10-01T00:00:00Z",
      openDraft: {
        id: "vd",
        versionNumber: 1,
        isPublished: false,
        instructions: "i",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [
          {
            id: "link-1",
            question: {
              type: "SingleChoice",
              prompt: "Pregunta 1",
              points: 1,
              options: [
                { id: "a", label: "Sí", isCorrect: true },
                { id: "b", label: "No", isCorrect: false },
              ],
            },
          },
        ],
      },
    })
    expect(detail?.currentQuestions[0]).toMatchObject({
      id: "link-1",
      prompt: "Pregunta 1",
      kind: "single_choice",
    })
    expect(detail?.openDraft?.questionIds).toEqual(["link-1"])
  })

  it("reads nested Questions from a published version", () => {
    const detail = normalizeAssessmentTestDetail({
      id: "t-pub",
      title: "Published",
      description: "d",
      type: "Technical",
      status: "Published",
      createdAtUtc: "2026-10-01T00:00:00Z",
      versions: [
        {
          id: "vp",
          versionNumber: 1,
          isPublished: true,
          publishedAtUtc: "2026-10-02T00:00:00Z",
          instructions: "i",
          durationMinutes: 30,
          maxAttempts: 1,
          Questions: [
            {
              questionId: "q1",
              versionQuestionId: "vq1",
              Question: {
                type: "TrueFalse",
                prompt: "¿OK?",
                points: 1,
                options: [
                  { id: "o1", value: "true", isCorrect: true },
                  { id: "o2", value: "false", isCorrect: false },
                ],
              },
            },
          ],
        },
      ],
    })
    expect(detail?.currentQuestions).toHaveLength(1)
    expect(detail?.currentQuestions[0]).toMatchObject({
      id: "q1",
      versionQuestionId: "vq1",
      kind: "true_false",
      correct: true,
    })
  })
})

describe("normalizeAssessmentTestsList", () => {
  it("accepts items wrapper or bare array", () => {
    expect(
      normalizeAssessmentTestsList({
        items: [{ id: "a", title: "A", type: "Technical", status: "Draft" }],
      }),
    ).toHaveLength(1)
    expect(
      normalizeAssessmentTestsList([
        { id: "b", title: "B", type: "Psychometric", status: "Archived" },
      ]),
    ).toHaveLength(1)
  })

  it("keeps createdAtUtc and ignores updatedAtUtc on a summary item", () => {
    const [test] = normalizeAssessmentTestsList({
      items: [
        {
          id: "summary-1",
          title: "Resumen",
          type: "Technical",
          status: "Draft",
          createdAtUtc: "2026-01-02T03:04:00Z",
          updatedAtUtc: "2026-05-06T07:08:00Z",
        },
      ],
    })
    expect(test?.createdAt).toBe("2026-01-02T03:04:00Z")
  })
})

describe("normalizeVersionSnapshot", () => {
  it("returns questions for a published version", () => {
    const snapshot = normalizeVersionSnapshot({
      id: "v2",
      testId: "t1",
      versionNumber: 2,
      isPublished: true,
      publishedAtUtc: "2026-10-02T00:00:00Z",
      instructions: "i",
      durationMinutes: 40,
      maxAttempts: 1,
      questions: [
        {
          id: "q1",
          type: "TrueFalse",
          prompt: "True?",
          correct: true,
          points: 1,
        },
      ],
    })
    expect(snapshot?.questions).toHaveLength(1)
    expect(snapshot?.version.publishedAt).toBeTruthy()
  })
})

describe("getAssessmentApiErrorCode", () => {
  it("reads code from ApiClientError body", () => {
    const error = Object.assign(new Error("x"), {
      status: 409,
      body: { message: "Archived", code: "test_archived" },
    })
    expect(getAssessmentApiErrorCode(error)).toBe("test_archived")
  })
})

const sampleQuestion: MockQuestion = {
  id: "local-1",
  kind: "single_choice",
  prompt: "¿Cuál?",
  options: [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
  ],
  correctOptionId: "b",
  points: 2,
}

describe("buildReusableQuestionsQuery", () => {
  it("omits empty filters", () => {
    expect(buildReusableQuestionsQuery({})).toBe("")
  })

  it("maps company, search and type", () => {
    const qs = buildReusableQuestionsQuery({
      ownerCompanyId: " co-1 ",
      search: " capital ",
      type: "true_false",
    })
    const params = new URLSearchParams(qs.slice(1))
    expect(params.get("ownerCompanyId")).toBe("co-1")
    expect(params.get("search")).toBe("capital")
    expect(params.get("type")).toBe("TrueFalse")
  })
})

describe("listReusableQuestions", () => {
  it("reads the company catalog without points", async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce([
      {
        id: "q-cat",
        type: "SingleChoice",
        prompt: "Capital",
        category: "Geo",
        dimensionKey: null,
        options: [
          { id: "o1", label: "París", value: "París", isCorrect: true },
          { id: "o2", label: "Lyon", value: "Lyon", isCorrect: false },
        ],
      },
    ])

    const rows = await listReusableQuestions({
      ownerCompanyId: "co-1",
      search: "cap",
      type: "single_choice",
    })

    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/recruiter/assessments/questions?ownerCompanyId=co-1&search=cap&type=SingleChoice",
    )
    expect(rows[0]).toMatchObject({
      id: "q-cat",
      kind: "single_choice",
      prompt: "Capital",
      correctOptionId: "o1",
    })
  })
})

describe("createAssessmentTest", () => {
  it("posts content and questions and reads the 201 detail", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      id: "t1",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
      createdAtUtc: "2026-10-29T00:00:00Z",
      openDraft: {
        id: "v1",
        versionNumber: 1,
        isPublished: false,
        instructions: "Lee",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [
          {
            questionId: "q1",
            versionQuestionId: "vq1",
            type: "TrueFalse",
            prompt: "¿Sí?",
            points: 1,
            options: [
              { id: "o1", label: "Verdadero", value: "true", isCorrect: true },
              { id: "o2", label: "Falso", value: "false", isCorrect: false },
            ],
          },
        ],
      },
    })

    const detail = await createAssessmentTest({
      title: "Java",
      description: "Backend",
      kind: "technical",
      instructions: "Lee",
      durationMinutes: 45,
      maxAttempts: 1,
      questions: [sampleQuestion],
    })

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests",
      {
        title: "Java",
        description: "Backend",
        type: "Technical",
        instructions: "Lee",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [
          {
            type: "SingleChoice",
            prompt: "¿Cuál?",
            points: 2,
            options: [
              { label: "A", value: "A", isCorrect: false, weight: 1 },
              { label: "B", value: "B", isCorrect: true, weight: 1 },
            ],
          },
        ],
      },
    )
    expect(detail.test.id).toBe("t1")
    expect(detail.currentQuestions[0]).toMatchObject({
      id: "q1",
      versionQuestionId: "vq1",
      kind: "true_false",
      correct: true,
    })
  })

  it("sends ownerCompanyId only when provided", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({
      id: "t2",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
      openDraft: {
        id: "v2",
        versionNumber: 1,
        isPublished: false,
        instructions: "",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [],
      },
    })

    await createAssessmentTest({
      title: "Java",
      description: "Backend",
      kind: "technical",
      ownerCompanyId: "co-2",
      questions: [],
    })

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests",
      expect.objectContaining({ ownerCompanyId: "co-2", questions: [] }),
    )
  })

  it("rejects a 201 that is not a test detail", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({})
    await expect(
      createAssessmentTest({
        title: "Java",
        description: "Backend",
        kind: "technical",
      }),
    ).rejects.toThrow("Respuesta de creación inválida")
  })
})

describe("publishAssessmentTest", () => {
  it("returns the latest published version id, not the test id (also with no time limit)", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      id: "test-1",
      title: "IPIP",
      kind: "psychometric",
      versions: [
        { id: "ver-1", versionNumber: 1, isPublished: true, durationMinutes: 20 },
        { id: "ver-2", versionNumber: 2, isPublished: true, durationMinutes: null },
        { id: "ver-3", versionNumber: 3, isPublished: false, durationMinutes: 30 },
      ],
    })
    const version = await publishAssessmentTest("test-1")
    expect(version?.id).toBe("ver-2")
  })
})

describe("updateAssessmentTest", () => {
  it("patches metadata only when questions are omitted", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      id: "t1",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
    })

    const test = await updateAssessmentTest("t1", { title: "Java" })

    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests/t1",
      { title: "Java" },
    )
    expect(test).toMatchObject({ id: "t1", title: "Java" })
  })

  it("sends questionId only for known server ids and reads the detail", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      id: "t1",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
      openDraft: {
        id: "v1",
        versionNumber: 2,
        isPublished: false,
        instructions: "Lee",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [
          {
            questionId: "q-server",
            versionQuestionId: "vq-server",
            type: "SingleChoice",
            prompt: "¿Cuál?",
            points: 2,
            options: [
              { id: "o1", label: "A", value: "A", isCorrect: false },
              { id: "o2", label: "B", value: "B", isCorrect: true },
            ],
          },
        ],
      },
    })

    const detail = await updateAssessmentTest("t1", {
      title: "Java",
      description: "Backend",
      kind: "technical",
      instructions: "Lee",
      durationMinutes: 45,
      maxAttempts: 1,
      questions: [
        { ...sampleQuestion, id: "q-server" },
        sampleQuestion,
      ],
      serverQuestionIds: new Set(["q-server"]),
    })

    const body = vi.mocked(apiClient.patch).mock.calls.at(-1)?.[1] as {
      questions: Array<Record<string, unknown>>
    }
    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests/t1",
      expect.objectContaining({
        title: "Java",
        type: "Technical",
        instructions: "Lee",
      }),
    )
    expect(body.questions[0]).toMatchObject({
      questionId: "q-server",
      type: "SingleChoice",
      prompt: "¿Cuál?",
    })
    expect(body.questions[0]).toMatchObject({ reverseScored: false })
    expect(body.questions[1]).not.toHaveProperty("questionId")
    expect(body.questions[1]).not.toHaveProperty("reverseScored")
    expect(body.questions[1]).toMatchObject({
      type: "SingleChoice",
      prompt: "¿Cuál?",
    })
    expect(detail.currentQuestions[0]).toMatchObject({
      id: "q-server",
      versionQuestionId: "vq-server",
    })
  })

  it("sends questionId and reverseScored for catalog links only", async () => {
    vi.mocked(apiClient.post).mockResolvedValueOnce({
      id: "t1",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
      openDraft: {
        id: "v1",
        versionNumber: 1,
        isPublished: false,
        instructions: "",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [
          {
            questionId: "cat-1",
            type: "SingleChoice",
            prompt: "Guardada",
            points: 1,
            options: [
              { id: "o1", label: "A", value: "A", isCorrect: false },
              { id: "o2", label: "B", value: "B", isCorrect: true },
            ],
          },
        ],
      },
    })

    const detail = await createAssessmentTest({
      title: "Java",
      description: "Backend",
      kind: "technical",
      questions: [
        { ...sampleQuestion, id: "cat-1" },
        { ...sampleQuestion, id: "local-1", prompt: "Nueva" },
      ],
      linkQuestionIds: new Set(["cat-1"]),
    })

    const body = vi.mocked(apiClient.post).mock.calls.at(-1)?.[1] as {
      questions: Array<Record<string, unknown>>
    }
    expect(body.questions[0]).toMatchObject({
      questionId: "cat-1",
      prompt: "¿Cuál?",
      points: 2,
      reverseScored: false,
    })
    expect(body.questions[1]).not.toHaveProperty("questionId")
    expect(body.questions[1]).toMatchObject({ prompt: "Nueva" })
    expect(detail.currentQuestions[0]).toMatchObject({
      id: "cat-1",
      prompt: "Guardada",
    })
  })

  it("sends an empty question list", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({
      id: "t1",
      title: "Java",
      description: "Backend",
      type: "Technical",
      status: "Draft",
      openDraft: {
        id: "v1",
        versionNumber: 1,
        isPublished: false,
        instructions: "",
        durationMinutes: 45,
        maxAttempts: 1,
        questions: [],
      },
    })

    const detail = await updateAssessmentTest("t1", {
      questions: [],
      serverQuestionIds: new Set(),
    })

    expect(apiClient.patch).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests/t1",
      { questions: [] },
    )
    expect(detail.currentQuestions).toEqual([])
  })

  it("rejects a patch that is not a test detail when questions are sent", async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({})
    await expect(
      updateAssessmentTest("t1", { questions: [] }),
    ).rejects.toThrow("Respuesta de actualización inválida")
  })
})

describe("resolveAssessmentErrorMessage", () => {
  const translate = (key: string) => `t:${key}`

  it("joins validation error messages and does not translate the code", () => {
    const error = Object.assign(new Error("x"), {
      status: 400,
      body: {
        code: "validation",
        message: "Prompt is required.",
        errors: [
          { field: "questions[0].prompt", message: "Prompt is required." },
          { field: "title", message: "Title is required." },
        ],
      },
    })
    expect(resolveAssessmentErrorMessage(error, translate)).toBe(
      "Prompt is required. Title is required.",
    )
  })

  it("uses message when validation has no error list", () => {
    const error = Object.assign(new Error("x"), {
      status: 400,
      body: { code: "validation", message: "Title is required." },
    })
    expect(resolveAssessmentErrorMessage(error, translate)).toBe(
      "Title is required.",
    )
  })

  it("keeps translated codes ahead of the validation list", () => {
    const error = Object.assign(new Error("x"), {
      status: 400,
      body: {
        code: "questions_required",
        message: "Questions are required.",
        errors: [{ message: "Questions are required." }],
      },
    })
    expect(resolveAssessmentErrorMessage(error, translate)).toBe(
      "t:errors.questions_required",
    )
  })
})
