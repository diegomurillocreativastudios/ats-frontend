import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  acceptPsychometricTests,
  confirmPsychometricDraft,
  deactivateVacancyAssessmentLink,
  discardPsychometricDraft,
  getVacancyPsychometricProfile,
  isValidExpectedLevels,
  normalizeProfileFit,
  normalizeProfileFitCounts,
  normalizeVacancyPsychometricProfile,
  parsePsychometricProfileError,
  removePsychometricProfileTest,
  requestPsychometricAiDraft,
  requestPsychometricTestRecommendation,
  saveManualPsychometricDraft,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const get = apiClient.get as ReturnType<typeof vi.fn>
const post = apiClient.post as ReturnType<typeof vi.fn>
const put = apiClient.put as ReturnType<typeof vi.fn>
const patch = apiClient.patch as ReturnType<typeof vi.fn>
const del = apiClient.delete as ReturnType<typeof vi.fn>

const VACANCY = "0f9a7b6c-1d2e-4f30-8a1b-2c3d4e5f6a7b"
const BASE = `/api/recruiter/vacancies/${VACANCY}/psychometric-profile`

const VERSION = {
  id: "ver-1",
  version: 2,
  status: "confirmed",
  requestText: "responsable",
  description: "Buscamos una persona responsable.",
  traits: [
    { key: "responsabilidad", name: "Responsabilidad", description: null, expectedLevels: ["high"], rationale: "RRHH" },
    { key: "calma", name: "Calma", description: "Con clientes", expectedLevels: ["high", "medium"], rationale: null },
  ],
  outOfScope: [{ text: "que sepa Excel", reason: "Habilidad técnica." }],
  isAiGenerated: true,
  aiModel: "m",
  aiPromptVersion: "v1",
  concurrencyStamp: "stamp-1",
  createdAtUtc: "2026-12-01T12:00:00Z",
  updatedAtUtc: "2026-12-01T12:05:00Z",
  confirmedByUserId: "u1",
  confirmedAtUtc: "2026-12-01T12:05:00Z",
}

const DTO = {
  vacancyId: VACANCY,
  editable: true,
  draft: null,
  current: VERSION,
  tests: [
    {
      linkId: "l1",
      testId: "t1",
      testVersionId: "tv1",
      title: "Responsabilidad",
      itemCount: 24,
      durationMinutes: 10,
      maxAttempts: 1,
      isActive: true,
      autoAssign: false,
      sent: false,
      reason: "Mide responsabilidad",
      mappings: [
        {
          traitKey: "calma",
          traitName: "Calma",
          traitExpectedLevels: ["high"],
          scaleKey: "neuroticism",
          scaleName: "Neuroticismo",
          expectedLevels: ["low"],
        },
      ],
    },
  ],
  uncoveredTraitKeys: ["x"],
  uncoveredTraits: [{ traitKey: "x", traitName: "X" }],
  limits: {
    requestMaxLength: 1000,
    feedbackMaxLength: 400,
    descriptionMaxLength: 900,
    traitNameMaxLength: 50,
    traitTextMaxLength: 300,
    maxTraits: 6,
    maxRecommendedTests: 2,
    maxTotalMinutes: 30,
  },
  recommendation: {
    profileVersion: 2,
    summary: "Dos pruebas.",
    tests: [
      {
        testId: "t2",
        title: "Estabilidad",
        description: "Evalúa presión",
        isTemplate: true,
        state: "available",
        linkId: null,
        itemCount: 24,
        minimumMinutes: 6,
        minutes: 6,
        maxAttempts: 1,
        reason: "Mide calma",
        mappings: [],
      },
      { testId: "t3", title: "Otra", state: "raro", minimumMinutes: 5, minutes: 7, maxAttempts: 2 },
    ],
    uncovered: [{ traitKey: "x", traitName: "X" }],
    totalMinutes: 16,
    maxTotalMinutes: 45,
    exceedsMaxMinutes: false,
    isAiGenerated: true,
    model: "m",
    promptVersion: "p",
    generatedAtUtc: "2026-12-01T12:10:00Z",
    generatedByUserId: "u1",
  },
  testsReviewSuggested: true,
}

