import { beforeEach, describe, expect, it, vi } from "vitest"

import { apiClient } from "@/lib/api"
import {
  classifyAiSuggestionError,
  requestAssessmentAiSuggestion,
} from "@/lib/api/recruiter-assessment-ai-suggestions"
import { canManageTemplate } from "@/lib/api/recruiter-assessments-templates"
import {
  normalizeAssessmentTestDetail,
  updateAssessmentTest,
} from "@/lib/api/recruiter-assessments-tests"
import {
  isIpipCatalogTemplate,
  isIpipLockedCopy,
  joinIpipInstructions,
  splitIpipInstructions,
} from "@/lib/pruebas/ipip"
import {
  ipipCopyFormFromDetail,
  ipipCopyPatch,
  validateIpipCopyForm,
  type IpipCopyForm,
} from "@/lib/pruebas/ipip-copy-editor"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

const post = apiClient.post as ReturnType<typeof vi.fn>
const patch = apiClient.patch as ReturnType<typeof vi.fn>

const OFFICIAL = "Lee cada frase.\nResponde con sinceridad."

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("api"), { status, body })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("IPIP instructions split/join (T2857)", () => {
  it("splits intro and official block joined by two line breaks", () => {
    expect(splitIpipInstructions(`Hola equipo.\n\n${OFFICIAL}`, OFFICIAL)).toEqual({
      intro: "Hola equipo.",
      official: OFFICIAL,
    })
  })

  it("returns an empty intro for fresh copies that only hold the official text", () => {
    expect(splitIpipInstructions(OFFICIAL, OFFICIAL).intro).toBe("")
  })

  it("keeps the non-official text when the official block is not at the end", () => {
    expect(splitIpipInstructions(`${OFFICIAL}\n\nNota final`, OFFICIAL).intro).toBe("Nota final")
  })

  it("joins as intro.trim() + \\n\\n + official, or only the official block", () => {
    expect(joinIpipInstructions("  Hola  ", OFFICIAL)).toBe(`Hola\n\n${OFFICIAL}`)
    expect(joinIpipInstructions("   ", OFFICIAL)).toBe(OFFICIAL)
  })

  it("round-trips any intro", () => {
    const joined = joinIpipInstructions("Bienvenida.\nLínea dos.", OFFICIAL)
    expect(splitIpipInstructions(joined, OFFICIAL).intro).toBe("Bienvenida.\nLínea dos.")
  })
})

describe("IPIP markers", () => {
  it("uses catalogFormCode, not ownerCompanyId, to spot catalog forms", () => {
    expect(isIpipCatalogTemplate({ catalogFormCode: "IPIP-CONSC" })).toBe(true)
    expect(isIpipCatalogTemplate({ catalogFormCode: null })).toBe(false)
    expect(isIpipLockedCopy({ isContentLocked: true })).toBe(true)
    expect(isIpipLockedCopy({})).toBe(false)
  })

  it("never lets anyone manage an IPIP catalog template, not even Admin", () => {
    expect(canManageTemplate({ ownerCompanyId: null, catalogFormCode: "IPIP-CONSC" }, true)).toBe(false)
    expect(canManageTemplate({ ownerCompanyId: null, catalogFormCode: null }, true)).toBe(true)
    expect(canManageTemplate({ ownerCompanyId: null }, false)).toBe(false)
  })

  it("reads the IPIP fields from the detail", () => {
    const detail = normalizeAssessmentTestDetail({
      id: "t-1",
      title: "Responsabilidad",
      type: "Psychometric",
      status: "Draft",
      origin: "Catalog",
      isContentLocked: true,
      catalogFormCode: null,
      sourceIpipInstrumentVersionId: "iv-1",
      ipipOfficialInstructions: OFFICIAL,
      minimumDurationMinutes: 11,
      openDraft: { id: "v-1", versionNumber: 1, instructions: OFFICIAL, durationMinutes: null, maxAttempts: 1 },
    })
    expect(detail?.test).toMatchObject({
      isContentLocked: true,
      catalogFormCode: null,
      sourceIpipInstrumentVersionId: "iv-1",
      ipipOfficialInstructions: OFFICIAL,
      minimumDurationMinutes: 11,
    })
    expect(detail?.openDraft?.hasNoTimeLimit).toBe(true)
  })
})

