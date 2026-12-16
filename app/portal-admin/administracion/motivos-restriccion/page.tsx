import { getTranslations } from "next-intl/server"
import { AdminRestrictionReasonsContent } from "@/components/portal-admin/AdminRestrictionReasonsContent"

export async function generateMetadata() {
  const t = await getTranslations("CandidateRestrictions.admin")
  return {
    title: t("title"),
    description: t("description"),
  }
}

export default function PortalAdminRestrictionReasonsPage() {
  return <AdminRestrictionReasonsContent />
}
