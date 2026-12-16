import { IpipVersionDetailScreen } from "@/components/pruebas/ipip/ipip-version-detail"

interface PortalPruebasIpipVersionPageProps {
  params: Promise<{ instrumentId: string; versionId: string }>
}

export default async function PortalPruebasIpipVersionPage({
  params,
}: PortalPruebasIpipVersionPageProps) {
  const { instrumentId, versionId } = await params
  return (
    <IpipVersionDetailScreen
      instrumentId={instrumentId}
      versionId={versionId}
    />
  )
}
