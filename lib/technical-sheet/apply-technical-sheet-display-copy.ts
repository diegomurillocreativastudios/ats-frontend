import type { TechnicalSheetPayload } from "@/lib/api/technical-sheet"

export type TechnicalSheetDisplayCopyStatus =
  | "cached"
  | "applied"
  | "partial"
  | "normalized_only"

export interface TechnicalSheetDisplayField {
  id: string
  text: string
}

export interface TechnicalSheetDisplayCopyResponse {
  status: TechnicalSheetDisplayCopyStatus
  sourceHash: string
  fields: TechnicalSheetDisplayField[]
}

const PARTICLE_WORDS = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "y",
  "e",
  "da",
  "do",
  "das",
  "dos",
  "van",
  "von",
  "di",
  "du",
  "of",
  "und",
])

const LABEL_LEAF_KEYS = new Set(
  ["firstName", "lastName", "company", "role", "institution", "degree", "language"].map((k) =>
    k.toLowerCase()
  )
)

/**
 * Title-case for short display labels. Keeps short all-caps tokens (SQL, UCA)
 * and lowercases interior particles (de, von, …).
 */
export function titleCaseDisplayLabel(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ")
  if (!trimmed) return ""

  const words = trimmed.split(" ")
  return words
    .map((word, wordIndex) => {
      const isEdge = wordIndex === 0 || wordIndex === words.length - 1
      return word
        .split(/([-'])/)
        .map((part) => {
          if (part === "-" || part === "'") return part
          if (!part) return part
          if (/[@:/]/.test(part) || /\d/.test(part)) return part

          const lower = part.toLowerCase()
          if (!isEdge && PARTICLE_WORDS.has(lower)) return lower

          // Keep short all-caps tokens (SQL, UCA); allow Spanish uppercase letters.
          // cspell:disable-next-line
          if (/^[A-ZÁÉÍÓÚÜÑ]+$/.test(part) && part.length <= 4) return part

          if (part !== part.toUpperCase() && part !== part.toLowerCase()) {
            return part
          }

          return lower.charAt(0).toUpperCase() + lower.slice(1)
        })
        .join("")
    })
    .join(" ")
}

function ensureCandidateBag(
  payload: TechnicalSheetPayload
): Record<string, unknown> {
  const existing = payload.candidate
  if (existing != null && typeof existing === "object" && !Array.isArray(existing)) {
    return existing as Record<string, unknown>
  }
  const bag: Record<string, unknown> = {}
  payload.candidate = bag
  return bag
}

function setPathOnRecord(
  root: Record<string, unknown>,
  path: string,
  text: string
): void {
  const segments = path
    .split(".")
    .map((s) => s.trim())
    .filter(Boolean)
  if (segments.length === 0) return

  let current: unknown = root
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    const isLast = i === segments.length - 1
    const bracket = seg.match(/^([^\[]+)\[(\d+)\]$/)

    if (bracket) {
      const key = bracket[1]
      const index = Number(bracket[2])
      if (current == null || typeof current !== "object" || Array.isArray(current)) {
        return
      }
      const parent = current as Record<string, unknown>
      let arr = parent[key]
      if (!Array.isArray(arr)) {
        arr = []
        parent[key] = arr
      }
      const list = arr as unknown[]
      while (list.length <= index) list.push(null)

      if (isLast) {
        list[index] = text
        return
      }

      let next = list[index]
      if (next == null || typeof next !== "object" || Array.isArray(next)) {
        next = {}
        list[index] = next
      }
      current = next
      continue
    }

    if (current == null || typeof current !== "object" || Array.isArray(current)) {
      return
    }
    const parent = current as Record<string, unknown>
    if (isLast) {
      parent[seg] = text
      return
    }
    let next = parent[seg]
    if (next == null || typeof next !== "object" || Array.isArray(next)) {
      next = {}
      parent[seg] = next
    }
    current = next
  }
}

/**
 * Maps a display-copy field id onto the technical-sheet payload shape used by
 * the profile sheet (and PDF after the profile is re-read).
 */
export function mapDisplayCopyFieldIdToPayloadPath(id: string): string | null {
  const trimmed = id.trim()
  if (!trimmed) return null

  if (trimmed === "candidate.summary") return "candidate.profileSummary"
  if (trimmed === "workMode") return "candidate.workMode"
  if (trimmed === "desiredCity") return "candidate.desiredCity"

  if (trimmed.startsWith("candidate.")) return trimmed
  return null
}

/**
 * Applies proofread `fields` onto a profile-built technical sheet payload.
 * Does not mutate vacancy-filtered experience arrays from the vacancy sheet JSON.
 */
function cloneMutableCandidateArrays(
  source: Record<string, unknown>
): Record<string, unknown> {
  const candidate = { ...source }
  const skillsSameAsTechnical =
    Array.isArray(source.skills) && source.skills === source.technicalSkills

  for (const key of [
    "workExperience",
    "education",
    "languages",
    "technicalSkills",
    "skills",
    "softSkills",
    "certifications",
    "recognitions",
  ] as const) {
    const v = candidate[key]
    if (!Array.isArray(v)) continue
    if (key === "technicalSkills" && skillsSameAsTechnical && Array.isArray(candidate.skills)) {
      candidate.technicalSkills = candidate.skills
      continue
    }
    candidate[key] = v.map((item) =>
      item != null && typeof item === "object" && !Array.isArray(item)
        ? { ...(item as Record<string, unknown>) }
        : item
    )
  }

  if (skillsSameAsTechnical && Array.isArray(candidate.skills)) {
    candidate.technicalSkills = candidate.skills
  }

  return candidate
}

/**
 * Applies proofread `fields` onto a profile-built technical sheet payload.
 * Does not mutate vacancy-filtered experience arrays from the vacancy sheet JSON.
 */
export function applyTechnicalSheetDisplayCopyFields(
  payload: TechnicalSheetPayload,
  fields: TechnicalSheetDisplayField[]
): TechnicalSheetPayload {
  const sourceCandidate =
    payload.candidate != null &&
    typeof payload.candidate === "object" &&
    !Array.isArray(payload.candidate)
      ? (payload.candidate as Record<string, unknown>)
      : {}

  const next: TechnicalSheetPayload = {
    ...payload,
    candidate: cloneMutableCandidateArrays(sourceCandidate),
  }
  const candidate = ensureCandidateBag(next)

  for (const field of fields) {
    if (!field || typeof field.id !== "string") continue
    const text = typeof field.text === "string" ? field.text : String(field.text ?? "")
    const path = mapDisplayCopyFieldIdToPayloadPath(field.id)
    if (!path || !path.startsWith("candidate.")) continue

    setPathOnRecord(candidate, path.slice("candidate.".length), text)

    // skills[i] and technicalSkills[i] share the same list in the profile builder.
    const skillMatch = path.match(/^candidate\.skills\[(\d+)\]$/)
    if (skillMatch && Array.isArray(candidate.technicalSkills)) {
      const idx = Number(skillMatch[1])
      const tech = candidate.technicalSkills as unknown[]
      if (idx >= 0 && idx < tech.length) tech[idx] = text
    }
  }

  return next
}

function isLabelLeafKey(key: string): boolean {
  return LABEL_LEAF_KEYS.has(key.toLowerCase())
}

function titleCaseValueAtKey(key: string, value: unknown): unknown {
  if (typeof value === "string" && isLabelLeafKey(key)) {
    return titleCaseDisplayLabel(value)
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (typeof item === "string" && (key === "skills" || key === "technicalSkills")) {
        return titleCaseDisplayLabel(item)
      }
      if (item != null && typeof item === "object" && !Array.isArray(item)) {
        return titleCaseLabelsInRecord(item as Record<string, unknown>)
      }
      return item
    })
  }
  if (value != null && typeof value === "object" && !Array.isArray(value)) {
    return titleCaseLabelsInRecord(value as Record<string, unknown>)
  }
  return value
}

function titleCaseLabelsInRecord(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...record }
  for (const [key, value] of Object.entries(record)) {
    out[key] = titleCaseValueAtKey(key, value)
  }
  return out
}

