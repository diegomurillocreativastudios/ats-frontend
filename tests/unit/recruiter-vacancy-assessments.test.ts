import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  createAndLinkPath,
  createAndLinkVacancyAssessment,
  getVacancyAssessmentErrorCode,
  getVacancyAssessmentFieldErrors,
  normalizeCreateAndLinkResult,
  normalizeVacancyAssessmentLink,
  resolveVacancyAssessmentErrorMessage,
} from "@/lib/api/recruiter-vacancy-assessments"
import { apiClient } from "@/lib/api"
import type { AssessmentQuestionView } from "@/lib/api/recruiter-assessments-tests"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

const postMock = apiClient.post as ReturnType<typeof vi.fn>

const QUESTION: AssessmentQuestionView = {
  id: "q-1",
  kind: "single_choice",
  prompt: "¿Qué es una promesa en JavaScript?",
  options: [
    { id: "opt-a", label: "Un objeto asíncrono" },
    { id: "opt-b", label: "Un bucle" },
  ],
  correctOptionId: "opt-a",
  points: 1,
}

const OK_RESPONSE = {
  test: {
    id: "test-1",
    title: "Fundamentos de JavaScript",
    description: "Evaluación técnica básica.",
    type: "Technical",
    status: "Published",
    createdAtUtc: "2026-11-18T10:00:00.000Z",
    versions: [
      {
        id: "ver-1",
        versionNumber: 1,
        publishedAtUtc: "2026-11-18T10:00:00.000Z",
        durationMinutes: 30,
        maxAttempts: 1,
      },
    ],
    openDraft: null,
  },
  link: {
    id: "link-1",
    vacancyId: "vac-99",
    assessmentTestVersionId: "ver-1",
    isActive: true,
    linkedAtUtc: "2026-11-18T10:00:00.000Z",
  },
}

function apiError(status: number, body: unknown) {
  const error = new Error("request failed") as Error & {
    status: number
    body: unknown
  }
  error.status = status
  error.body = body
  return error
}

beforeEach(() => {
  postMock.mockReset()
})

describe("createAndLinkPath", () => {
  it("apunta al endpoint atómico de la vacante", () => {
    expect(createAndLinkPath("vac-99")).toBe(
      "/api/recruiter/vacancies/vac-99/assessments/create-and-link",
    )
  })

  it("codifica el id de la vacante", () => {
    expect(createAndLinkPath("vac 99/raro")).toBe(
      "/api/recruiter/vacancies/vac%2099%2Fraro/assessments/create-and-link",
    )
  })
})

describe("createAndLinkVacancyAssessment", () => {
  it("manda el payload del modal sin ownerCompanyId ni vacante en el body", async () => {
    postMock.mockResolvedValue(OK_RESPONSE)

    await createAndLinkVacancyAssessment("vac-99", {
      title: "Fundamentos de JavaScript",
      description: "Evaluación técnica básica.",
      instructions: "Responde las preguntas.",
      durationMinutes: 30,
      maxAttempts: 1,
      questions: [QUESTION],
    })

    expect(postMock).toHaveBeenCalledTimes(1)
    const [path, body] = postMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ]
    expect(path).toBe(
      "/api/recruiter/vacancies/vac-99/assessments/create-and-link",
    )
    expect(body).toMatchObject({
      title: "Fundamentos de JavaScript",
      description: "Evaluación técnica básica.",
      type: "Technical",
      instructions: "Responde las preguntas.",
      durationMinutes: 30,
      maxAttempts: 1,
    })
    expect(body).not.toHaveProperty("ownerCompanyId")
    expect(body).not.toHaveProperty("vacancyId")
    expect(Array.isArray(body.questions)).toBe(true)
    expect((body.questions as unknown[]).length).toBe(1)
  })

  it("serializa las preguntas igual que el modal del Portal Pruebas", async () => {
    postMock.mockResolvedValue(OK_RESPONSE)

    await createAndLinkVacancyAssessment("vac-99", {
      title: "T",
      description: "D",
      instructions: "I",
      questions: [QUESTION],
    })

    const [, body] = postMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ]
    expect((body.questions as Record<string, unknown>[])[0]).toMatchObject({
      type: "SingleChoice",
      prompt: "¿Qué es una promesa en JavaScript?",
      points: 1,
    })
  })

  it("marca las preguntas reutilizadas con questionId", async () => {
    postMock.mockResolvedValue(OK_RESPONSE)

    await createAndLinkVacancyAssessment("vac-99", {
      title: "T",
      description: "D",
      instructions: "I",
      questions: [QUESTION],
      linkQuestionIds: new Set(["q-1"]),
    })

    const [, body] = postMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ]
    expect((body.questions as Record<string, unknown>[])[0]).toMatchObject({
      questionId: "q-1",
    })
  })

  it("omite durationMinutes y maxAttempts cuando no se indican", async () => {
    postMock.mockResolvedValue(OK_RESPONSE)

    await createAndLinkVacancyAssessment("vac-99", {
      title: "T",
      description: "D",
      instructions: "I",
      questions: [QUESTION],
    })

    const [, body] = postMock.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ]
    expect(body).not.toHaveProperty("durationMinutes")
    expect(body).not.toHaveProperty("maxAttempts")
  })

  it("devuelve la prueba publicada y el vínculo normalizado", async () => {
    postMock.mockResolvedValue(OK_RESPONSE)

    const result = await createAndLinkVacancyAssessment("vac-99", {
      title: "T",
      description: "D",
      instructions: "I",
      questions: [QUESTION],
    })

    expect(result.test.test.id).toBe("test-1")
    expect(result.test.test.lifecycleStatus).toBe("published")
    expect(result.link).toEqual({
      id: "link-1",
      vacancyId: "vac-99",
      testVersionId: "ver-1",
      active: true,
      linkedAt: "2026-11-18T10:00:00.000Z",
    })
  })

  it("no llama al backend sin id de vacante", async () => {
    await expect(
      createAndLinkVacancyAssessment("  ", {
        title: "T",
        description: "D",
        instructions: "I",
        questions: [QUESTION],
      }),
    ).rejects.toThrow("not_found")
    expect(postMock).not.toHaveBeenCalled()
  })

  it("falla si la respuesta no trae vínculo", async () => {
    postMock.mockResolvedValue({ test: OK_RESPONSE.test })
    await expect(
      createAndLinkVacancyAssessment("vac-99", {
        title: "T",
        description: "D",
        instructions: "I",
        questions: [QUESTION],
      }),
    ).rejects.toThrow("Respuesta de creación y vinculación inválida")
  })
})

