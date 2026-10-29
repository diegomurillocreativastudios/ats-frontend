import { PruebasEvaluationCandidatePreview } from "@/components/pruebas/evaluations/pruebas-evaluation-candidate-preview"

interface PortalPruebasEvaluationPreviewPageProps {
  params: Promise<{ testId: string }>
}

export default async function PortalPruebasEvaluationPreviewPage({
  params,
}: PortalPruebasEvaluationPreviewPageProps) {
  const { testId } = await params
  return <PruebasEvaluationCandidatePreview testId={testId} />
}
