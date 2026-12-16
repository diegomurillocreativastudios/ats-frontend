import { beforeEach, describe, expect, it, vi } from "vitest"
import { apiClient } from "@/lib/api"
import {
  getLinkedInVacancySharePreview,
  isAllowedLinkedInOAuthAuthorizeUrl,
  LINKEDIN_SHARE_ERROR_CODES,
  normalizeLinkedInShareReason,
  publishVacancyOnLinkedIn,
} from "@/lib/api/linkedin-vacancy-share"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
  },
}))

const mockGet = vi.mocked(apiClient.get)
const mockPost = vi.mocked(apiClient.post)
const VACANCY_GUID = "11111111-2222-3333-4444-555555555555"

function makeApiError(status: number, body: unknown) {
  const err = new Error("API error") as Error & { status?: number; body?: unknown }
  err.status = status
  err.body = body
  return err
}

describe("isAllowedLinkedInOAuthAuthorizeUrl", () => {
  it("accepts the official LinkedIn OAuth authorization URL", () => {
    expect(
      isAllowedLinkedInOAuthAuthorizeUrl(
        "https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=abc&state=xyz"
      )
    ).toBe(true)
  })

  it("rejects untrusted hosts, paths, schemes, credentials, and empty values", () => {
    expect(isAllowedLinkedInOAuthAuthorizeUrl(null)).toBe(false)
    expect(isAllowedLinkedInOAuthAuthorizeUrl("")).toBe(false)
    expect(
      isAllowedLinkedInOAuthAuthorizeUrl(
        "http://www.linkedin.com/oauth/v2/authorization?client_id=abc"
      )
    ).toBe(false)
    expect(
      isAllowedLinkedInOAuthAuthorizeUrl(
        "https://evil.example.com/oauth/v2/authorization?client_id=abc"
      )
    ).toBe(false)
    expect(
      isAllowedLinkedInOAuthAuthorizeUrl(
        "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fats.example.com"
      )
    ).toBe(false)
    expect(
      isAllowedLinkedInOAuthAuthorizeUrl(
        "https://user:pass@www.linkedin.com/oauth/v2/authorization"
      )
    ).toBe(false)
    expect(isAllowedLinkedInOAuthAuthorizeUrl("javascript:alert(1)")).toBe(false)
  })
})

describe("normalizeLinkedInShareReason", () => {
  it("recognizes every known backend callback reason and maps unknown values to unknown", () => {
    for (const code of LINKEDIN_SHARE_ERROR_CODES) {
      expect(normalizeLinkedInShareReason(code)).toBe(code)
      expect(normalizeLinkedInShareReason(`  ${code.toUpperCase()}  `)).toBe(code)
    }
    expect(normalizeLinkedInShareReason("something_else")).toBe("unknown")
    expect(normalizeLinkedInShareReason(null)).toBe("unknown")
  })
})

