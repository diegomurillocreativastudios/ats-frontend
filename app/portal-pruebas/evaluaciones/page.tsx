import { PruebasEvaluationsList } from "@/components/pruebas/evaluations/pruebas-evaluations-list"

interface PortalPruebasEvaluacionesPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function PortalPruebasEvaluacionesPage({
  searchParams,
}: PortalPruebasEvaluacionesPageProps) {
  const params = await searchParams
  const crear = params.crear
  const initialCreateOpen =
    crear === "1" || (Array.isArray(crear) && crear.includes("1"))

  return <PruebasEvaluationsList initialCreateOpen={initialCreateOpen} />
}
