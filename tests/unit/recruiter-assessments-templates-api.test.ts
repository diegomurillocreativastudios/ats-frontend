import { beforeEach, describe, expect, it, vi } from "vitest"

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  getWithHeaders: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}))

vi.mock("@/lib/api", () => ({ apiClient: apiMock }))

import {
  buildTemplatesQuery,
  canManageTemplate,
  deleteAssessmentTemplate,
  listAssessmentTemplates,
  resolveTemplateErrorMessage,
  saveAssessmentAsTemplate,
  updateAssessmentTemplate,
  applyAssessmentTemplate,
} from "@/lib/api/recruiter-assessments-templates"

const t = (key: string) => key

describe("recruiter assessments templates API", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("builds the search query with API enum casing and lowercase language", () => {
    const query = buildTemplatesQuery({
      area: " Datos ",
      seniority: "Senior",
      type: "technical",
      language: "es",
      ownerScope: "catalog",
      page: 2,
      pageSize: 50,
    })
    const params = new URLSearchParams(query)
    expect(params.get("area")).toBe("Datos")
    expect(params.get("seniority")).toBe("Senior")
    expect(params.get("type")).toBe("Technical")
    expect(params.get("language")).toBe("es")
    expect(params.get("ownerScope")).toBe("Catalog")
    expect(params.get("page")).toBe("2")
    expect(params.get("pageSize")).toBe("50")
    expect(params.has("roleTitle")).toBe(false)
  })

  it("omits ownerScope when listing everything", () => {
    expect(new URLSearchParams(buildTemplatesQuery({ ownerScope: "all" })).has("ownerScope")).toBe(false)
  })

  it("reads paging from the X-Total-Count headers", async () => {
    apiMock.getWithHeaders.mockResolvedValue({
      data: [
        {
          id: "t1",
          title: "SQL Senior",
          isTemplate: true,
          ownerCompanyId: null,
          language: "es",
        },
      ],
      headers: new Headers({
        "X-Total-Count": "41",
        "X-Page": "1",
        "X-Page-Size": "10",
      }),
    })
    const result = await listAssessmentTemplates({ page: 1, pageSize: 10 })
    expect(apiMock.getWithHeaders.mock.calls[0][0]).toContain(
      "/api/recruiter/assessments/templates?",
    )
    expect(result.totalCount).toBe(41)
    expect(result.items[0]).toMatchObject({
      id: "t1",
      isTemplate: true,
      ownerCompanyId: null,
    })
  })

  it("sends only filled fields and lowercases language when saving", async () => {
    apiMock.post.mockResolvedValue({ id: "tpl-1", title: "SQL" })
    await saveAssessmentAsTemplate("test-1", {
      title: " SQL ",
      area: "",
      language: "ES",
      catalogTemplate: undefined,
    })
    expect(apiMock.post).toHaveBeenCalledWith(
      "/api/recruiter/assessments/tests/test-1/save-as-template",
      { title: "SQL", language: "es" },
    )
  })

  it("posts only the provided fields when using a template", async () => {
    apiMock.post.mockResolvedValue({ id: "copy-1", title: "Copy" })
    const detail = await applyAssessmentTemplate("tpl-1", {
      ownerCompanyId: "",
      vacancyId: "vac-1",
      title: "",
    })
    expect(apiMock.post).toHaveBeenCalledWith(
      "/api/recruiter/assessments/templates/tpl-1/use",
      { vacancyId: "vac-1" },
    )
    expect(detail.test.id).toBe("copy-1")
  })

  it("patches templates and deletes them", async () => {
    apiMock.patch.mockResolvedValue({ id: "tpl-1", title: "Nuevo" })
    const updated = await updateAssessmentTemplate("tpl-1", { title: "Nuevo" })
    expect(updated.title).toBe("Nuevo")
    await deleteAssessmentTemplate("tpl-1")
    expect(apiMock.delete).toHaveBeenCalledWith(
      "/api/recruiter/assessments/templates/tpl-1",
    )
  })

  it("only lets admins manage catalog templates", () => {
    expect(canManageTemplate({ ownerCompanyId: null }, false)).toBe(false)
    expect(canManageTemplate({ ownerCompanyId: null }, true)).toBe(true)
    expect(canManageTemplate({ ownerCompanyId: "c1" }, false)).toBe(true)
  })

  it("maps backend errors to library copy", () => {
    expect(
      resolveTemplateErrorMessage(
        { status: 409, body: { code: "template_source_not_published" } },
        t,
      ),
    ).toBe("errors.template_source_not_published")
    expect(resolveTemplateErrorMessage({ status: 403 }, t)).toBe(
      "errors.forbidden",
    )
    expect(resolveTemplateErrorMessage({ status: 404 }, t)).toBe(
      "errors.not_found",
    )
    expect(
      resolveTemplateErrorMessage(
        {
          status: 400,
          body: { errors: [{ field: "ownerCompanyId", message: "x" }] },
        },
        t,
      ),
    ).toBe("errors.owner_required")
  })
})