beforeEach(() => {
  for (const mock of [get, post, put, patch, del]) mock.mockReset()
})

describe("normalizeVacancyPsychometricProfile", () => {
  it("normaliza el DTO completo", () => {
    const profile = normalizeVacancyPsychometricProfile(DTO)
    expect(profile?.editable).toBe(true)
    expect(profile?.draft).toBeNull()
    expect(profile?.current?.status).toBe("confirmed")
    expect(profile?.current?.traits).toHaveLength(2)
    expect(profile?.limits.maxTraits).toBe(6)
    expect(profile?.uncoveredTraits).toEqual([{ traitKey: "x", traitName: "X" }])
    expect(profile?.testsReviewSuggested).toBe(true)
  })

  it("ordena niveles bajo → medio → alto", () => {
    const profile = normalizeVacancyPsychometricProfile(DTO)
    expect(profile?.current?.traits[1].expectedLevels).toEqual(["medium", "high"])
  })

  it("conserva el nivel del rasgo y el de la escala por separado", () => {
    const mapping = normalizeVacancyPsychometricProfile(DTO)?.tests[0].mappings[0]
    expect(mapping?.traitExpectedLevels).toEqual(["high"])
    expect(mapping?.expectedLevels).toEqual(["low"])
    expect(mapping?.scaleName).toBe("Neuroticismo")
  })

  it("un estado de recomendación desconocido cae en available", () => {
    const rec = normalizeVacancyPsychometricProfile(DTO)?.recommendation
    expect(rec?.tests.map((t) => t.state)).toEqual(["available", "available"])
    expect(rec?.tests[1].minutes).toBe(7)
  })

  it("trata como null los campos nuevos si el back no está desplegado", () => {
    const profile = normalizeVacancyPsychometricProfile({ vacancyId: VACANCY })
    expect(profile?.draft).toBeNull()
    expect(profile?.current).toBeNull()
    expect(profile?.recommendation).toBeNull()
    expect(profile?.tests).toEqual([])
    expect(profile?.testsReviewSuggested).toBe(false)
    expect(profile?.limits.requestMaxLength).toBe(1500)
  })

  it("devuelve null sin vacancyId", () => {
    expect(normalizeVacancyPsychometricProfile({})).toBeNull()
    expect(normalizeVacancyPsychometricProfile(null)).toBeNull()
  })
})

describe("niveles esperados", () => {
  it("acepta uno o dos vecinos y rechaza el resto", () => {
    expect(isValidExpectedLevels(["low"])).toBe(true)
    expect(isValidExpectedLevels(["medium", "high"])).toBe(true)
    expect(isValidExpectedLevels(["low", "high"])).toBe(false)
    expect(isValidExpectedLevels(["low", "medium", "high"])).toBe(false)
    expect(isValidExpectedLevels([])).toBe(false)
  })
})

describe("parsePsychometricProfileError", () => {
  const apiError = (status: number, body: unknown) => Object.assign(new Error("x"), { status, body })

  it("lee código, fieldErrors y outOfScope", () => {
    const parsed = parsePsychometricProfileError(
      apiError(422, {
        error: "Solo personalidad",
        code: "not_psychometric",
        outOfScope: [{ text: "Excel", reason: "Técnico" }],
      }),
    )
    expect(parsed.code).toBe("not_psychometric")
    expect(parsed.message).toBe("Solo personalidad")
    expect(parsed.outOfScope).toEqual([{ text: "Excel", reason: "Técnico" }])
  })

  it("no expone el mensaje en inglés de otros códigos", () => {
    const parsed = parsePsychometricProfileError(apiError(409, { error: "Stale", code: "stale_profile" }))
    expect(parsed.message).toBeNull()
  })

  it("lee errores por campo con su código", () => {
    const parsed = parsePsychometricProfileError(
      apiError(400, {
        code: null,
        fieldErrors: [{ field: "traits[0].expectedLevels", message: "Choose", code: "invalid_levels" }],
      }),
    )
    expect(parsed.code).toBeNull()
    expect(parsed.fieldErrors).toEqual([{ field: "traits[0].expectedLevels", code: "invalid_levels" }])
  })

  it("un 404 sin cuerpo es not_found", () => {
    expect(parsePsychometricProfileError(apiError(404, undefined)).code).toBe("not_found")
  })

  it("un error sin forma conocida no rompe", () => {
    const parsed = parsePsychometricProfileError(new Error("boom"))
    expect(parsed).toMatchObject({ status: null, code: null, fieldErrors: [], outOfScope: [] })
  })
})

