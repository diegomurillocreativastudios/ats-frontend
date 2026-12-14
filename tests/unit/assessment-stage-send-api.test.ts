import { describe, it, expect, vi, beforeEach } from "vitest"
import { apiClient } from "@/lib/api"
import {
  assignAssessmentToStage,
  fetchAssessmentOptions,
  getSendErrorCode,
  normalizeAssessmentOption,
  normalizeAssessmentPrompt,
  regenerateAssignmentAccessLink,
  sendStageAssessment,
  setVacancyAssessmentAutoAssign,
} from "@/lib/api/recruiter-assessment-stage-send"
import { publishAssessmentTestLinked } from "@/lib/api/recruiter-assessments-tests"

vi.mock("@/lib/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

describe("recruiter-assessment-stage-send", () => {
  beforeEach(() => vi.clearAllMocks())

  it("refresca opciones desde assessment-options", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      applicationId: "a1", candidateName: "Ana",
      options: [{ linkId: "l1", testTitle: "SQL", state: "pending", action: "resend", assignmentId: "as1", autoAssigned: true }],
    })
    const p = await fetchAssessmentOptions("a1")
    expect(apiClient.get).toHaveBeenCalledWith("/api/recruiter/applications/a1/assessment-options")
    expect(p?.options[0]).toMatchObject({ assignmentId: "as1", autoAssigned: true })
  })

  it("arma takeUrl con el origen si el backend devuelve null", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ action: "send", accessToken: "tok", takeUrl: null })
    const r = await sendStageAssessment("a1", "l1")
    expect(r.takeUrl).toBe(`${window.location.origin}/assessments/take/tok`)
  })

  it("envía expiresAtUtc solo si se pasa", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({})
    await sendStageAssessment("a1", "l1", "2026-12-20T23:59:00.000Z")
    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/recruiter/applications/a1/assessments/l1/send",
      { expiresAtUtc: "2026-12-20T23:59:00.000Z" },
    )
  })

  it("regenera el enlace de acceso", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ assignmentId: "as1", accessToken: "z", takeUrl: "https://x/t/z" })
    expect((await regenerateAssignmentAccessLink("as1")).takeUrl).toBe("https://x/t/z")
    expect(apiClient.post).toHaveBeenCalledWith("/api/recruiter/assessments/assignments/as1/access-link", {})
  })

  it("auto-assign sin stageId no manda la clave (conserva la etapa)", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({ linkId: "l1", autoAssign: true })
    expect((await setVacancyAssessmentAutoAssign("v1", "l1", { autoAssign: true })).autoAssign).toBe(true)
    expect(apiClient.patch).toHaveBeenCalledWith("/api/recruiter/vacancies/v1/assessments/l1/auto-assign", { autoAssign: true })
  })

  it("auto-assign con stageId null vuelve al default y con guid elige etapa", async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({
      linkId: "l1",
      autoAssign: true,
      autoAssignStageId: "s1",
      effectiveStage: { id: "s1", name: "Entrevista" },
    })
    const res = await setVacancyAssessmentAutoAssign("v1", "l1", { autoAssign: true, stageId: "s1" })
    expect(apiClient.patch).toHaveBeenLastCalledWith("/api/recruiter/vacancies/v1/assessments/l1/auto-assign", {
      autoAssign: true,
      stageId: "s1",
    })
    expect(res).toEqual({ linkId: "l1", autoAssign: true, autoAssignStageId: "s1", effectiveStage: { id: "s1", name: "Entrevista" } })

    await setVacancyAssessmentAutoAssign("v1", "l1", { autoAssign: true, stageId: null })
    expect(apiClient.patch).toHaveBeenLastCalledWith("/api/recruiter/vacancies/v1/assessments/l1/auto-assign", {
      autoAssign: true,
      stageId: null,
    })
  })

  it("normaliza los campos de etapa de la opción y el prompt (inEvaluationStage opcional)", () => {
    const option = {
      linkId: "l1",
      state: "not_sent",
      action: "send",
      autoAssign: true,
      autoAssignStageId: "s1",
      effectiveAutoAssignStage: { id: "s1", name: "Entrevista" },
    }
    expect(normalizeAssessmentOption(option)).toMatchObject({
      autoAssign: true,
      autoAssignStageId: "s1",
      effectiveAutoAssignStage: { id: "s1", name: "Entrevista" },
    })
    expect(normalizeAssessmentOption({ ...option, AutoAssignStageId: undefined, autoAssignStageId: undefined, effectiveAutoAssignStage: undefined }))
      .toMatchObject({ autoAssignStageId: null, effectiveAutoAssignStage: null })
    expect(normalizeAssessmentPrompt({ options: [option], inEvaluationStage: true }, "a1")?.inEvaluationStage).toBe(true)
    expect(normalizeAssessmentPrompt({ options: [option] }, "a1")).not.toHaveProperty("inEvaluationStage")
  })

  it("un prompt con options vacío o null equivale a no abrir diálogo", () => {
    expect(normalizeAssessmentPrompt(null, "a1")).toBeNull()
    expect(normalizeAssessmentPrompt({ applicationId: "a1", options: [] }, "a1")).toBeNull()
  })

  it("assign-stage resume sent y skipped", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ sent: [{ id: "1" }], skipped: [{ applicationId: "p2", reason: "duplicate_assignment" }] })
    const r = await assignAssessmentToStage("v1", "l1")
    expect(r.sentCount).toBe(1)
    expect(r.skipped).toEqual([{ applicationId: "p2", reason: "duplicate_assignment" }])
  })

  it("mapea codes conocidos y descarta desconocidos", () => {
    expect(getSendErrorCode({ body: { code: "link_inactive" } })).toBe("link_inactive")
    expect(getSendErrorCode({ body: { code: "weird" } })).toBeNull()
  })

  it("publica con linkToVacancy=true", async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ test: { id: "t1" }, vacancyLinkId: "a9" })
    const r = await publishAssessmentTestLinked("t1")
    expect(vi.mocked(apiClient.post).mock.calls[0][0]).toMatch(/\/t1\/publish\?linkToVacancy=true$/)
    expect(r.vacancyLinkId).toBe("a9")
  })
})

describe("T2799 opciones: retomar", () => {
  const base = { linkId: "l1", testTitle: "Ética", state: "completed", action: "none", assignmentId: "as1" }

  it("lee lastAttemptTimedOut, canResume y resumeReason", () => {
    const o = normalizeAssessmentOption({ ...base, lastAttemptTimedOut: true, canResume: false, resumeReason: "resume_pending" })
    expect(o).toMatchObject({ lastAttemptTimedOut: true, canResume: false, resumeReason: "resume_pending" })
  })

  it("sin los campos nuevos quedan en false/null", () => {
    expect(normalizeAssessmentOption(base)).toMatchObject({ lastAttemptTimedOut: false, canResume: false, resumeReason: null })
  })
})
