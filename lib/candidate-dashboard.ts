/**
 * Respuesta de GET /api/candidate/dashboard (backend .NET serializa en camelCase).
 */

export interface CandidatePortalStats {
  activeApplications: number
  pendingEvaluations: number
  upcomingInterviews: number
  unreadMessages: number
}

export interface ApplicationStage {
  id: string
  name: string
  order: number
  status: "current" | "pending" | "completed"
}

export interface CandidatePortalApplicationRow {
  id: string
  /** Vacancy Guid for linking portal rows to the public vacancy. */
  vacancyId?: string
  jobTitle: string
  companyLine: string
  statusLabel: string
  progressCurrent: number
  totalStages: number
  currentStageId?: string
  currentStageName?: string
  stages?: ApplicationStage[]
  /** 0 = Recruiter, 1 = Personal (postulación propia). */
  applicationSource?: number
}

export interface CandidatePortalActivity {
  id: string
  kind: string
  title: string
  detailLine: string
  statusLabel: string
  statusTone: string
  /** ISO 8601 UTC; present on interview activities when the API exposes it. */
  scheduledAtUtc?: string | null
}

export interface CandidatePortalDashboard {
  greetingName: string | null
  stats: CandidatePortalStats
  applications: CandidatePortalApplicationRow[]
  activities: CandidatePortalActivity[]
}