describe("endpoints", () => {
  it("GET 3.1 pide el estado y lo normaliza", async () => {
    get.mockResolvedValue(DTO)
    const profile = await getVacancyPsychometricProfile(VACANCY)
    expect(get).toHaveBeenCalledWith(BASE)
    expect(profile.current?.version).toBe(2)
  })

  it("lanza si la respuesta no es un perfil", async () => {
    get.mockResolvedValue({})
    await expect(getVacancyPsychometricProfile(VACANCY)).rejects.toThrow()
  })

  it("POST 3.2 manda requestText, feedback y concurrencyStamp", async () => {
    post.mockResolvedValue(DTO)
    await requestPsychometricAiDraft(VACANCY, { feedback: "agrega presión", concurrencyStamp: "s" })
    expect(post).toHaveBeenCalledWith(`${BASE}/ai-draft`, {
      requestText: null,
      feedback: "agrega presión",
      concurrencyStamp: "s",
    })
  })

  it("PUT 3.3 conserva la key existente, manda vacía la nueva y ordena niveles", async () => {
    put.mockResolvedValue(DTO)
    await saveManualPsychometricDraft(VACANCY, {
      description: "Desc",
      concurrencyStamp: "s",
      traits: [
        { key: "responsabilidad", name: "Responsabilidad", description: null, expectedLevels: ["high"], rationale: null },
        { key: null, name: "Calma", description: null, expectedLevels: ["high", "medium"], rationale: null },
      ],
    })
    const body = put.mock.calls[0][1]
    expect(put.mock.calls[0][0]).toBe(`${BASE}/draft`)
    expect(body.traits[0].key).toBe("responsabilidad")
    expect(body.traits[1].key).toBe("")
    expect(body.traits[1].expectedLevels).toEqual(["medium", "high"])
    expect(body.requestText).toBeNull()
  })

  it("DELETE 3.4 y POST 3.5", async () => {
    del.mockResolvedValue(DTO)
    post.mockResolvedValue(DTO)
    await discardPsychometricDraft(VACANCY)
    expect(del).toHaveBeenCalledWith(`${BASE}/draft`)
    await confirmPsychometricDraft(VACANCY, "stamp")
    expect(post).toHaveBeenCalledWith(`${BASE}/confirm`, { concurrencyStamp: "stamp" })
  })

  it("POST 3.6 no manda cuerpo útil", async () => {
    post.mockResolvedValue(DTO)
    await requestPsychometricTestRecommendation(VACANCY)
    expect(post).toHaveBeenCalledWith(`${BASE}/ai-test-recommendation`, {})
  })

  it("POST 3.7 completa los campos opcionales con null y autoAssign false", async () => {
    post.mockResolvedValue(DTO)
    await acceptPsychometricTests(VACANCY, [
      { testId: "t2", durationMinutes: 8, maxAttempts: 2, autoAssign: true, instructionsIntro: "Hola" },
      { testId: "t1" },
    ])
    expect(post).toHaveBeenCalledWith(`${BASE}/tests/accept`, {
      items: [
        { testId: "t2", title: null, instructionsIntro: "Hola", durationMinutes: 8, maxAttempts: 2, autoAssign: true },
        { testId: "t1", title: null, instructionsIntro: null, durationMinutes: null, maxAttempts: null, autoAssign: false },
      ],
    })
  })

  it("DELETE 3.8 quita la prueba por linkId", async () => {
    del.mockResolvedValue(DTO)
    await removePsychometricProfileTest(VACANCY, "link 1")
    expect(del).toHaveBeenCalledWith(`${BASE}/tests/link%201`)
  })

  it("3.9 usa el endpoint existente", async () => {
    del.mockResolvedValue({})
    await deactivateVacancyAssessmentLink(VACANCY, "l1")
    expect(del).toHaveBeenCalledWith(`/api/recruiter/vacancies/${VACANCY}/assessments/l1`)
  })

  it("POST 3.7 manda autoAssignStageId solo si viene (null = default)", async () => {
    post.mockResolvedValue(DTO)
    await acceptPsychometricTests(VACANCY, [
      { testId: "a", autoAssign: true, autoAssignStageId: "s1" },
      { testId: "b", autoAssign: true, autoAssignStageId: null },
      { testId: "c", autoAssign: true },
    ])
    const items = post.mock.calls.at(-1)?.[1].items
    expect(items[0].autoAssignStageId).toBe("s1")
    expect(items[1]).toHaveProperty("autoAssignStageId", null)
    expect(items[2]).not.toHaveProperty("autoAssignStageId")
  })
})

