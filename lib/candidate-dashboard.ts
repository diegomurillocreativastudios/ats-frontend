/**
 * Respuesta de GET /api/candidate/dashboard (backend .NET serializa en camelCase).
 */

export interface CandidatePortalStats {
  activeApplications: number
  /** Ausente hasta la fase 2 del flujo post-aplicación. */
  pendingEvaluations?: number
  upcomingInterviews: number
  unreadMessages: number
}

export interface ApplicationStage {
  id: string
  name: string
  order: number
  status: "completed" | "current" | "pending" | "skipped" | "rejected"
}

/**
 * Estado estable de la postulación, independiente de los nombres configurables
 * del catálogo (`statusLabel`). `Closed` no distingue contratado/rechazado/descartado.
 */
export type CandidateApplicationStatusKey = "Active" | "Withdrawn" | "Closed"

const STATUS_KEYS: readonly CandidateApplicationStatusKey[] = [
  "Active",
  "Withdrawn",
  "Closed",
]

/** Devuelve la clave si es un valor conocido; `undefined` en otro caso (compatibilidad). */
export function normalizeApplicationStatusKey(
  raw: unknown
): CandidateApplicationStatusKey | undefined {
  if (typeof raw !== "string") return undefined
  const trimmed = raw.trim().toLowerCase()
  return STATUS_KEYS.find((key) => key.toLowerCase() === trimmed)
}

export interface CandidatePortalApplicationRow {
  id: string
  /** Vacancy Guid for linking portal rows to the public vacancy. */
  vacancyId?: string
  jobTitle: string
  companyLine: string
  statusLabel: string
  /** ISO 8601 UTC. Ausente hasta la fase 2 del flujo post-aplicación. */
  appliedAt?: string
  /**
   * El backend siempre lo envía. Opcional solo por compatibilidad: si falta o
   * llega un valor desconocido, el badge se comporta como "Active".
   */
  statusKey?: CandidateApplicationStatusKey
  progressCurrent: number
  totalStages: number
  currentStageId?: string
  currentStageName?: string
  stages?: ApplicationStage[]
  /** 0 = Recruiter, 1 = Personal (postulación propia). */
  applicationSource?: number
  /** Lo decide el backend: única fuente de verdad para mostrar "Retirar postulación". */
  canWithdraw: boolean
}

export interface CandidatePortalActivity {
  id: string
  /** Backend values: `interview` | `assessment`. */
  kind: string
  title: string
  detailLine: string
  statusLabel: string
  statusTone: string
}

export interface CandidatePortalDashboard {
  greetingName: string | null
  stats: CandidatePortalStats
  applications: CandidatePortalApplicationRow[]
  activities: CandidatePortalActivity[]
}
