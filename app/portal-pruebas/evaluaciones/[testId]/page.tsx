import { PruebasEvaluationDetail } from "@/components/pruebas/evaluations/pruebas-evaluation-detail"
import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"

interface PortalPruebasEvaluationDetailPageProps {
  params: Promise<{ testId: string }>
  searchParams: Promise<{ returnTo?: string | string[] }>
}

export default async function PortalPruebasEvaluationDetailPage({
  params,
  searchParams,
}: PortalPruebasEvaluationDetailPageProps) {
  const { testId } = await params
  const { returnTo: rawReturnTo } = await searchParams
  // Llegando desde RRHH (pestaña Pruebas de una vacante) se ofrece volver allí.
  const returnTo = parseSafeRrhhReturnTo(
    Array.isArray(rawReturnTo) ? rawReturnTo[0] : rawReturnTo,
  )
  return <PruebasEvaluationDetail testId={testId} returnTo={returnTo} />
}
