import { PortalPruebasNewAiScreen } from "@/components/pruebas/wizard/portal-pruebas-new-ai-screen"

interface PortalPruebasEvaluationNewAiPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function firstParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value.trim() || undefined
  if (Array.isArray(value)) return value[0]?.trim() || undefined
  return undefined
}

export default async function PortalPruebasEvaluationNewAiPage({
  searchParams,
}: PortalPruebasEvaluationNewAiPageProps) {
  const params = await searchParams
  return (
    <PortalPruebasNewAiScreen
      vacancyId={firstParam(params.vacancyId)}
      draftId={firstParam(params.draft)}
    />
  )
}
