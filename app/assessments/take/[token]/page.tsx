import { getTranslations } from "next-intl/server"
import { PublicAssessmentTake } from "@/components/candidato/assessments/public-assessment-take"

export async function generateMetadata() {
  const t = await getTranslations("PublicAssessmentTake")
  return {
    title: { absolute: t("metaTitle") },
    // El enlace lleva un token personal: no se indexa.
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  }
}

export default async function PublicAssessmentTakePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  return <PublicAssessmentTake token={token} />
}
