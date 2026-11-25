import { getTranslations } from "next-intl/server"
import { CandidateAssessmentsList } from "@/components/candidato/assessments/candidate-assessments-list"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.candidatePortal.evaluations")
  return {
    title: { absolute: t("title") },
    description: t("description"),
  }
}

export default function PortalCandidatoEvaluacionesPage() {
  return <CandidateAssessmentsList />
}
