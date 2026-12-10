import { apiClient } from "@/lib/api"

const LINKEDIN_OAUTH_HOST = "www.linkedin.com"
const LINKEDIN_OAUTH_AUTHORIZE_PATH = "/oauth/v2/authorization"

export const LINKEDIN_SHARE_ERROR_CODES = [
  "user_cancelled",
  "invalid_state",
  "token_exchange_failed",
  "vacancy_not_found",
  "vacancy_not_publishable",
  "already_published",
  "publish_in_progress",
  "permission_not_approved",
  "rate_limited",
  "linkedin_failed",
  "not_configured",
] as const

export type LinkedInShareKnownCode = (typeof LINKEDIN_SHARE_ERROR_CODES)[number]

export type LinkedInShareErrorCode = LinkedInShareKnownCode | "unknown"

export type PublishVacancyOnLinkedInOutcome =
  | {
      kind: "published"
      postUrn: string
      publicUrl: string
    }
  | {
      kind: "authorization_required"
      authorizeUrl: string
    }
  | {
      kind: "already_published"
      postUrn: string | null
      publishedAtUtc: string | null
    }
  | {
      kind: "error"
      code: Exclude<LinkedInShareErrorCode, "already_published">
    }

export interface LinkedInSharePreview {
  commentary: string
  publicUrl: string
  articleTitle: string
  articleDescription: string
  characterCount: number
  maxCommentaryLength: number
  publishable: boolean
  blockReason: string | null
}

export type LinkedInSharePreviewOutcome =
  | {
      kind: "ready"
      preview: LinkedInSharePreview
    }
  | {
      kind: "error"
      code: Exclude<LinkedInShareErrorCode, "already_published">
    }

const KNOWN_CODE_SET = new Set<string>(LINKEDIN_SHARE_ERROR_CODES)

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function readOptionalString(
  record: Record<string, unknown> | null,
  keys: string[]
): string | null {
  if (!record) return null
  for (const key of keys) {
    const raw = record[key]
    if (typeof raw === "string" && raw.trim() !== "") {
      return raw.trim()
    }
  }
  return null
}

function readRawString(
  record: Record<string, unknown> | null,
  keys: string[]
): string {
  if (!record) return ""
  for (const key of keys) {
    const raw = record[key]
    if (typeof raw === "string") {
      return raw
    }
  }
  return ""
}

function readNumber(
  record: Record<string, unknown> | null,
  keys: string[],
  fallback: number
): number {
  if (!record) return fallback
  for (const key of keys) {
    const raw = record[key]
    if (typeof raw === "number" && Number.isFinite(raw)) {
      return raw
    }
  }
  return fallback
}

function readBoolean(
  record: Record<string, unknown> | null,
  keys: string[],
  fallback: boolean
): boolean {
  if (!record) return fallback
  for (const key of keys) {
    const raw = record[key]
    if (typeof raw === "boolean") {
      return raw
    }
  }
  return fallback
}

/**
 * Strict allowlist for LinkedIn OAuth authorize URLs before navigating.
 * Only https://www.linkedin.com/oauth/v2/authorization (no embedded credentials) is accepted.
 */
export function isAllowedLinkedInOAuthAuthorizeUrl(
  value: string | null | undefined
): boolean {
  if (!value || typeof value !== "string") return false

  let parsed: URL
  try {
    parsed = new URL(value.trim())
  } catch {
    return false
  }

  if (parsed.protocol !== "https:") return false
  if (parsed.username || parsed.password) return false
  if (parsed.hostname.toLowerCase() !== LINKEDIN_OAUTH_HOST) return false
  if (parsed.pathname !== LINKEDIN_OAUTH_AUTHORIZE_PATH) return false

  return true
}

/**
 * Normalizes a LinkedIn share error code or callback `reason` query parameter
 * to a known i18n key or `"unknown"`.
 */
export function normalizeLinkedInShareReason(
  reason: string | null | undefined
): LinkedInShareErrorCode {
  if (!reason || typeof reason !== "string") return "unknown"
  const normalized = reason.trim().toLowerCase()
  if (KNOWN_CODE_SET.has(normalized)) {
    return normalized as LinkedInShareKnownCode
  }
  return "unknown"
}