/**
 * Local title-case for `normalized_only` responses (model did not persist).
 * Only touches short labels; leaves prose as-is.
 */
export function applyNormalizedOnlyTitleCase(
  payload: TechnicalSheetPayload
): TechnicalSheetPayload {
  const next: TechnicalSheetPayload = { ...payload }
  if (payload.candidate != null && typeof payload.candidate === "object" && !Array.isArray(payload.candidate)) {
    next.candidate = titleCaseLabelsInRecord(payload.candidate as Record<string, unknown>)
  }
  if (payload.personal != null && typeof payload.personal === "object" && !Array.isArray(payload.personal)) {
    next.personal = titleCaseLabelsInRecord(payload.personal as Record<string, unknown>)
  }
  if (
    payload.personalData != null &&
    typeof payload.personalData === "object" &&
    !Array.isArray(payload.personalData)
  ) {
    next.personalData = titleCaseLabelsInRecord(payload.personalData as Record<string, unknown>)
  }
  return next
}

export function parseTechnicalSheetDisplayCopyResponse(
  raw: unknown
): TechnicalSheetDisplayCopyResponse | null {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null
  const root = raw as Record<string, unknown>
  const status = String(root.status ?? "").trim()
  if (
    status !== "cached" &&
    status !== "applied" &&
    status !== "partial" &&
    status !== "normalized_only"
  ) {
    return null
  }
  const sourceHash = String(root.sourceHash ?? "")
  const fieldsRaw = root.fields
  const fields: TechnicalSheetDisplayField[] = []
  if (Array.isArray(fieldsRaw)) {
    for (const item of fieldsRaw) {
      if (item == null || typeof item !== "object" || Array.isArray(item)) continue
      const row = item as Record<string, unknown>
      const id = typeof row.id === "string" ? row.id : ""
      if (!id) continue
      const text =
        typeof row.text === "string" ? row.text : row.text == null ? "" : String(row.text)
      fields.push({ id, text })
    }
  }
  return {
    status,
    sourceHash,
    fields,
  }
}
