import { getTranslations } from "next-intl/server"
import { AdminBackgroundJobsContent } from "@/components/portal-admin/AdminBackgroundJobsContent"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.adminPortal.backgroundJobs")
  return {
    title: t("title"),
    description: t("description"),
  }
}

export default function PortalAdminBackgroundJobsPage() {
  return <AdminBackgroundJobsContent />
}
