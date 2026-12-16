function asRecord(value: unknown): Record<string, unknown> | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null
  }
  return value as Record<string, unknown>
}

function asBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value
  return null
}

/**
 * Reads the informational `hired` flag from any recruiter candidate shape:
 * flat DTO (`hired`), application (`candidateProfile.hired`), match result
 * (`candidateDocument.candidateProfile.hired`) or the bank list
 * (`recruitment.hired`). Returns `false` when the flag is absent.
 */
export function readCandidateHired(source: unknown): boolean {
  const root = asRecord(source)
  if (!root) return false
  const candidates: unknown[] = [
    root.hired,
    root.Hired,
    asRecord(root.candidateProfile)?.hired,
    asRecord(asRecord(root.candidateDocument)?.candidateProfile)?.hired,
    asRecord(root.recruitment)?.hired,
  ]
  for (const value of candidates) {
    const parsed = asBoolean(value)
    if (parsed != null) return parsed
  }
  return false
}
