"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { ArrowLeft } from "lucide-react"
import { useTranslations } from "next-intl"

import { AssignmentResultSessions } from "@/components/pruebas/results/assignment-result-sessions"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import {
  fetchAssignmentResult,
  type AssignmentResult,
} from "@/lib/api/recruiter-assessments-results"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const BUTTON_CLASS =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

type LoadError = "not_found" | "generic"

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as { status?: unknown }).status === 404
  )
}

/** CA-5 y CA-7: vuelve a Resultados con la prueba, vacante y versión del resultado. */
export function buildResultsBackHref(result: AssignmentResult | null): string {
  const params = new URLSearchParams()
  if (result?.testId) params.set("test", result.testId)
  if (result?.vacancyId) params.set("vacancy", result.vacancyId)
  if (result?.testVersionId) params.set("version", result.testVersionId)
  const query = params.toString()
  return query
    ? `${PRUEBAS_HOME_HREF}/resultados?${query}`
    : `${PRUEBAS_HOME_HREF}/resultados`
}

/**
 * Página del resultado de un candidato (`/portal-pruebas/resultados/[assignmentId]`).
 * Spec docs/results-inline-integrity.md · CA-4, CA-5, CA-7.
 */
export function PruebasResultsDetailScreen() {
  const t = useTranslations("PruebasPortal.results")
  const tKind = useTranslations("PruebasPortal.results.kind")
  const params = useParams()
  const raw = params?.assignmentId
  const assignmentId = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] ?? "" : ""

  const [result, setResult] = useState<AssignmentResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<LoadError | null>(null)

  const load = useCallback(async () => {
    if (!assignmentId) {
      setLoadError("not_found")
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setLoadError(null)
    try {
      setResult(await fetchAssignmentResult(assignmentId))
    } catch (error) {
      setResult(null)
      setLoadError(isNotFound(error) ? "not_found" : "generic")
    } finally {
      setIsLoading(false)
    }
  }, [assignmentId])

  useEffect(() => {
    void load()
  }, [load])

  const backHref = buildResultsBackHref(result)
  const backLink = (
    <Link href={backHref} className={`${BUTTON_CLASS} w-fit`}>
      <ArrowLeft className="h-4 w-4" aria-hidden />
      {t("detail.backToList")}
    </Link>
  )

  const title = result?.candidateName
    ? t("detail.title", { name: result.candidateName })
    : t("detail.titleFallback")
  const subtitle = [result?.vacancyTitle, result?.testTitle].filter(Boolean).join(" · ")

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      {backLink}
      <PortalPageHeader title={title} description={subtitle || t("description")} />

      {isLoading ? (
        <div aria-busy="true" aria-live="polite">
          <LoadingSkeleton rows={6} />
          <span className="sr-only">{t("states.loading")}</span>
        </div>
      ) : loadError === "not_found" ? (
        <EmptyState
          title={t("states.notFoundTitle")}
          description={t("states.notFoundDescription")}
        />
      ) : loadError === "generic" ? (
        <ErrorState
          title={t("states.errorTitle")}
          description={t("states.errorDescription")}
          action={
            <button type="button" onClick={() => void load()} className={BUTTON_CLASS}>
              {t("states.retry")}
            </button>
          }
        />
      ) : result ? (
        <>
          {result.kind ? (
            <AssessmentTypeBadge kind={result.kind} label={tKind(result.kind)} />
          ) : null}
          <AssignmentResultSessions
            assignmentId={result.assignmentId}
            kind={result.kind ?? null}
            testTitle={result.testTitle ?? null}
            preloaded={result}
            hideKindBadge
          />
        </>
      ) : null}
    </div>
  )
}
