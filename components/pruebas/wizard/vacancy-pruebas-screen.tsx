"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useRecruiterStages } from "@/hooks/use-recruiter-stages"
import { useCallback, useEffect, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Plus } from "lucide-react"

import { PruebasEvaluationEditor } from "@/components/pruebas/evaluations/pruebas-evaluation-editor"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { SelectionMark } from "@/components/pruebas/shared/selection-mark"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import { VacancyPsychometricProfileSection } from "@/components/rrhh/psychometric-profile/vacancy-psychometric-profile-section"
import Snackbar from "@/components/ui/Snackbar"
import { listAssessmentTemplates } from "@/lib/api/recruiter-assessments-templates"
import {
  discardWizardDraft,
  getVacancyAssessmentTab,
  getWizardErrorCode,
  linkIpipAssessment,
  type VacancyAssessmentTab,
  type VacancyAssessmentTabDraft,
} from "@/lib/api/recruiter-assessment-wizard"
import {
  AutoAssignToggle,
  SendToStageButton,
} from "@/components/rrhh/assessment-stage/vacancy-assessment-stage-actions"
import { WIZARD_STEPS, uiStepNumberForDraft } from "@/lib/pruebas/assessment-wizard"
import { currentRelativeUrl, withReturnTo } from "@/lib/navigation/return-to"
import { buildEvaluationOverviewPath } from "@/lib/rrhh/evaluation-overview"
import { isIpipCatalogTemplate } from "@/lib/pruebas/ipip"

export interface VacancyPruebasScreenProps {
  vacancyId: string
  /** `SHOW_VACANCY_ASSESSMENT_WIZARD`: muestra "Nueva evaluación con IA" (R-3). */
  aiEnabled: boolean
  /** Vacante cerrada: solo lectura, sin acciones de crear. */
  readOnly?: boolean
}

interface IpipChoice {
  templateId: string
  title: string
  description: string
}

/** The 8 official forms fit in one page; the cap only guards growth. */
const IPIP_TEMPLATES_PAGE_SIZE = 50

