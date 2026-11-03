/**
 * Interview-prep orientation from AI match scoring (`recruiterGuide`).
 * Separate from strengths / considerations; never a hire verdict.
 */

export interface RecruiterGuide {
  probeFocus: string | null
  approach: string | null
  fitnessChecks: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function trimField(value: unknown): string | null {
  if (value == null) return null
  const text = String(value).trim()
  return text === "" ? null : text
}

function pickField(raw: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue
    const trimmed = trimField(raw[key])
    if (trimmed != null) return trimmed
  }
  return null
}

/**
 * Reads `recruiterGuide` / `recruiter_guide` from a match or applicant payload.
 * Returns null when the guide is missing or all three fields are empty.
 */
export function readRecruiterGuide(source: unknown): RecruiterGuide | null {
  const root = asRecord(source)
  if (!root) return null

  const guideRaw =
    root.recruiterGuide ?? root.recruiter_guide ?? root.RecruiterGuide ?? null
  if (guideRaw == null) return null

  const guide = asRecord(guideRaw)
  if (!guide) return null

  const probeFocus = pickField(guide, ["probeFocus", "probe_focus", "ProbeFocus"])
  const approach = pickField(guide, ["approach", "Approach"])
  const fitnessChecks = pickField(guide, [
    "fitnessChecks",
    "fitness_checks",
    "FitnessChecks",
  ])

  if (probeFocus == null && approach == null && fitnessChecks == null) return null

  return { probeFocus, approach, fitnessChecks }
}

export function hasRecruiterGuideContent(guide: RecruiterGuide | null | undefined): boolean {
  if (!guide) return false
  return !!(guide.probeFocus || guide.approach || guide.fitnessChecks)
}
