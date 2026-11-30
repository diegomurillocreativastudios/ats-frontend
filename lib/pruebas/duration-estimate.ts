export type DurationWarningCode =
  | "exceeds_configured_duration"
  | "exceeds_max_duration"

export interface AssessmentDurationEstimate {
  estimatedMinutes: number
  configuredMinutes: number | null
  maxMinutes: number
  warnings: DurationWarningCode[]
}

const KNOWN_WARNINGS = new Set<string>([
  "exceeds_configured_duration",
  "exceeds_max_duration",
])

export function normalizeDurationEstimate(
  raw: unknown,
): AssessmentDurationEstimate | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null
  }
  const record = raw as Record<string, unknown>
  const estimated =
    typeof record.estimatedMinutes === "number" &&
    Number.isFinite(record.estimatedMinutes)
      ? Math.max(0, Math.round(record.estimatedMinutes))
      : null
  if (estimated === null) return null

  const configured =
    typeof record.configuredMinutes === "number" &&
    Number.isFinite(record.configuredMinutes)
      ? Math.round(record.configuredMinutes)
      : null

  const max =
    typeof record.maxMinutes === "number" &&
    Number.isFinite(record.maxMinutes) &&
    record.maxMinutes > 0
      ? Math.round(record.maxMinutes)
      : 120

  const warnings = Array.isArray(record.warnings)
    ? record.warnings.filter(
        (item): item is DurationWarningCode =>
          typeof item === "string" && KNOWN_WARNINGS.has(item),
      )
    : []

  return {
    estimatedMinutes: estimated,
    configuredMinutes: configured,
    maxMinutes: max,
    warnings,
  }
}
