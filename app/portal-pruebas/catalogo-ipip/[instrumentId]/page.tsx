import { IpipVersionsList } from "@/components/pruebas/ipip/ipip-versions-list"

interface PortalPruebasIpipInstrumentPageProps {
  params: Promise<{ instrumentId: string }>
}

export default async function PortalPruebasIpipInstrumentPage({
  params,
}: PortalPruebasIpipInstrumentPageProps) {
  const { instrumentId } = await params
  return <IpipVersionsList instrumentId={instrumentId} />
}