describe("profileFit", () => {
  it("normaliza los conteos del listado", () => {
    expect(
      normalizeProfileFitCounts({ profileVersion: 2, total: 6, inside: 3, exceeds: 1, outside: 1, borderline: 1, notMeasured: 0 }),
    ).toEqual({ profileVersion: 2, total: 6, inside: 3, exceeds: 1, outside: 1, borderline: 1, notMeasured: 0 })
    // Un back anterior sin `exceeds` no rompe: cuenta 0.
    expect(normalizeProfileFitCounts({ profileVersion: 1, total: 2, inside: 2 })?.exceeds).toBe(0)
    expect(normalizeProfileFitCounts(null)).toBeNull()
    expect(normalizeProfileFitCounts({})).toBeNull()
  })

  const FIT = {
    profileVersion: 2,
    profileDescription: "Perfil",
    total: 3,
    inside: 1,
    exceeds: 0,
    outside: 0,
    borderline: 0,
    notMeasured: 2,
    traits: [
      {
        traitKey: "responsabilidad",
        traitName: "Responsabilidad",
        expectedLevels: ["high"],
        status: "inside",
        scales: [
          { scaleKey: "conscientiousness", displayName: "Responsabilidad", percent: 75, level: "high", expectedLevels: ["high"], status: "inside", withinExpected: true },
        ],
      },
      { traitKey: "calma", traitName: "Calma", expectedLevels: ["high"], status: "not_measured", scales: [] },
      {
        traitKey: "apertura",
        traitName: "Apertura",
        expectedLevels: ["medium"],
        status: "not_measured",
        scales: [
          { scaleKey: "openness", displayName: "openness", percent: null, level: null, expectedLevels: ["medium"], status: "inside", withinExpected: null },
        ],
      },
    ],
  }

  it("normaliza el detalle por rasgo", () => {
    const fit = normalizeProfileFit(FIT)
    expect(fit?.total).toBe(3)
    expect(fit?.traits).toHaveLength(3)
    expect(fit?.traits[0].scales[0]).toMatchObject({ percent: 75, level: "high", status: "inside" })
  })

  it("not_measured: escala sin resultado no muestra la clave como nombre", () => {
    const scale = normalizeProfileFit(FIT)?.traits[2].scales[0]
    expect(scale?.displayName).toBeNull()
    expect(scale?.status).toBe("not_measured")
  })

  it("not_measured: scales vacío se conserva", () => {
    expect(normalizeProfileFit(FIT)?.traits[1].scales).toEqual([])
  })

  it("devuelve null cuando no aplica", () => {
    expect(normalizeProfileFit(null)).toBeNull()
    expect(normalizeProfileFit({ traits: [] })).toBeNull()
  })
})
