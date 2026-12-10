"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"

import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import CandidatesTabs from "@/components/rrhh/restrictions/CandidatesTabs"
import RestrictedCandidatesView from "@/components/rrhh/restrictions/RestrictedCandidatesView"

/** Vista Restringidos (CA-29 a CA-33, CA-42). `?vista=coincidencias` abre la revisión de coincidencias. */
function RestrictedCandidatesContent() {
  const searchParams = useSearchParams()
  const initialView = searchParams?.get("vista") === "coincidencias" ? "matches" : "restrictions"
  return <RestrictedCandidatesView key={initialView} initialView={initialView} />
}

export default function RestrictedCandidatesPage() {
  const t = useTranslations("CandidateRestrictions")

  return (
    <RrhhPortalShell breadcrumbLabel={t("view.title")} lockMainScroll>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <section className="shrink-0 space-y-4 px-4 pt-4 md:px-6 md:pt-6 lg:px-8">
          <PortalPageHeader className="shrink-0 gap-3 pb-0" title={t("view.title")} description={t("view.description")} />
          <CandidatesTabs active="restricted" />
        </section>
        <section className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-4 md:px-6 lg:px-8">
          <Suspense fallback={null}>
            <RestrictedCandidatesContent />
          </Suspense>
        </section>
      </div>
    </RrhhPortalShell>
  )
}
