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
  status: "completed" | "current" | "pending" | "skipped" | "rejected"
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
