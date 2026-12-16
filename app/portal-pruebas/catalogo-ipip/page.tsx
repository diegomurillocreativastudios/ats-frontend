import { Suspense } from "react"

import { IpipInstrumentsList } from "@/components/pruebas/ipip/ipip-instruments-list"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"

export default function PortalPruebasIpipCatalogPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
          <LoadingSkeleton rows={4} />
        </div>
      }
    >
      <IpipInstrumentsList />
    </Suspense>
  )
}