export function VacancyPruebasScreen({ vacancyId, aiEnabled, readOnly = false }: VacancyPruebasScreenProps) {
  const t = useTranslations("PruebasPortal.vacancyTab")
  const locale = useLocale()
  const canAddIpip = locale === "es"
  const [tab, setTab] = useState<VacancyAssessmentTab | null>(null)
  const { stages } = useRecruiterStages(!readOnly)
  const [loadError, setLoadError] = useState(false)
  const [toDiscard, setToDiscard] = useState<VacancyAssessmentTabDraft | null>(null)
  const [discarding, setDiscarding] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const [ipipOpen, setIpipOpen] = useState(false)
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string }>({ open: false, message: "" })

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      setTab(await getVacancyAssessmentTab(vacancyId))
    } catch {
      setLoadError(true)
    }
  }, [vacancyId])

  useEffect(() => {
    void load()
  }, [load])

  const newAiHref = `/portal-rrhh/vacantes/${vacancyId}/pruebas/nueva`
  const pathname = usePathname()
  const searchParams = useSearchParams()
  // Pestaña Pruebas de esta vacante: a donde vuelven el dashboard y el detalle de una prueba.
  const returnTo = currentRelativeUrl(pathname ?? "", searchParams)
  const evaluationDashboardHref = buildEvaluationOverviewPath({ vacancyId, returnTo })

  const confirmDiscard = async () => {
    if (!toDiscard) return
    setDiscarding(true)
    try {
      await discardWizardDraft(toDiscard.draftId)
      setToDiscard(null)
      await load()
    } finally {
      setDiscarding(false)
    }
  }

  const actions = readOnly ? null : (
    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap xl:shrink-0">
      {aiEnabled ? (
        <Link
          href={newAiHref}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
        >
          <Plus className="size-4 shrink-0" aria-hidden />
          {t("newAi")}
        </Link>
      ) : null}
      <Button variant="outline" className="whitespace-nowrap px-4 py-2.5" onClick={() => setManualOpen(true)}>
        {t("createManual")}
      </Button>
      {canAddIpip ? (
        <Button variant="outline" className="whitespace-nowrap px-4 py-2.5" onClick={() => setIpipOpen(true)}>
          {t("addIpip")}
        </Button>
      ) : null}
    </div>
  )

  // Las copias nacen con el título de la plantilla: sirve para marcar las ya vinculadas.
  const linkedPsychometricTitles = new Set(
    (tab?.tests ?? [])
      .filter((test) => test.type === "Psychometric" && test.linkActive)
      .map((test) => test.title.trim().toLowerCase()),
  )

  const visibleDrafts = tab?.drafts.filter(
    (draft) => draft.status === "InProgress" || draft.status === "Confirmed",
  ) ?? []

  return (
    <div className="flex w-full min-w-0 flex-col gap-6 px-4 py-6 md:px-8">
      <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground">{t("title")}</h1>
          <p className="mt-1 font-sans text-sm text-muted-foreground">{t("lead")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
          <Link
            href={evaluationDashboardHref}
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
          >
            {t("candidateEvaluation")}
          </Link>
          {actions}
        </div>
      </header>

      {readOnly ? (
        <p className="rounded-lg border border-border bg-muted px-4 py-3 font-sans text-sm text-foreground">{t("readOnly")}</p>
      ) : null}

      <VacancyPsychometricProfileSection vacancyId={vacancyId} readOnly={readOnly} onTestsChanged={() => void load()} />

      {loadError ? (
        <ErrorState title={t("loadError")} action={<Button variant="outline" onClick={() => void load()}>{t("retry")}</Button>} />
      ) : !tab ? (
        <LoadingSkeleton variant="list" rows={4} />
      ) : tab.tests.length === 0 && visibleDrafts.length === 0 ? (
        <EmptyState
          title={t("emptyTitle")}
          description={t("emptyDescription")}
          action={
            !readOnly && aiEnabled ? (
              <Link href={newAiHref} className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white">
                <Plus className="size-4" aria-hidden />
                {t("newAi")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          {visibleDrafts.length > 0 ? (
            <section aria-labelledby="tab-drafts">
              <h2 id="tab-drafts" className="mb-3 font-sans text-sm font-semibold text-foreground">{t("draftsHeading")}</h2>
              <ul className="divide-y divide-border rounded-xl border border-border bg-white">
                {visibleDrafts.map((draft) => {
                    const step = uiStepNumberForDraft(draft)
                    return (
                      <li key={draft.draftId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                        <div className="min-w-0 max-w-full">
                          <p className="break-words font-sans text-sm font-medium text-foreground">{draft.name}</p>
                          <p className="font-sans text-xs text-muted-foreground">
                            {t("draftStep", { step, total: WIZARD_STEPS.length })}
                          </p>
                        </div>
                        {readOnly ? null : (
                          <div className="flex items-center gap-2">
                            {draft.status === "InProgress" ? (
                              <Button variant="ghost" className="px-3 py-2" onClick={() => setToDiscard(draft)}>
                                {t("discard")}
                              </Button>
                            ) : null}
                            <Link
                              href={`${newAiHref}?draft=${encodeURIComponent(draft.draftId)}`}
                              className="rounded-md border border-border px-4 py-2 font-sans text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                            >
                              {t("continue")}
                            </Link>
                          </div>
                        )}
                      </li>
                    )
                  })}
              </ul>
            </section>
          ) : null}

          {tab.tests.length > 0 ? (
            <section aria-labelledby="tab-tests">
              <h2 id="tab-tests" className="mb-3 font-sans text-sm font-semibold text-foreground">{t("testsHeading")}</h2>
              <ul className="divide-y divide-border rounded-xl border border-border bg-white">
                {tab.tests.map((test) => (
                  <li key={test.testId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0 max-w-full">
                      <p className="break-words font-sans text-sm font-medium text-foreground">{test.title}</p>
                      <p className="font-sans text-xs text-muted-foreground">
                        {t(`type.${test.type}`)} · {t(`origin.${test.origin}`)} · {t(`status.${test.status}`)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {test.linkId && test.linkActive && !readOnly ? (
                        <>
                          <AutoAssignToggle
                            vacancyId={vacancyId}
                            linkId={test.linkId}
                            initial={{
                              autoAssign: test.autoAssign,
                              autoAssignStageId: test.autoAssignStageId,
                              effectiveAutoAssignStage: test.effectiveAutoAssignStage,
                            }}
                            stages={stages}
                          />
                          <SendToStageButton
                            vacancyId={vacancyId}
                            linkId={test.linkId}
                            testTitle={test.title}
                          />
                        </>
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-sans text-xs font-medium ${
                          test.linkActive ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {test.linkActive ? t("linked") : t("notLinked")}
                      </span>
                      <Link
                        href={withReturnTo(`/portal-pruebas/evaluaciones/${encodeURIComponent(test.testId)}`, returnTo)}
                        aria-label={`${t("view")}: ${test.title}`}
                        className="font-sans text-sm font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                      >
                        {t("view")}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <ConfirmDialog
        isOpen={toDiscard !== null}
        title={t("discardTitle")}
        description={t("discardDescription")}
        confirmLabel={t("discardConfirm")}
        cancelLabel={t("cancel")}
        isConfirmLoading={discarding}
        onConfirm={() => void confirmDiscard()}
        onClose={() => setToDiscard(null)}
      />

      {manualOpen ? (
        <PruebasEvaluationEditor
          mode="create"
          presentation="modal"
          vacancyId={vacancyId}
          onRequestClose={() => setManualOpen(false)}
          onPersisted={(notice) => {
            setManualOpen(false)
            setSnackbar({ open: true, message: notice.linkId ? t("manualCreated") : t("manualDraft") })
            void load()
          }}
        />
      ) : null}

      {canAddIpip ? (
        <IpipLinkModal
          isOpen={ipipOpen}
          vacancyId={vacancyId}
          linkedTitles={linkedPsychometricTitles}
          onClose={() => setIpipOpen(false)}
          onLinked={() => {
            setIpipOpen(false)
            setSnackbar({ open: true, message: t("ipip.linked") })
            void load()
          }}
        />
      ) : null}

      <Snackbar
        open={snackbar.open}
        message={snackbar.message}
        variant="success"
        onClose={() => setSnackbar({ open: false, message: "" })}
      />
    </div>
  )
}

function IpipLinkModal({
  isOpen,
  vacancyId,
  linkedTitles,
  onClose,
  onLinked,
}: {
  isOpen: boolean
  vacancyId: string
  linkedTitles: ReadonlySet<string>
  onClose: () => void
  onLinked: () => void
}) {
  const t = useTranslations("PruebasPortal.vacancyTab.ipip")
  const [choices, setChoices] = useState<IpipChoice[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || choices) return
    let cancelled = false
    void (async () => {
      try {
        const result = await listAssessmentTemplates({
          ownerScope: "catalog",
          type: "psychometric",
          pageSize: IPIP_TEMPLATES_PAGE_SIZE,
        })
        const forms = result.items
          .filter((template) => isIpipCatalogTemplate(template))
          .map((template) => ({
            templateId: template.id,
            title: template.title,
            description: template.description,
          }))
        if (!cancelled) setChoices(forms)
      } catch {
        if (!cancelled) {
          setChoices([])
          setMessage(t("error"))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [choices, isOpen, t])

  const handleClose = () => {
    setSelected(null)
    setMessage(null)
    onClose()
  }

  const link = async () => {
    if (!selected) return
    setLinking(true)
    setMessage(null)
    try {
      await linkIpipAssessment(vacancyId, selected)
      setSelected(null)
      onLinked()
    } catch (error) {
      const code = getWizardErrorCode(error)
      if (code === "ipip_unavailable") {
        setUnavailable(true)
        setMessage(t("unavailable"))
      } else if (code === "ipip_already_linked") {
        setMessage(t("alreadyLinked"))
      } else {
        setMessage(t("error"))
      }
    } finally {
      setLinking(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("title")}
      description={t("description")}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={handleClose}>
            {t("cancel")}
          </Button>
          <Button onClick={() => void link()} loading={linking} disabled={!selected || linking || unavailable}>
            {t("link")}
          </Button>
        </div>
      }
    >
      {message ? (
        <p role="alert" className="mb-4 rounded-lg border border-border bg-muted px-4 py-3 font-sans text-sm text-foreground">
          {message}
        </p>
      ) : null}
      {choices === null ? (
        <LoadingSkeleton variant="list" rows={3} />
      ) : choices.length === 0 ? (
        <p className="font-sans text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <fieldset>
          <legend className="sr-only">{t("title")}</legend>
          <div className="flex flex-col gap-2">
            {choices.map((choice) => {
              const isLinked = linkedTitles.has(choice.title.trim().toLowerCase())
              const isSelected = selected === choice.templateId
              return (
                <label
                  key={choice.templateId}
                  className={`flex items-start gap-3 rounded-lg border px-4 py-3 font-sans text-sm ${
                    isLinked
                      ? "cursor-not-allowed border-border bg-muted/40"
                      : isSelected
                        ? "cursor-pointer border-vo-purple bg-muted"
                        : "cursor-pointer border-border hover:bg-muted/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="ipip-template"
                    value={choice.templateId}
                    checked={isSelected}
                    disabled={isLinked}
                    onChange={() => {
                      setSelected(choice.templateId)
                      setMessage(null)
                    }}
                    // Un radio no se desmarca solo: volver a pulsarlo quita la selección.
                    onClick={() => {
                      if (isSelected) setSelected(null)
                    }}
                    className="peer sr-only"
                  />
                  <SelectionMark checked={isSelected || isLinked} shape="radio" disabled={isLinked} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{choice.title}</span>
                      {isLinked ? (
                        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                          {t("linkedBadge")}
                        </span>
                      ) : null}
                    </span>
                    {choice.description ? (
                      <span className="line-clamp-2 text-xs text-muted-foreground">{choice.description}</span>
                    ) : null}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      )}
    </Modal>
  )
}
