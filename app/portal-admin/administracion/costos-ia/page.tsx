import { getTranslations } from "next-intl/server"
import AdminAiCostContent from "@/components/portal-admin/ai-cost/AdminAiCostContent"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.adminPortal.aiCost")
  return {
    title: t("title"),
    description: t("description"),
  }
}

export default function PortalAdminAiCostPage() {
  return <AdminAiCostContent />
}
