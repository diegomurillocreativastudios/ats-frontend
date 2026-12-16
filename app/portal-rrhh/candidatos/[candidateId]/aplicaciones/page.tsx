"use client"

import { Suspense } from "react"
import { useParams, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell"
import { CandidateApplicationHistory } from "@/components/candidatos/candidate-application-history"
import PortalPageHeader from "@/components/ui/PortalPageHeader"

function CandidateApplicationsContent() {
  const t = useTranslations("RecruiterPortal.candidateApplicationHistory")
  const tDetail = useTranslations("RecruiterPortal.candidates")
  const params = useParams()
  const searchParams = useSearchParams()
  const raw = params?.candidateId
  const candidateId = Array.isArray(raw) ? raw[0] : (raw ?? "")
  const currentVacancyId = searchParams?.get("vacancyId") || null

  const trail = [
    { label: tDetail("breadcrumb"), href: "/portal-rrhh/candidatos" },
    {
      label: t("profile"),
      href: `/portal-rrhh/candidatos/${encodeURIComponent(candidateId)}`,
    },
    { label: t("breadcrumb") },
  ]

  return (
    <RrhhPortalShell breadcrumbLabel={t("breadcrumb")} breadcrumbTrail={trail}>
      <div className="flex min-h-full min-w-0 flex-col gap-6 p-4 pb-24 md:p-8 md:pb-28">
        <PortalPageHeader title={t("title")} description={t("description")} />
        {candidateId ? (
          <CandidateApplicationHistory
            candidateId={candidateId}
            currentVacancyId={currentVacancyId}
          />
        ) : null}
      </div>
    </RrhhPortalShell>
  )
}

export default function CandidateApplicationsPage() {
  return (
    <Suspense fallback={null}>
      <CandidateApplicationsContent />
    </Suspense>
  )
}
