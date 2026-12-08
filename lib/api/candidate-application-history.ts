import { apiClient } from "@/lib/api"

export type CandidateApplicationSource =
  | "Recruiter"
  | "Personal"
  | "PersonalAppliance"
  | "LinkedIn"
  | "Referral"
  | "JobBoard"
  | "Other"

export interface CandidateApplicationHistoryItem {
  applicationId: string
  vacancyId: string
  vacancyTitle: string
  companyId: string
  companyName: string
  stageId: string
  stageName: string
  statusId: string
  statusName: string
  isWithdrawn: boolean
  isDiscarded: boolean
  isHired: boolean
  /** Enum del backend; puede llegar un valor no listado. */
  source: CandidateApplicationSource | (string & {})
  /** Escala 0–100. 0 = no se corrió el análisis de match. */
  matchScore: number
  appliedAt: string
  updatedAt: string
  hiredAtUtc: string | null
}

/** 404: el candidato no existe o el usuario no tiene acceso (el backend no los distingue). */
export class CandidateNotFoundError extends Error {
  constructor(message = "Candidate not found.") {
    super(message)
    this.name = "CandidateNotFoundError"
  }
}

/**
 * Historial de aplicaciones del candidato, de la más reciente a la más antigua.
 * GET /api/recruiter/candidates/{candidateProfileId}/applications
 */
export async function getCandidateApplicationHistory(
  candidateProfileId: string
): Promise<CandidateApplicationHistoryItem[]> {
  try {
    const data = await apiClient.get(
      `/api/recruiter/candidates/${encodeURIComponent(candidateProfileId)}/applications`
    )
    return Array.isArray(data) ? (data as CandidateApplicationHistoryItem[]) : []
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      (err as { status?: number }).status === 404
    ) {
      throw new CandidateNotFoundError()
    }
    throw err
  }
}
