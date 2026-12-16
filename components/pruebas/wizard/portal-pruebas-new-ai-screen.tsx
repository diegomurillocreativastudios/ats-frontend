"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"

import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { AssessmentWizardScreen } from "@/components/pruebas/wizard/assessment-wizard-screen"
import { VacancyPickerField } from "@/components/pruebas/wizard/vacancy-picker-field"
import { Button } from "@/components/ui/Button"
import { fetchRecruiterVacancyOptions, type RecruiterVacancyOption } from "@/lib/api/admin-interviews-calendar"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

export interface PortalPruebasNewAiScreenProps {
  vacancyId?: string
  draftId?: string
}

/**
 * Entrada nativa de Portal Pruebas al wizard de evaluaciones con IA (ATS-PR-003 · CA-P2).
 * Si falta `vacancyId`, permite elegir la vacante antes de crear el borrador.
 */
export function PortalPruebasNewAiScreen({ vacancyId, draftId }: PortalPruebasNewAiScreenProps) {
  const router = useRouter()
  const t = useTranslations("PruebasPortal.evaluations.aiPicker")
  const [selectedVacancyId, setSelectedVacancyId] = useState(vacancyId ?? "")
  const [vacancies, setVacancies] = useState<RecruiterVacancyOption[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [isContinuing, setIsContinuing] = useState(false)

  useEffect(() => {
    setSelectedVacancyId(vacancyId ?? "")
  }, [vacancyId])

  useEffect(() => {
    if (vacancyId || draftId) return
    let cancelled = false
    setLoadError(false)
    fetchRecruiterVacancyOptions()
      .then((list) => {
        if (!cancelled) setVacancies(list)
      })
      .catch(() => {
        if (!cancelled) setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [vacancyId, draftId])

  if (vacancyId || draftId) {
    const activeVacancyId = vacancyId ?? ""
    return (
      <AssessmentWizardScreen
        vacancyId={activeVacancyId}
        draftId={draftId}
        testsHref={`${PRUEBAS_HOME_HREF}/evaluaciones`}
        assignHref={`${PRUEBAS_HOME_HREF}/asignaciones`}
        onDraftCreated={(createdDraftId) => {
          const query = new URLSearchParams()
          if (activeVacancyId) query.set("vacancyId", activeVacancyId)
          query.set("draft", createdDraftId)
          router.replace(`${PRUEBAS_HOME_HREF}/evaluaciones/nueva-ia?${query.toString()}`)
        }}
      />
    )
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8 md:px-8">
      <div className="rounded-xl border border-border bg-white p-6">
        <h1 className="font-display text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 font-sans text-sm text-muted-foreground">{t("description")}</p>

        {loadError ? (
          <div className="mt-5">
            <ErrorState
              title={t("loadError")}
              action={
                <Link href={`${PRUEBAS_HOME_HREF}/evaluaciones`} className="font-sans text-sm font-medium text-vo-purple underline">
                  {t("backToEvaluations")}
                </Link>
              }
            />
          </div>
        ) : vacancies === null ? (
          <div className="mt-5">
            <VacancyPickerField
              id="portal-pruebas-ai-vacancy"
              vacancies={[]}
              value=""
              onChange={() => {}}
              isLoading
            />
          </div>
        ) : vacancies.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              title={t("emptyTitle")}
              description={t("emptyDescription")}
              action={
                <Link href="/portal-rrhh/vacantes" className="font-sans text-sm font-medium text-vo-purple underline">
                  {t("goToVacancies")}
                </Link>
              }
            />
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-4">
            <VacancyPickerField
              id="portal-pruebas-ai-vacancy"
              vacancies={vacancies}
              value={selectedVacancyId}
              onChange={setSelectedVacancyId}
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Link
                href={`${PRUEBAS_HOME_HREF}/evaluaciones`}
                className="rounded-md border border-border px-4 py-2 font-sans text-sm font-medium text-foreground hover:bg-muted"
              >
                {t("cancel")}
              </Link>
              <Button
                disabled={!selectedVacancyId || isContinuing}
                loading={isContinuing}
                onClick={() => {
                  setIsContinuing(true)
                  router.push(`${PRUEBAS_HOME_HREF}/evaluaciones/nueva-ia?vacancyId=${encodeURIComponent(selectedVacancyId)}`)
                }}
              >
                {t("continue")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
