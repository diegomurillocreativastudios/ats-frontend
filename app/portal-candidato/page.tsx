import { getTranslations } from "next-intl/server"
import CandidatePortalHome from "@/components/candidato/candidate-portal-home"
import { APPLICATION_QUERY_PARAM } from "@/lib/post-apply"

export async function generateMetadata() {
  const t = await getTranslations("Metadata.candidatePortal.home")
  return {
    title: { absolute: t("title") },
    description: t("description"),
  }
}

export default async function CandidatePortalHomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const requested = (await searchParams)[APPLICATION_QUERY_PARAM]
  return (
    <CandidatePortalHome
      initialApplicationId={typeof requested === "string" ? requested : null}
    />
  )
}
