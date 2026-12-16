import { getTranslations } from "next-intl/server"
import { CandidateAssessmentDetail } from "@/components/candidato/assessments/candidate-assessment-detail"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.candidatePortal.evaluations")
  return {
    title: { absolute: t("detailTitle") },
    description: t("detailDescription"),
  }
}

export default async function PortalCandidatoEvaluacionDetallePage({
  params,
}: {
  params: Promise<{ assignmentId: string }>
}) {
  const { assignmentId } = await params
  return <CandidateAssessmentDetail assignmentId={assignmentId} />
}
