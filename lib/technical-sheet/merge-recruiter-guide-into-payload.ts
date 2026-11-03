import type { TechnicalSheetPayload } from "@/lib/api/technical-sheet"
import {
  readRecruiterGuide,
  type RecruiterGuide,
} from "@/lib/vacancies/recruiter-guide"

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function profileIdOf(row: Record<string, unknown>): string {
  const raw =
    row.candidateProfileId ?? row.candidate_profile_id ?? row.CandidateProfileId
  return raw != null ? String(raw).trim() : ""
}

function listFromVacancy(
  vacancy: Record<string, unknown>,
  keys: readonly string[]
): unknown[] {
  for (const key of keys) {
    const value = vacancy[key]
    if (Array.isArray(value)) return value
  }
  return []
}

/**
 * Finds recruiterGuide for a candidate on a vacancy detail payload
 * (`applicants` or `aiMatchSuggestions`).
 */
export function pickRecruiterGuideFromVacancyDetail(
  vacancyRaw: unknown,
  candidateProfileId: string
): RecruiterGuide | null {
  const cid = String(candidateProfileId ?? "").trim()
  if (!cid) return null

  const root = asRecord(vacancyRaw)
  if (!root) return null

  const nested =
    root.data != null && typeof root.data === "object" && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root

  const pools = [
    ...listFromVacancy(nested, ["applicants", "Applicants"]),
    ...listFromVacancy(nested, [
      "aiMatchSuggestions",
      "AiMatchSuggestions",
      "ai_match_suggestions",
    ]),
  ]

  for (const item of pools) {
    const row = asRecord(item)
    if (!row) continue
    if (profileIdOf(row) !== cid) continue
    const guide = readRecruiterGuide(row)
    if (guide) return guide
  }

  return null
}

/**
 * Injects recruiterGuide under `payload.match` when the guide has content.
 * Does not invent a guide when null/empty; preserves other match fields.
 */
export function mergeRecruiterGuideIntoTechnicalSheetPayload(
  payload: TechnicalSheetPayload,
  guide: RecruiterGuide | null | undefined
): TechnicalSheetPayload {
  if (guide == null) return payload
  if (!guide.probeFocus && !guide.approach && !guide.fitnessChecks) return payload

  const existingMatch =
    payload.match != null &&
    typeof payload.match === "object" &&
    !Array.isArray(payload.match)
      ? (payload.match as Record<string, unknown>)
      : {}

  return {
    ...payload,
    match: {
      ...existingMatch,
      recruiterGuide: guide,
    },
  }
}
