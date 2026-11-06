import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { PruebasPortalShell } from "@/components/pruebas/layout/pruebas-portal-shell"
import { PORTAL_SELECTION_PATH } from "@/lib/portal-access"
import { isPortalPruebasEnabled } from "@/lib/pruebas/portal-flag"
import { NOINDEX_NOFOLLOW } from "@/lib/seo/public-metadata"
import { requirePortalRecruiterUser } from "@/lib/server-session-user"

export const dynamic = "force-dynamic"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.pruebasPortal")
  return {
    title: t("title"),
    description: t("description"),
    robots: NOINDEX_NOFOLLOW,
  }
}

export default async function PortalPruebasLayout({
  children,
}: {
  children: ReactNode
}) {
  if (!isPortalPruebasEnabled()) {
    redirect(PORTAL_SELECTION_PATH)
  }
  await requirePortalRecruiterUser()
  return <PruebasPortalShell>{children}</PruebasPortalShell>
}
