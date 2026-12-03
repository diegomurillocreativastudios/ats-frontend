import { PruebasEvaluationEditor } from "@/components/pruebas/evaluations/pruebas-evaluation-editor"

interface PortalPruebasEvaluationEditPageProps {
  params: Promise<{ testId: string }>
  searchParams: Promise<{ vincular?: string | string[] }>
}

export default async function PortalPruebasEvaluationEditPage({
  params,
  searchParams,
}: PortalPruebasEvaluationEditPageProps) {
  const { testId } = await params
  const { vincular } = await searchParams
  const linkVacancyId = Array.isArray(vincular) ? vincular[0] : vincular
  return (
    <PruebasEvaluationEditor
      mode="edit"
      testId={testId}
      linkVacancyId={linkVacancyId?.trim() || undefined}
    />
  )
}
