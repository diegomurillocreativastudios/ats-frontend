"use client"

import { useCallback } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"

import { AssessmentWizardScreen } from "@/components/pruebas/wizard/assessment-wizard-screen"
import { RrhhInterviewsShell } from "@/components/rrhh/interviews/rrhh-interviews-shell"
import { useResolvedRecruiterVacancyPath } from "@/hooks/use-resolved-recruiter-vacancy-path"
import { buildRecruiterVacancyPath } from "@/lib/vacancies/vacancy-public-path"

/**
 * Wizard "Nueva evaluación con IA" (ATS-PR-003, F-2). Sin `?draft=` crea el borrador en servidor y fija
 * su id en la URL, para que recargar o volver con el mismo enlace retome lo capturado (CA-F6).
 */
export default function NewVacancyAssessmentPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const tVacancies = useTranslations("RecruiterPortal.vacancies")
  const tTab = useTranslations("PruebasPortal.vacancyTab")
  const tWizard = useTranslations("PruebasPortal.wizard")
  const raw = params?.id
  const pathSegment = Array.isArray(raw) ? raw[0] : raw ?? ""
  const resolved = useResolvedRecruiterVacancyPath(pathSegment, { pathSuffix: "pruebas/nueva" })
  const draftId = searchParams.get("draft") ?? undefined
  const source = { id: resolved.vacancyId || pathSegment, publicSlug: resolved.publicSlug }
  const pruebasHref = buildRecruiterVacancyPath(source, "pruebas")

  const onDraftCreated = useCallback(
    (id: string) => router.replace(`${buildRecruiterVacancyPath(source, "pruebas/nueva")}?draft=${encodeURIComponent(id)}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router, resolved.vacancyId, resolved.publicSlug],
  )

  return (
    <RrhhInterviewsShell
      breadcrumbLabel={tVacancies("breadcrumb")}
      breadcrumbTrail={[
        { label: tVacancies("breadcrumb"), href: "/portal-rrhh/vacantes" },
        { label: tTab("detail"), href: buildRecruiterVacancyPath(source) },
        { label: tTab("title"), href: pruebasHref },
        { label: tWizard("title") },
      ]}
      lockMainScroll={false}
    >
      {resolved.vacancyId ? (
        <AssessmentWizardScreen
          vacancyId={resolved.vacancyId}
          draftId={draftId}
          onDraftCreated={onDraftCreated}
        />
      ) : (
        <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
          <Loader2 className="size-8 animate-spin text-vo-purple" aria-hidden />
        </div>
      )}
    </RrhhInterviewsShell>
  )
}
