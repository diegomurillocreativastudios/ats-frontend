/**
 * T2799: riesgo de integridad de un intento (solo RRHH; el candidato nunca lo ve).
 * Las señales son informativas y no afectan el puntaje.
 */
export type IntegrityLevel = "low" | "medium" | "high"
export type IntegritySeverity = "info" | "medium" | "high"

export interface IntegrityReason {
  code: string
  severity: IntegritySeverity
  count: number
  totalSeconds: number | null
  /** Texto redactado por el back (solo es/en); respaldo para códigos desconocidos. */
  text: string
}

export interface IntegritySummary {
  level: IntegrityLevel
  reasons: IntegrityReason[]
}

/** Códigos con texto propio en `messages/` (PruebasPortal.integrity.reasons). */
export const KNOWN_INTEGRITY_REASON_CODES: ReadonlySet<string> = new Set([
  "tab_hidden",
  "paste",
  "copy",
  "cut",
  "device_changed",
  "parallel_tab",
  "resumed_by_recruiter",
  "seen_before_cut",
  "auto_submitted_at_deadline",
])

const LEVELS: ReadonlySet<string> = new Set(["low", "medium", "high"])
const SEVERITIES: ReadonlySet<string> = new Set(["info", "medium", "high"])

function rec(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** `null` si no hay nivel (seguimiento sin intento enviado) o llega un valor desconocido. */
export function normalizeIntegrityLevel(value: unknown): IntegrityLevel | null {
  if (typeof value !== "string") return null
  const level = value.trim().toLowerCase()
  return LEVELS.has(level) ? (level as IntegrityLevel) : null
}

export function normalizeIntegritySummary(raw: unknown): IntegritySummary | null {
  const r = rec(raw)
  if (!r) return null
  const level = normalizeIntegrityLevel(r.level)
  if (!level) return null
  const reasons: IntegrityReason[] = []
  for (const item of Array.isArray(r.reasons) ? r.reasons : []) {
    const reason = rec(item)
    if (!reason || typeof reason.code !== "string") continue
    const severity =
      typeof reason.severity === "string" && SEVERITIES.has(reason.severity)
        ? (reason.severity as IntegritySeverity)
        : "info"
    reasons.push({
      code: reason.code,
      severity,
      count: typeof reason.count === "number" && Number.isFinite(reason.count) ? reason.count : 0,
      totalSeconds:
        typeof reason.totalSeconds === "number" && Number.isFinite(reason.totalSeconds)
          ? reason.totalSeconds
          : null,
      text: typeof reason.text === "string" ? reason.text : "",
    })
  }
  return { level, reasons }
}

/** "45 s", "2 min 5 s", "1 h 3 min": corto y sin depender del idioma. */
export function formatIntegrityDuration(totalSeconds: number | null): string {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds < 0) return ""
  const s = Math.round(totalSeconds)
  if (s < 60) return `${s} s`
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return s % 60 === 0 ? `${minutes} min` : `${minutes} min ${s % 60} s`
  const hours = Math.floor(minutes / 60)
  return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
}

/** Motivos de no poder retomar (GET resume-options). */
export type ResumeBlockReason =
  | "not_timed_out"
  | "no_pending_questions"
  | "resume_limit_reached"
  | "resume_pending"
  | "application_closed"
  | "no_time_limit"
  | "no_attempt"

export const KNOWN_RESUME_REASONS: ReadonlySet<string> = new Set([
  "not_timed_out",
  "no_pending_questions",
  "resume_limit_reached",
  "resume_pending",
  "application_closed",
  "no_time_limit",
  "no_attempt",
])

export interface ResumeOptions {
  canResume: boolean
  reason: string | null
  pendingQuestions: number
  totalQuestions: number
  durationMinutes: number | null
  suggestedMinutes: number | null
  maxMinutes: number
}

export function normalizeResumeOptions(raw: unknown): ResumeOptions | null {
  const r = rec(raw)
  if (!r) return null
  const num = (key: string): number | null =>
    typeof r[key] === "number" && Number.isFinite(r[key] as number) ? (r[key] as number) : null
  return {
    canResume: r.canResume === true,
    reason: typeof r.reason === "string" ? r.reason : null,
    pendingQuestions: num("pendingQuestions") ?? 0,
    totalQuestions: num("totalQuestions") ?? 0,
    durationMinutes: num("durationMinutes"),
    suggestedMinutes: num("suggestedMinutes"),
    maxMinutes: num("maxMinutes") ?? 0,
  }
}

export interface ResumeGrant {
  takeUrl: string
  accessToken: string
  minutes: number
  pendingQuestions: number
  expiresAtUtc: string | null
  emailRequested: boolean
}

export function normalizeResumeGrant(raw: unknown): ResumeGrant | null {
  const r = rec(raw)
  if (!r || typeof r.takeUrl !== "string" || !r.takeUrl) return null
  return {
    takeUrl: r.takeUrl,
    accessToken: typeof r.accessToken === "string" ? r.accessToken : "",
    minutes: typeof r.minutes === "number" ? r.minutes : 0,
    pendingQuestions: typeof r.pendingQuestions === "number" ? r.pendingQuestions : 0,
    expiresAtUtc: typeof r.expiresAtUtc === "string" ? r.expiresAtUtc : null,
    emailRequested: r.emailRequested === true,
  }
}
