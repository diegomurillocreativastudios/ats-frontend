import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import {
  getKanbanRowId,
  type VacancyApplicantLike,
} from "@/lib/rrhh/vacancy-pipeline-stats"

export interface CanFinishVacancyProcessApplicant extends VacancyApplicantLike {
  stageName?: string | null
  stage_name?: string | null
}

export interface CanFinishVacancyProcessInput {
  vacancy: unknown
  applicants: ReadonlyArray<CanFinishVacancyProcessApplicant>
  stages: ReadonlyArray<
    Pick<RecruiterStageOption, "name" | "final" | "isHiredStage">
  >
  candidateStageOverrides?: Readonly<Record<string, string>>
}

function readBackendCanFinishProcess(vacancy: Record<string, unknown>): boolean {
  return (
    vacancy.canFinishProcess === true || vacancy.can_finish_process === true
  )
}

function readApplicantStageName(
  applicant: CanFinishVacancyProcessApplicant,
  index: number,
  candidateStageOverrides: Readonly<Record<string, string>>
): string {
  const rowId = getKanbanRowId(applicant, index)
  const rawStageName =
    candidateStageOverrides[rowId] ??
    applicant?.applicationStage ??
    applicant?.stage ??
    applicant?.stageName ??
    applicant?.stage_name

  return String(rawStageName ?? "").trim().toLowerCase()
}

export function canFinishVacancyProcess({
  vacancy,
  applicants,
  stages,
  candidateStageOverrides = {},
}: CanFinishVacancyProcessInput): boolean {
  if (!vacancy || typeof vacancy !== "object") return false

  const backendValue = readBackendCanFinishProcess(
    vacancy as Record<string, unknown>
  )

  const eligibleStageNames = new Set(
    stages
      .filter((stage) => stage?.final === true || stage?.isHiredStage === true)
      .map((stage) => String(stage?.name ?? "").trim().toLowerCase())
      .filter(Boolean)
  )

  const hasOverrides = Object.keys(candidateStageOverrides).length > 0

  if (applicants.length > 0 && eligibleStageNames.size > 0) {
    const hasApplicantInEligibleStage = applicants.some((applicant, index) => {
      const stageName = readApplicantStageName(
        applicant,
        index,
        candidateStageOverrides
      )
      return stageName !== "" && eligibleStageNames.has(stageName)
    })

    if (hasOverrides) {
      return hasApplicantInEligibleStage
    }

    return backendValue || hasApplicantInEligibleStage
  }

  return backendValue
}