describe("normalizeVacancyAssessmentLink", () => {
  it("acepta testVersionId y PascalCase", () => {
    expect(
      normalizeVacancyAssessmentLink({
        Id: "link-2",
        VacancyId: "vac-1",
        TestVersionId: "ver-9",
        Active: false,
        CreatedAtUtc: "2026-11-01T00:00:00.000Z",
      }),
    ).toEqual({
      id: "link-2",
      vacancyId: "vac-1",
      testVersionId: "ver-9",
      active: false,
      linkedAt: "2026-11-01T00:00:00.000Z",
    })
  })

  it("asume activo cuando el vínculo recién creado no lo declara", () => {
    expect(
      normalizeVacancyAssessmentLink({ id: "l", testVersionId: "v" })?.active,
    ).toBe(true)
  })

  it("descarta filas sin id de versión", () => {
    expect(normalizeVacancyAssessmentLink({ id: "l" })).toBeNull()
    expect(normalizeVacancyAssessmentLink(null)).toBeNull()
  })
})

describe("normalizeCreateAndLinkResult", () => {
  it("devuelve null sin prueba o sin vínculo", () => {
    expect(normalizeCreateAndLinkResult({ link: OK_RESPONSE.link })).toBeNull()
    expect(normalizeCreateAndLinkResult(null)).toBeNull()
  })
})

describe("getVacancyAssessmentErrorCode", () => {
  it("reconoce los códigos del contrato", () => {
    expect(
      getVacancyAssessmentErrorCode(apiError(400, { code: "vacancy_closed" })),
    ).toBe("vacancy_closed")
    expect(
      getVacancyAssessmentErrorCode(
        apiError(400, { code: "questions_required" }),
      ),
    ).toBe("questions_required")
  })

  it("normaliza códigos PascalCase del servicio", () => {
    expect(
      getVacancyAssessmentErrorCode(apiError(409, { code: "DuplicateLink" })),
    ).toBe("duplicate_link")
  })

  it("deriva el código del status cuando no viene en el body", () => {
    expect(getVacancyAssessmentErrorCode(apiError(403, {}))).toBe("forbidden")
    expect(getVacancyAssessmentErrorCode(apiError(404, {}))).toBe("not_found")
    expect(getVacancyAssessmentErrorCode(apiError(409, {}))).toBe(
      "duplicate_link",
    )
  })

  it("no inventa código para errores desconocidos", () => {
    expect(getVacancyAssessmentErrorCode(apiError(500, {}))).toBeNull()
    expect(getVacancyAssessmentErrorCode("boom")).toBeNull()
  })
})

describe("getVacancyAssessmentFieldErrors", () => {
  it("mapea field y message con notación de índices", () => {
    expect(
      getVacancyAssessmentFieldErrors(
        apiError(400, {
          code: "validation",
          errors: [
            {
              field: "questions[0].options",
              message: "Exactly one option must be correct.",
            },
            { field: "title", message: "Required." },
          ],
        }),
      ),
    ).toEqual([
      {
        field: "questions[0].options",
        message: "Exactly one option must be correct.",
      },
      { field: "title", message: "Required." },
    ])
  })

  it("devuelve lista vacía sin errors[]", () => {
    expect(getVacancyAssessmentFieldErrors(apiError(400, {}))).toEqual([])
  })
})

describe("resolveVacancyAssessmentErrorMessage", () => {
  const t = (key: string) => `i18n:${key}`

  it("traduce los códigos conocidos", () => {
    expect(
      resolveVacancyAssessmentErrorMessage(
        apiError(400, { code: "vacancy_closed" }),
        t,
      ),
    ).toBe("i18n:errors.vacancy_closed")
    expect(
      resolveVacancyAssessmentErrorMessage(apiError(403, {}), t),
    ).toBe("i18n:errors.forbidden")
  })

  it("pinta los mensajes por campo de un 400 validation", () => {
    expect(
      resolveVacancyAssessmentErrorMessage(
        apiError(400, {
          code: "validation",
          errors: [
            { field: "title", message: "Required." },
            { field: "durationMinutes", message: "Out of range." },
          ],
        }),
        t,
      ),
    ).toBe("Required. Out of range.")
  })
})