describe("publishVacancyOnLinkedIn", () => {
  beforeEach(() => {
    mockPost.mockReset()
  })

  it("posts to the recruiter endpoint with the vacancy guid and returns published on 200", async () => {
    mockPost.mockResolvedValue({
      status: "published",
      postUrn: "urn:li:share:12345",
      publicUrl: "https://dev-applicantree-ats.vercel.app/portal-oportunidades/dev-1",
    })

    const result = await publishVacancyOnLinkedIn(VACANCY_GUID)

    expect(mockPost).toHaveBeenCalledWith(
      `/api/recruiter/vacancies/${VACANCY_GUID}/linkedin/publish`,
      {}
    )
    expect(result).toEqual({
      kind: "published",
      postUrn: "urn:li:share:12345",
      publicUrl: "https://dev-applicantree-ats.vercel.app/portal-oportunidades/dev-1",
    })
  })

  it("sends republish: true when requested", async () => {
    mockPost.mockResolvedValue({
      status: "published",
      postUrn: "urn:li:share:99999",
      publicUrl: "https://dev-applicantree-ats.vercel.app/portal-oportunidades/dev-1",
    })

    await publishVacancyOnLinkedIn(VACANCY_GUID, { republish: true })

    expect(mockPost).toHaveBeenCalledWith(
      `/api/recruiter/vacancies/${VACANCY_GUID}/linkedin/publish`,
      { republish: true }
    )
  })

  it("returns authorization_required on 409 when authorizeUrl passes the allowlist", async () => {
    const authorizeUrl =
      "https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=test"
    mockPost.mockRejectedValue(
      makeApiError(409, {
        code: "authorization_required",
        authorizeUrl,
      })
    )

    const result = await publishVacancyOnLinkedIn(VACANCY_GUID)

    expect(result).toEqual({
      kind: "authorization_required",
      authorizeUrl,
    })
  })

  it("falls back to linkedin_failed on 409 authorization_required with an untrusted or missing URL", async () => {
    mockPost.mockRejectedValue(
      makeApiError(409, {
        code: "authorization_required",
        authorizeUrl: "https://evil.example.com/oauth/v2/authorization",
      })
    )

    expect(await publishVacancyOnLinkedIn(VACANCY_GUID)).toEqual({
      kind: "error",
      code: "linkedin_failed",
    })

    mockPost.mockRejectedValue(
      makeApiError(409, {
        code: "authorization_required",
      })
    )

    expect(await publishVacancyOnLinkedIn(VACANCY_GUID)).toEqual({
      kind: "error",
      code: "linkedin_failed",
    })
  })

  it("returns already_published with postUrn and publishedAtUtc on 409", async () => {
    mockPost.mockRejectedValue(
      makeApiError(409, {
        code: "already_published",
        postUrn: "urn:li:share:111",
        publishedAtUtc: "2026-12-10T01:00:00Z",
      })
    )

    const result = await publishVacancyOnLinkedIn(VACANCY_GUID)

    expect(result).toEqual({
      kind: "already_published",
      postUrn: "urn:li:share:111",
      publishedAtUtc: "2026-12-10T01:00:00Z",
    })
  })

  it.each([
    [409, "vacancy_not_publishable"],
    [409, "publish_in_progress"],
    [403, "permission_not_approved"],
    [404, "vacancy_not_found"],
    [429, "rate_limited"],
    [502, "linkedin_failed"],
    [503, "not_configured"],
  ] as const)("maps HTTP %i with code %s", async (status, code) => {
    mockPost.mockRejectedValue(makeApiError(status, { code }))

    expect(await publishVacancyOnLinkedIn(VACANCY_GUID)).toEqual({
      kind: "error",
      code,
    })
  })

  it.each([
    [403, "permission_not_approved"],
    [404, "vacancy_not_found"],
    [429, "rate_limited"],
    [502, "linkedin_failed"],
    [503, "not_configured"],
    [500, "unknown"],
  ] as const)(
    "falls back by HTTP status %i when body has no known code",
    async (status, expectedCode) => {
      mockPost.mockRejectedValue(makeApiError(status, {}))

      expect(await publishVacancyOnLinkedIn(VACANCY_GUID)).toEqual({
        kind: "error",
        code: expectedCode,
      })
    }
  )
})

describe("getLinkedInVacancySharePreview", () => {
  beforeEach(() => {
    mockGet.mockReset()
  })

  it("fetches the recruiter preview endpoint and returns ready on 200", async () => {
    mockGet.mockResolvedValue({
      commentary: "¡Estamos contratando!\nAnalista QA",
      publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
      articleTitle: "Analista QA",
      articleDescription: "Descripción breve...",
      characterCount: 33,
      maxCommentaryLength: 3000,
      publishable: true,
      blockReason: null,
    })

    const result = await getLinkedInVacancySharePreview(VACANCY_GUID)

    expect(mockGet).toHaveBeenCalledWith(
      `/api/recruiter/vacancies/${VACANCY_GUID}/linkedin/preview`
    )
    expect(result).toEqual({
      kind: "ready",
      preview: {
        commentary: "¡Estamos contratando!\nAnalista QA",
        publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
        articleTitle: "Analista QA",
        articleDescription: "Descripción breve...",
        characterCount: 33,
        maxCommentaryLength: 3000,
        publishable: true,
        blockReason: null,
      },
    })
  })

  it("preserves publishable: false and blockReason", async () => {
    mockGet.mockResolvedValue({
      commentary: "Borrador",
      publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
      articleTitle: "Analista QA",
      articleDescription: "Descripción breve...",
      characterCount: 8,
      maxCommentaryLength: 3000,
      publishable: false,
      blockReason: "La vacante está cerrada.",
    })

    const result = await getLinkedInVacancySharePreview(VACANCY_GUID)

    expect(result).toEqual({
      kind: "ready",
      preview: {
        commentary: "Borrador",
        publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
        articleTitle: "Analista QA",
        articleDescription: "Descripción breve...",
        characterCount: 8,
        maxCommentaryLength: 3000,
        publishable: false,
        blockReason: "La vacante está cerrada.",
      },
    })
  })

  it.each([
    [403, "permission_not_approved"],
    [404, "vacancy_not_found"],
    [503, "not_configured"],
    [0, "unknown"],
  ] as const)("maps HTTP %i errors to %s", async (status, expectedCode) => {
    mockGet.mockRejectedValue(
      status === 0 ? new Error("Network error") : makeApiError(status, {})
    )

    expect(await getLinkedInVacancySharePreview(VACANCY_GUID)).toEqual({
      kind: "error",
      code: expectedCode,
    })
  })
})
