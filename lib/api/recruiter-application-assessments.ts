import { apiClient } from "@/lib/api"

export type AssessmentGlobalResultStatus = "final" | "provisional" | "failed"
export type AssessmentPassStatus = "passed" | "failed" | "not_applicable"
export type AssessmentQuestionSource = "automatic" | "manual" | "ai" | "pending"

export interface AssessmentSourceCounts {
  automatic: number
  manual: number
  ai: number
  pending: number
}

export interface AssessmentGlobalSection {
  key: string
  title: string
  earned: number
  max: number
  percent: number
  hasPending: boolean
}

export interface AssessmentGlobalCompetency {
  key: string
  name: string
  weightPercent: number
  earned: number
  max: number
  percent: number
  contributesToTotal: boolean
  hasPending: boolean
}

export interface AssessmentGlobalQuestion {
  versionQuestionId: string
  sectionKey: string
  competencyKey: string
  type: string
  earned: number
  max: number
  source: AssessmentQuestionSource
}

export interface AssessmentGlobalResult {
  sessionId: string
  attemptNumber: number
  status: AssessmentGlobalResultStatus
  totalPercent: number | null
  passingScorePercent: number | null
  passStatus: AssessmentPassStatus | null
  breakdownAvailable: boolean
  algorithmVersion: string
  pendingQuestions: number
  sourceCounts: AssessmentSourceCounts
  sections: AssessmentGlobalSection[]
  competencies: AssessmentGlobalCompetency[]
  questions: AssessmentGlobalQuestion[]
}

export interface AssessmentSessionSummary {
  sessionId: string
  attemptNumber: number
  scoringStatus: string
  rawScore: number | null
  maxScore: number | null
  normalizedScore: number | null
  scoredAtUtc: string | null
  algorithmVersion: string
  globalResult: AssessmentGlobalResult | null
}

export interface AssessmentAssignmentSummary {
  assignmentId: string
  status: string
  vacancyAssessmentId: string
  assessmentTitle: string
  pendingManualReview: boolean
  sessions: AssessmentSessionSummary[]
  globalResult: AssessmentGlobalResult | null
}

export interface ApplicationAssessmentsResponse {
  applicationId: string
  assignments: AssessmentAssignmentSummary[]
}

/** Fetches all assessment assignments and consolidated global results for one application. */
export async function fetchApplicationAssessments(
  applicationId: string,
): Promise<ApplicationAssessmentsResponse> {
  const raw = await apiClient.get(
    `/api/recruiter/applications/${encodeURIComponent(applicationId)}/assessments`,
  )
  return raw as ApplicationAssessmentsResponse
}