function fallbackCodeFromHttpStatus(
  status: number
): Exclude<LinkedInShareErrorCode, "already_published"> {
  switch (status) {
    case 403:
      return "permission_not_approved"
    case 404:
      return "vacancy_not_found"
    case 429:
      return "rate_limited"
    case 502:
      return "linkedin_failed"
    case 503:
      return "not_configured"
    default:
      return "unknown"
  }
}

/**
 * Fetches the read-only LinkedIn post preview for a recruiter vacancy.
 * Always receives the resolved vacancy Guid, never a public slug.
 */
export async function getLinkedInVacancySharePreview(
  vacancyId: string
): Promise<LinkedInSharePreviewOutcome> {
  const endpoint = `/api/recruiter/vacancies/${encodeURIComponent(vacancyId)}/linkedin/preview`

  try {
    const raw = await apiClient.get(endpoint)
    const data = asRecord(raw)
    const commentary = readRawString(data, ["commentary"])
    return {
      kind: "ready",
      preview: {
        commentary,
        publicUrl: readOptionalString(data, ["publicUrl", "public_url"]) ?? "",
        articleTitle:
          readOptionalString(data, ["articleTitle", "article_title"]) ?? "",
        articleDescription:
          readOptionalString(data, [
            "articleDescription",
            "article_description",
          ]) ?? "",
        characterCount: readNumber(
          data,
          ["characterCount", "character_count"],
          commentary.length
        ),
        maxCommentaryLength: readNumber(
          data,
          ["maxCommentaryLength", "max_commentary_length"],
          3000
        ),
        publishable: readBoolean(data, ["publishable"], true),
        blockReason: readOptionalString(data, ["blockReason", "block_reason"]),
      },
    }
  } catch (err: unknown) {
    const record = asRecord(err)
    const status = typeof record?.status === "number" ? record.status : 0
    const body = asRecord(record?.body)
    const rawCode = readOptionalString(body, ["code"])?.toLowerCase() ?? ""

    const normalizedCode = normalizeLinkedInShareReason(rawCode)
    if (normalizedCode !== "unknown" && normalizedCode !== "already_published") {
      return { kind: "error", code: normalizedCode }
    }

    return {
      kind: "error",
      code: fallbackCodeFromHttpStatus(status),
    }
  }
}

/**
 * Publishes a recruiter vacancy to the authenticated recruiter's personal LinkedIn feed.
 * Always receives the resolved vacancy Guid, never a public slug.
 */
export async function publishVacancyOnLinkedIn(
  vacancyId: string,
  options?: { republish?: boolean }
): Promise<PublishVacancyOnLinkedInOutcome> {
  const endpoint = `/api/recruiter/vacancies/${encodeURIComponent(vacancyId)}/linkedin/publish`
  const payload = options?.republish ? { republish: true } : {}

  try {
    const raw = await apiClient.post(endpoint, payload)
    const data = asRecord(raw)
    return {
      kind: "published",
      postUrn: readOptionalString(data, ["postUrn", "post_urn"]) ?? "",
      publicUrl: readOptionalString(data, ["publicUrl", "public_url"]) ?? "",
    }
  } catch (err: unknown) {
    const record = asRecord(err)
    const status =
      typeof record?.status === "number" ? record.status : 0
    const body = asRecord(record?.body)
    const rawCode = readOptionalString(body, ["code"])?.toLowerCase() ?? ""

    if (rawCode === "authorization_required") {
      const authorizeUrl = readOptionalString(body, [
        "authorizeUrl",
        "authorize_url",
      ])
      if (isAllowedLinkedInOAuthAuthorizeUrl(authorizeUrl)) {
        return {
          kind: "authorization_required",
          authorizeUrl: authorizeUrl!,
        }
      }
      return { kind: "error", code: "linkedin_failed" }
    }

    if (rawCode === "already_published") {
      return {
        kind: "already_published",
        postUrn: readOptionalString(body, ["postUrn", "post_urn"]),
        publishedAtUtc: readOptionalString(body, [
          "publishedAtUtc",
          "published_at_utc",
        ]),
      }
    }

    const normalizedCode = normalizeLinkedInShareReason(rawCode)
    if (normalizedCode !== "unknown" && normalizedCode !== "already_published") {
      return { kind: "error", code: normalizedCode }
    }

    return {
      kind: "error",
      code: fallbackCodeFromHttpStatus(status),
    }
  }
}
