import { getTranslations } from "next-intl/server"
import { AdminPlatformLocaleContent } from "@/components/portal-admin/AdminPlatformLocaleContent"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.adminPortal.platformLocale")
  return {
    title: t("title"),
    description: t("description"),
  }
}

export default function PortalAdminPlatformLocalePage() {
  return <AdminPlatformLocaleContent />
}
