import { getTranslations } from "next-intl/server"
import { CandidateAssessmentTake } from "@/components/candidato/assessments/candidate-assessment-take"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.candidatePortal.evaluations")
  return {
    title: { absolute: t("takeTitle") },
    description: t("takeDescription"),
  }
}

export default async function EvaluacionPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>
}) {
  const { assignmentId } = await params
  return <CandidateAssessmentTake assignmentId={assignmentId} />
}
