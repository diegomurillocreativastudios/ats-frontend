import { describe, expect, it, vi, beforeEach } from "vitest"
import {
  isVacancyReadOnlyConflict,
  mapVacancyCompanyPatchError,
  patchVacancyClientCompany,
  patchVacancyIsPublished,
  listRecruiterVacanciesPage,
} from "@/lib/api/recruiter-vacancies"

const apiPatch = vi.fn()
const apiGetWithHeaders = vi.fn()

vi.mock("@/lib/api", () => ({
  apiClient: {
    patch: (...args: unknown[]) => apiPatch(...args),
    getWithHeaders: (...args: unknown[]) => apiGetWithHeaders(...args),
  },
}))

describe("mapVacancyCompanyPatchError", () => {
  it("maps company not found", () => {
    expect(mapVacancyCompanyPatchError({ message: "Company not found." })).toBe(
      "La empresa cliente seleccionada no existe o fue eliminada."
    )
  })

  it("maps company not active", () => {
    expect(mapVacancyCompanyPatchError({ detail: "Company is not active." })).toBe(
      "La empresa cliente seleccionada está inactiva. Elige otra del listado."
    )
  })
})

describe("patchVacancyClientCompany", () => {
  beforeEach(() => {
    apiPatch.mockReset()
  })

  it("calls PATCH with companyId only", async () => {
    apiPatch.mockResolvedValueOnce({ id: "vac-1", companyId: "co-2" })

    await patchVacancyClientCompany("vac-1", "co-2")

    expect(apiPatch).toHaveBeenCalledWith("/api/recruiter/vacancies/vac-1", {
      companyId: "co-2",
    })
  })

  it("throws when ids are missing", async () => {
    await expect(patchVacancyClientCompany("", "co-2")).rejects.toThrow(
      "Faltan el id de la vacante o la empresa cliente."
    )
  })
})

describe("patchVacancyIsPublished", () => {
  beforeEach(() => {
    apiPatch.mockReset()
  })

  it("calls PATCH with only isPublished", async () => {
    apiPatch.mockResolvedValue({ id: "vac-1", isPublished: false })

    await patchVacancyIsPublished("vac-1", false)
    await patchVacancyIsPublished("vac-1", true)

    expect(apiPatch).toHaveBeenNthCalledWith(1, "/api/recruiter/vacancies/vac-1", {
      isPublished: false,
    })
    expect(apiPatch).toHaveBeenNthCalledWith(2, "/api/recruiter/vacancies/vac-1", {
      isPublished: true,
    })
  })

  it("throws when the vacancy id is missing", async () => {
    await expect(patchVacancyIsPublished("  ", true)).rejects.toThrow(
      "Falta el id de la vacante."
    )
    expect(apiPatch).not.toHaveBeenCalled()
  })
})

describe("isVacancyReadOnlyConflict", () => {
  it("detects 409 responses only", () => {
    expect(isVacancyReadOnlyConflict({ status: 409 })).toBe(true)
    expect(isVacancyReadOnlyConflict({ status: 404 })).toBe(false)
    expect(isVacancyReadOnlyConflict(new Error("x"))).toBe(false)
    expect(isVacancyReadOnlyConflict(null)).toBe(false)
  })
})

describe("listRecruiterVacanciesPage", () => {
  beforeEach(() => {
    apiGetWithHeaders.mockReset()
  })

  it("sends page and pageSize and reads X-Total-Count", async () => {
    apiGetWithHeaders.mockResolvedValueOnce({
      data: [{ id: "v1", title: "Dev" }],
      headers: new Headers({
        "X-Total-Count": "14",
        "X-Page": "2",
        "X-Page-Size": "50",
      }),
    })

    const result = await listRecruiterVacanciesPage({ page: 2, pageSize: 50 })

    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?page=2&pageSize=50"
    )
    expect(result.items).toHaveLength(1)
    expect(result.totalCount).toBe(14)
    expect(result.page).toBe(2)
  })

  it("sends the six list filters before page and pageSize", async () => {
    apiGetWithHeaders.mockResolvedValueOnce({
      data: [],
      headers: new Headers({
        "X-Total-Count": "0",
        "X-Page": "1",
        "X-Page-Size": "10",
      }),
    })

    await listRecruiterVacanciesPage({
      page: 1,
      pageSize: 10,
      search: "  ux  ",
      companyId: "co-1",
      vacancyTypeId: "type-1",
      vacancyModalityId: "mod-1",
      countryCode: "SV",
      vacancyDepartmentId: "dep-1",
    })

    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?search=ux&companyId=co-1&vacancyTypeId=type-1&vacancyModalityId=mod-1&countryCode=SV&vacancyDepartmentId=dep-1&page=1&pageSize=10"
    )
  })

  it("omits blank search and trims to 200 characters", async () => {
    apiGetWithHeaders.mockResolvedValueOnce({
      data: [],
      headers: new Headers({
        "X-Total-Count": "0",
        "X-Page": "1",
        "X-Page-Size": "10",
      }),
    })

    await listRecruiterVacanciesPage({ page: 1, pageSize: 10, search: "   " })
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?page=1&pageSize=10"
    )

    apiGetWithHeaders.mockResolvedValueOnce({
      data: [],
      headers: new Headers({
        "X-Total-Count": "0",
        "X-Page": "1",
        "X-Page-Size": "10",
      }),
    })

    const long = `a${"b".repeat(250)}`
    await listRecruiterVacanciesPage({ page: 1, pageSize: 10, search: long })
    const called = String(apiGetWithHeaders.mock.calls.at(-1)?.[0] ?? "")
    const params = new URL(called, "https://example.test").searchParams
    expect(params.get("search")).toHaveLength(200)
  })
})
