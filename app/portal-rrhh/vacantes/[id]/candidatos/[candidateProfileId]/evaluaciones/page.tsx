"use client"

import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { RETURN_TO_PARAM } from "@/lib/navigation/return-to"
import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"
import { ArrowLeft, Loader2 } from "lucide-react"

import { ApplicationAssessmentSuiteView } from "@/components/rrhh/application-assessment-suite-view"
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell"
import { useRecruiterVacancySummary } from "@/hooks/use-recruiter-vacancy-summary"
import { useResolvedRecruiterVacancyPath } from "@/hooks/use-resolved-recruiter-vacancy-path"
import type { ApplicationAssessmentsResponse } from "@/lib/api/recruiter-application-assessments"
import { buildRecruiterVacancyPath } from "@/lib/vacancies/vacancy-public-path"

const DEMO_SUITE: ApplicationAssessmentsResponse = {
  applicationId: "demo-application",
  assignments: [
    {
      assignmentId: "demo-tech-java",
      status: "Completed",
      vacancyAssessmentId: "va-java",
      assessmentTitle: "Java & Spring Boot",
      pendingManualReview: false,
      sessions: [],
      globalResult: {
        sessionId: "ses-demo-1",
        attemptNumber: 1,
        status: "final",
        totalPercent: 84.0,
        passingScorePercent: 65,
        passStatus: "passed",
        breakdownAvailable: true,
        algorithmVersion: "assessment-scoring-v2",
        pendingQuestions: 0,
        sourceCounts: { automatic: 7, manual: 2, ai: 0, pending: 0 },
        sections: [
          { key: "core", title: "Java Core & Concurrencia", earned: 9, max: 10, percent: 90, hasPending: false },
          { key: "spring", title: "Spring Boot & APIs", earned: 8.5, max: 10, percent: 85, hasPending: false },
          { key: "sql", title: "SQL & Persistencia", earned: 7, max: 10, percent: 70, hasPending: false },
        ],
        competencies: [
          { key: "java", name: "Java Core", weightPercent: 30, earned: 9, max: 10, percent: 90, contributesToTotal: true, hasPending: false },
          { key: "spring", name: "Spring Boot", weightPercent: 25, earned: 8.5, max: 10, percent: 85, contributesToTotal: true, hasPending: false },
          { key: "sql", name: "SQL & JPA", weightPercent: 20, earned: 7, max: 10, percent: 70, contributesToTotal: true, hasPending: false },
          { key: "security", name: "Seguridad API", weightPercent: 15, earned: 5.5, max: 10, percent: 55, contributesToTotal: true, hasPending: false },
          { key: "testing", name: "Testing JUnit", weightPercent: 10, earned: 9.5, max: 10, percent: 95, contributesToTotal: true, hasPending: false },
        ],
        questions: [
          { versionQuestionId: "q-1", sectionKey: "core", competencyKey: "java", type: "SingleChoice", earned: 5, max: 5, source: "automatic" },
          { versionQuestionId: "q-2", sectionKey: "spring", competencyKey: "spring", type: "MultipleChoice", earned: 4.5, max: 5, source: "automatic" },
          { versionQuestionId: "q-3", sectionKey: "spring", competencyKey: "security", type: "TrueFalse", earned: 5.5, max: 10, source: "automatic" },
          { versionQuestionId: "q-4", sectionKey: "sql", competencyKey: "sql", type: "OpenText", earned: 7, max: 10, source: "manual" },
          { versionQuestionId: "q-5", sectionKey: "core", competencyKey: "testing", type: "OpenText", earned: 9.5, max: 10, source: "manual" },
        ],
      },
    },
    {
      assignmentId: "demo-tech-arch",
      status: "Completed",
      vacancyAssessmentId: "va-arch",
      assessmentTitle: "Arquitectura & Cloud",
      pendingManualReview: true,
      sessions: [],
      globalResult: {
        sessionId: "ses-demo-2",
        attemptNumber: 1,
        status: "provisional",
        totalPercent: 62.0,
        passingScorePercent: 70,
        passStatus: null,
        breakdownAvailable: true,
        algorithmVersion: "assessment-scoring-v2",
        pendingQuestions: 1,
        sourceCounts: { automatic: 3, manual: 0, ai: 0, pending: 1 },
        sections: [
          { key: "cloud", title: "Contenedores & Cloud", earned: 7, max: 10, percent: 70, hasPending: false },
          { key: "design", title: "Diseño de Sistemas", earned: 5, max: 10, percent: 50, hasPending: true },
        ],
        competencies: [
          { key: "docker", name: "Docker & K8s", weightPercent: 40, earned: 7.5, max: 10, percent: 75, contributesToTotal: true, hasPending: false },
          { key: "messaging", name: "Eventos & Colas", weightPercent: 30, earned: 5, max: 10, percent: 50, contributesToTotal: true, hasPending: false },
          { key: "resilience", name: "Resiliencia", weightPercent: 30, earned: 0, max: 10, percent: 0, contributesToTotal: false, hasPending: true },
        ],
        questions: [],
      },
    },
    {
      assignmentId: "demo-psycho",
      status: "Completed",
      vacancyAssessmentId: "va-psy",
      assessmentTitle: "Perfil de Personalidad (IPIP)",
      pendingManualReview: false,
      sessions: [
        {
          sessionId: "ses-demo-3",
          attemptNumber: 1,
          scoringStatus: "Scored",
          rawScore: 120,
          maxScore: null,
          normalizedScore: null,
          scoredAtUtc: "2026-10-12T10:00:00Z",
          algorithmVersion: "psychometric-v1",
          globalResult: null,
        },
      ],
      globalResult: null,
    },
  ],
}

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
  const isDemoMode = searchParams?.get("demo") === "1"
  const assignmentIdFromQuery = searchParams?.get("assignmentId") ?? null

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

  const vacancyHref = buildRecruiterVacancyPath({
    id: vacancyId || pathSegment,
    publicSlug: resolved.publicSlug,
  })
  // Vuelve a la pantalla de origen (kanban con su pestaña, dashboard…); sin origen, a la vacante.
  const returnTo = parseSafeRrhhReturnTo(searchParams?.get(RETURN_TO_PARAM) ?? null)
  const backHref = returnTo ?? vacancyHref

  const technicalSheetHref =
    vacancyId && candidateProfileId
      ? `${vacancyHref}/candidatos/${encodeURIComponent(candidateProfileId)}/technical-sheet`
      : null

  const trail = [
    { label: "Vacantes", href: "/portal-rrhh/vacantes" },
    {
      label:
        resolved.loading || vacancySummary.loading
          ? "…"
          : vacancySummary.title?.trim() || "Vacante",
      href: vacancyHref,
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
          {returnTo ? "Volver" : "Volver a la vacante"}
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
            matchScorePercent={isDemoMode ? 82.5 : null}
            technicalSheetHref={technicalSheetHref}
            initialAssignmentId={assignmentIdFromQuery}
            loadAssessments={
              isDemoMode
                ? async () => ({ ...DEMO_SUITE, applicationId })
                : undefined
            }
          />
        )}
      </div>
    </RrhhPortalShell>
  )
}
