"use client"

import { useParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"

import { VacancyPruebasScreen } from "@/components/pruebas/wizard/vacancy-pruebas-screen"
import { RrhhInterviewsShell } from "@/components/rrhh/interviews/rrhh-interviews-shell"
import { useResolvedRecruiterVacancyPath } from "@/hooks/use-resolved-recruiter-vacancy-path"
import { SHOW_VACANCY_ASSESSMENT_WIZARD } from "@/lib/pruebas/wizard-feature"
import { buildRecruiterVacancyPath } from "@/lib/vacancies/vacancy-public-path"

/** Pantalla Pruebas de la vacante (ATS-PR-003, F-1 / R-1). */
export default function VacancyPruebasPage() {
  const params = useParams()
  const tVacancies = useTranslations("RecruiterPortal.vacancies")
  const tTab = useTranslations("PruebasPortal.vacancyTab")
  const raw = params?.id
  const pathSegment = Array.isArray(raw) ? raw[0] : raw ?? ""
  const resolved = useResolvedRecruiterVacancyPath(pathSegment, { pathSuffix: "pruebas" })
  const detailHref = buildRecruiterVacancyPath({ id: resolved.vacancyId || pathSegment, publicSlug: resolved.publicSlug })

  return (
    <RrhhInterviewsShell
      breadcrumbLabel={tVacancies("breadcrumb")}
      breadcrumbTrail={[
        { label: tVacancies("breadcrumb"), href: "/portal-rrhh/vacantes" },
        { label: tTab("detail"), href: detailHref },
        { label: tTab("title") },
      ]}
      lockMainScroll={false}
    >
      <div className="mx-auto max-w-6xl">
        {resolved.vacancyId ? (
          <VacancyPruebasScreen vacancyId={resolved.vacancyId} aiEnabled={SHOW_VACANCY_ASSESSMENT_WIZARD} />
        ) : (
          <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
            <Loader2 className="size-8 animate-spin text-vo-purple" aria-hidden />
          </div>
        )}
      </div>
    </RrhhInterviewsShell>
  )
}
