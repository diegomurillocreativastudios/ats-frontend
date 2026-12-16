import { getTranslations } from "next-intl/server"
import AdminOpsContent from "@/components/portal-admin/ops/AdminOpsContent"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.adminPortal.metricsAlerts")
  return {
    title: t("title"),
    description: t("description"),
  }
}

export default function PortalAdminOpsMetricsAlertsPage() {
  return <AdminOpsContent />
}
