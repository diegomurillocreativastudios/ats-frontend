import { getTranslations } from "next-intl/server"
import { RecruiterDashboard } from "@/components/rrhh/dashboard/recruiter-dashboard"
import { toMetadataTitle } from "@/lib/seo/public-metadata"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.recruiterDashboard")
  return {
    title: toMetadataTitle(t("title")),
    description: t("description"),
  }
}

export default function PortalRRHHRootPage() {
  return <RecruiterDashboard />
}