describe("IPIP copy form", () => {
  const test = {
    id: "t-1",
    title: "Responsabilidad",
    description: "",
    kind: "psychometric" as const,
    lifecycleStatus: "draft" as const,
    draftVersion: 1,
    createdAt: "",
    ipipOfficialInstructions: OFFICIAL,
    minimumDurationMinutes: 11,
  }
  const version = {
    id: "v-1",
    testId: "t-1",
    versionNumber: 1,
    instructions: `Intro\n\n${OFFICIAL}`,
    durationMinutes: 15,
    maxAttempts: 1,
    questionIds: [],
  }

  it("builds the form with the intro only", () => {
    expect(ipipCopyFormFromDetail(test, version)).toMatchObject({ intro: "Intro", durationMinutes: 15 })
  })

  it("rejects a duration below the backend minimum unless there is no time limit", () => {
    const form: IpipCopyForm = { ...ipipCopyFormFromDetail(test, version), durationMinutes: 10 }
    expect(validateIpipCopyForm(form, 11).durationBelowMinimum).toBe(true)
    expect(validateIpipCopyForm({ ...form, hasNoTimeLimit: true }, 11)).toEqual({})
  })

  it("never sends locked fields and appends the official block", () => {
    const body = ipipCopyPatch(ipipCopyFormFromDetail(test, version), OFFICIAL)
    expect(body).toEqual({
      title: "Responsabilidad",
      description: "",
      instructions: `Intro\n\n${OFFICIAL}`,
      maxAttempts: 1,
      durationMinutes: 15,
    })
    expect(body).not.toHaveProperty("kind")
    expect(body).not.toHaveProperty("questions")
  })

  it("sends clearDurationMinutes when the time limit is removed", async () => {
    patch.mockResolvedValue({ id: "t-1", title: "Responsabilidad" })
    const form = { ...ipipCopyFormFromDetail(test, version), hasNoTimeLimit: true }
    await updateAssessmentTest("t-1", ipipCopyPatch(form, OFFICIAL))
    const sent = patch.mock.calls[0]?.[1] as Record<string, unknown>
    expect(sent.clearDurationMinutes).toBe(true)
    expect(sent).not.toHaveProperty("durationMinutes")
    expect(sent).not.toHaveProperty("type")
  })
})

describe("AI suggestions API", () => {
  it("posts to tests/{id}/ai-suggestions and maps the response", async () => {
    post.mockResolvedValue({
      isSuggestion: true,
      description: "Mide responsabilidad.",
      instructionsIntro: "Gracias por postular.",
      officialInstructions: OFFICIAL,
      instructions: `Gracias por postular.\n\n${OFFICIAL}`,
      model: "m",
      promptVersion: "assessment-ipip-copy-v1",
    })
    const result = await requestAssessmentAiSuggestion("t-1")
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessments/tests/t-1/ai-suggestions", {})
    expect(result).toMatchObject({
      description: "Mide responsabilidad.",
      instructionsIntro: "Gracias por postular.",
      promptVersion: "assessment-ipip-copy-v1",
    })
  })

  it("sends the optional vacancyId", async () => {
    post.mockResolvedValue({})
    await requestAssessmentAiSuggestion("t-1", { vacancyId: "v-9" })
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessments/tests/t-1/ai-suggestions", { vacancyId: "v-9" })
  })

  it("asks only for the requested field", async () => {
    post.mockResolvedValue({ description: "Solo descripción.", instructionsIntro: null })
    const result = await requestAssessmentAiSuggestion("t-1", { fields: ["description"] })
    expect(post).toHaveBeenCalledWith("/api/recruiter/assessments/tests/t-1/ai-suggestions", {
      fields: ["description"],
    })
    expect(result.description).toBe("Solo descripción.")
    expect(result.instructionsIntro).toBe("")
  })

  it("classifies errors by code, never by message", () => {
    expect(classifyAiSuggestionError(apiError(503, { code: "ai_unavailable", message: "AI down" }))).toBe("unavailable")
    expect(classifyAiSuggestionError(apiError(503, { code: "ai_invalid_response" }))).toBe("unavailable")
    expect(classifyAiSuggestionError(apiError(409, { code: "ipip_locked" }))).toBe("locked")
    expect(classifyAiSuggestionError(apiError(409, { code: "ipip_required" }))).toBe("not_ipip")
    expect(
      classifyAiSuggestionError(apiError(400, { code: "validation", errors: [{ field: "vacancyId" }] })),
    ).toBe("vacancy_required")
    expect(classifyAiSuggestionError(apiError(404, {}))).toBe("not_found")
  })
})
