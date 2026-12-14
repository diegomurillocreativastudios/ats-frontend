"use client"

import { Suspense, useEffect, useState } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Loader2 } from "lucide-react"

import { ErrorState } from "@/components/pruebas/shared/error-state"
import { RrhhInterviewsShell } from "@/components/rrhh/interviews/rrhh-interviews-shell"
import { Button } from "@/components/ui/Button"
import { resolveRecruiterVacancyIdFromPathSegment } from "@/lib/api/recruiter-vacancy-by-path"
import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"
import { buildEvaluationOverviewPath } from "@/lib/rrhh/evaluation-overview"

function VacancyEvaluationRedirectContent() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const tDash = useTranslations("PruebasPortal.evaluationDashboard")

  const raw = params?.id
  const pathSegment = Array.isArray(raw) ? raw[0] : (raw ?? "")
  const applicationId = searchParams?.get("applicationId")?.trim() || null
  const returnTo = parseSafeRrhhReturnTo(searchParams?.get("returnTo") ?? null)

  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false

    void resolveRecruiterVacancyIdFromPathSegment(pathSegment)
      .then((resolved) => {
        if (cancelled) return
        if (!resolved?.id) {
          setError(true)
          return
        }
        setError(false)
        router.replace(
          buildEvaluationOverviewPath({
            vacancyId: resolved.id,
            applicationId,
            returnTo,
          }),
        )
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })

    return () => {
      cancelled = true
    }
  }, [pathSegment, applicationId, returnTo, router, attempt])

  return (
    <RrhhInterviewsShell
      breadcrumbLabel={t("breadcrumb")}
      breadcrumbTrail={[{ label: t("breadcrumb") }]}
      lockMainScroll={false}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-8">
        {error ? (
          <ErrorState
            title={tDash("states.notFoundTitle")}
            description={tDash("states.notFoundDescription")}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  // Reintenta resolver la vacante en lugar de salir a otra sección.
                  setError(false)
                  setAttempt((n) => n + 1)
                }}
              >
                {t("retry")}
              </Button>
            }
          />
        ) : (
          <div
            className="flex min-h-[40vh] items-center justify-center"
            role="status"
            aria-live="polite"
          >
            <Loader2
              className="size-8 animate-spin text-vo-purple"
              aria-hidden
            />
          </div>
        )}
      </div>
    </RrhhInterviewsShell>
  )
}

export default function VacancyEvaluationDashboardPage() {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[40vh] items-center justify-center"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-8 animate-spin text-vo-purple" aria-hidden />
        </div>
      }
    >
      <VacancyEvaluationRedirectContent />
    </Suspense>
  )
}
