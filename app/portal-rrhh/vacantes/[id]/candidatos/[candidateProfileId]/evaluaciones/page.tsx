"use client"

import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { ArrowLeft, Loader2 } from "lucide-react"

import { ApplicationAssessmentSuiteView } from "@/components/rrhh/application-assessment-suite-view"
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell"
import { useRecruiterVacancySummary } from "@/hooks/use-recruiter-vacancy-summary"
import { useResolvedRecruiterVacancyPath } from "@/hooks/use-resolved-recruiter-vacancy-path"
import { buildRecruiterVacancyPath } from "@/lib/vacancies/vacancy-public-path"

export default function VacancyCandidateEvaluationsPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const rawVacancy = params?.id
  const rawCandidate = params?.candidateProfileId
  const pathSegment = Array.isArray(rawVacancy)
    ? rawVacancy[0]
    : (rawVacancy ?? "")
  const candidateProfileId = Array.isArray(rawCandidate)
    ? rawCandidate[0]
    : (rawCandidate ?? "")

  const applicationIdFromQuery = searchParams?.get("applicationId") ?? ""

  const resolved = useResolvedRecruiterVacancyPath(pathSegment, {
    pathSuffix: candidateProfileId
      ? `candidatos/${encodeURIComponent(candidateProfileId)}/evaluaciones`
      : "",
  })
  const vacancyId = resolved.vacancyId
  const vacancySummary = useRecruiterVacancySummary(vacancyId)

  const applicant = vacancySummary.applicantOptions.find(
    (o) => o.candidateProfileId === candidateProfileId,
  )
  const applicationId = applicationIdFromQuery

  const backHref = buildRecruiterVacancyPath({
    id: vacancyId || pathSegment,
    publicSlug: resolved.publicSlug,
  })

  const technicalSheetHref =
    vacancyId && candidateProfileId
      ? `${backHref}/candidatos/${encodeURIComponent(candidateProfileId)}/technical-sheet`
      : null

  const trail = [
    { label: "Vacantes", href: "/portal-rrhh/vacantes" },
    {
      label:
        resolved.loading || vacancySummary.loading
          ? "…"
          : vacancySummary.title?.trim() || "Vacante",
      href: backHref,
    },
    { label: "Evaluaciones" },
  ]

  return (
    <RrhhPortalShell breadcrumbLabel="RRHH" breadcrumbTrail={trail}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 md:p-8">
        <Link
          href={backHref}
          className="inline-flex w-fit items-center gap-2 font-sans text-sm font-medium text-[#256D35] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Volver a la vacante
        </Link>

        {resolved.loading || vacancySummary.loading ? (
          <div className="flex items-center justify-center py-14" role="status">
            <Loader2
              className="h-7 w-7 animate-spin text-[#6EB940]"
              aria-hidden
            />
          </div>
        ) : !applicationId ? (
          <div className="rounded-xl border border-[#E8F5E0] bg-white p-6 text-center font-sans text-sm text-[#57585B]">
            No se encontró una postulación activa para este candidato en la
            vacante.
          </div>
        ) : (
          <ApplicationAssessmentSuiteView
            applicationId={applicationId}
            candidateName={applicant?.label ?? null}
            vacancyTitle={vacancySummary.title}
            technicalSheetHref={technicalSheetHref}
          />
        )}
      </div>
    </RrhhPortalShell>
  )
}
