import { PruebasTemplateDetail } from "@/components/pruebas/library/pruebas-template-detail"

interface PortalPruebasTemplateDetailPageProps {
  params: Promise<{ templateId: string }>
}

export default async function PortalPruebasTemplateDetailPage({
  params,
}: PortalPruebasTemplateDetailPageProps) {
  const { templateId } = await params
  return <PruebasTemplateDetail templateId={templateId} />
}
