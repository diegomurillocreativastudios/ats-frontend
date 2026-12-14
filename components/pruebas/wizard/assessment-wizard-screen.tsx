"use client"

import Link from "next/link"
import { AutoAssignStageControl } from "@/components/rrhh/assessment-stage/auto-assign-stage-control"
import { useRecruiterStages } from "@/hooks/use-recruiter-stages"
import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { Check, ChevronDown, Info, Loader2, Plus, X } from "lucide-react"

import { PruebasEvaluationEditor } from "@/components/pruebas/evaluations/pruebas-evaluation-editor"
import { DurationEstimateBanner } from "@/components/pruebas/shared/duration-estimate-banner"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { StepIndicator } from "@/components/pruebas/shared/step-indicator"
import { Button } from "@/components/ui/Button"
import {
  completeWizardStep,
  confirmWizardDraft,
  createWizardDraft,
  getWizardDraft,
  getWizardErrorCode,
  getWizardFieldErrors,
  getWizardGenerationRun,
  getWizardPrefill,
  getWizardSummary,
  publishWizardDraft,
  regenerateWizardQuestion,
  saveWizardDraft,
  type WizardConfig,
  type WizardDraft,
  type WizardQuestionType,
  type WizardSummary,
} from "@/lib/api/recruiter-assessment-wizard"
import {
  getAssessmentTestDetail,
  type AssessmentTestDetailView,
} from "@/lib/api/recruiter-assessments-tests"
import type { AssessmentDurationEstimate } from "@/lib/pruebas/duration-estimate"
import {
  AUTOSAVE_DELAY_MS,
  fieldErrorsForStep,
  findInvalidDifficultyMixFields,
  GENERATION_NOTES_MAX_LENGTH,
  isBelowMinimumQuestions,
  minimumQuestionCount,
  partialGeneration,
  initialStepForDraft,
  localizeFieldErrors,
  isWeightTotalValid,
  suggestCompetencies,
  weightTotal,
  WIZARD_STEPS,
  type WizardStepId,
} from "@/lib/pruebas/assessment-wizard"
import { buildAssignTestHref } from "@/lib/pruebas/reports"
import { CompetencyDifficultyMixControl } from "./competency-difficulty-mix-control"
import { NumberField, SelectField, TextAreaField, TextField } from "./wizard-fields"
import { WizardSummaryStep } from "./wizard-summary-step"

const QUESTION_TYPES: WizardQuestionType[] = ["SingleChoice", "MultipleChoice", "TrueFalse", "ShortText", "OpenText"]
const QUESTION_KIND_TO_TYPE: Record<string, WizardQuestionType> = {
  single_choice: "SingleChoice",
  multiple_choice: "MultipleChoice",
  true_false: "TrueFalse",
  short_text: "ShortText",
  open: "OpenText",
  open_text: "OpenText",
}
const OFFLINE_RETRY_MS = 4000
const GENERATION_POLL_MS = 2500
const GENERATION_MAX_POLL_ERRORS = 5

type SaveState = "idle" | "saving" | "saved" | "offline"
type GenerationUiStatus = "idle" | "running" | "failed"

export interface AssessmentWizardScreenProps {
  vacancyId: string
  /** Borrador a retomar. Sin él se crea uno nuevo en servidor. */
  draftId?: string
  /** Avisa del id del borrador recién creado para fijarlo en la URL (CA-F6). */
  onDraftCreated?: (draftId: string) => void
  /** Destino de retorno tras publicar (por defecto la pestaña Pruebas de la vacante). */
  testsHref?: string
  /** Destino para "Enviar ahora" tras publicar. */
  assignHref?: string
}

export function AssessmentWizardScreen({
  vacancyId,
  draftId,
  onDraftCreated,
  testsHref: customTestsHref,
  assignHref: customAssignHref,
}: AssessmentWizardScreenProps) {
  const t = useTranslations("PruebasPortal.wizard")

  const [source, setSource] = useState<WizardConfig | null>(null)
  const [draft, setDraft] = useState<WizardDraft | null>(null)
  const [config, setConfig] = useState<WizardConfig | null>(null)
  const [step, setStep] = useState<WizardStepId>("context")
  const [bootError, setBootError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const { stages } = useRecruiterStages()
  const [alert, setAlert] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>("idle")
  const [suggestedKeys, setSuggestedKeys] = useState<Set<string>>(new Set())
  const [editorOpen, setEditorOpen] = useState(false)
  const [saveAsTemplate, setSaveAsTemplate] = useState(false)
  const [templateTitle, setTemplateTitle] = useState("")
  const [reviewDetail, setReviewDetail] = useState<AssessmentTestDetailView | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState(false)
  const [regeneratingQuestionId, setRegeneratingQuestionId] = useState<string | null>(null)
  const [summary, setSummary] = useState<WizardSummary | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState(false)

  const [generationRunId, setGenerationRunId] = useState<string | null>(null)
  const [generationStatus, setGenerationStatus] = useState<GenerationUiStatus>("idle")
  const [generationError, setGenerationError] = useState<string | null>(null)

  const publishing = useRef(false)
  const dirty = useRef(false)
  const configRef = useRef<WizardConfig | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const booted = useRef(false)
  configRef.current = config

  // ---------------------------------------------------------------- boot

  const boot = useCallback(async () => {
    setBootError(null)
    try {
      const [prefill, loaded] = await Promise.all([
        getWizardPrefill(vacancyId),
        draftId ? getWizardDraft(draftId) : createWizardDraft(vacancyId),
      ])
      if (!draftId) onDraftCreated?.(loaded.id)

      let initialConfig = loaded.config
      if (initialConfig.configuration.competencies.length === 0) {
        const suggested = suggestCompetencies(prefill.context.requirements ?? loaded.config.context.requirements)
        if (suggested.length > 0) {
          initialConfig = {
            ...initialConfig,
            configuration: {
              ...initialConfig.configuration,
              competencies: suggested.map(({ key, name, weight }) => ({ key, name, weight })),
            },
          }
          setSuggestedKeys(new Set(suggested.map((item) => item.key)))
          dirty.current = true
        }
      }

      setSource(prefill)
      setDraft(loaded)
      setConfig(initialConfig)
      const generationPending =
        loaded.generationRunId !== null &&
        loaded.assessmentTestId === null &&
        (loaded.status === "InProgress" || loaded.status === "Confirmed")
      if (generationPending) {
        // Retomar la espera de una generación que quedó en curso al salir del asistente.
        setGenerationRunId(loaded.generationRunId)
        setGenerationStatus("running")
        setStep("review")
      } else {
        setStep(initialStepForDraft(loaded))
      }
      setTemplateTitle(initialConfig.context.name ?? "")
    } catch (error) {
      setBootError(getWizardErrorCode(error) === "not_found" ? t("errors.not_found") : t("errors.load"))
    }
  }, [draftId, onDraftCreated, t, vacancyId])

  useEffect(() => {
    if (booted.current) return
    booted.current = true
    void boot()
  }, [boot])

  // ---------------------------------------------------------------- autosave (CA-F6)

  const flushSave = useCallback(async (): Promise<boolean> => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
      saveTimer.current = null
    }
    const current = configRef.current
    if (!draft || !current || !dirty.current) return true
    dirty.current = false
    setSaveState("saving")
    try {
      const saved = await saveWizardDraft(draft.id, current)
      setDraft((previous) => (previous ? { ...previous, ...saved, config: previous.config } : saved))
      setSaveState("saved")
      return true
    } catch {
      dirty.current = true
      setSaveState("offline")
      saveTimer.current = setTimeout(() => void flushSave(), OFFLINE_RETRY_MS)
      return false
    }
  }, [draft])

  const updateConfig = useCallback(
    (update: (previous: WizardConfig) => WizardConfig) => {
      setConfig((previous) => (previous ? update(previous) : previous))
      dirty.current = true
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => void flushSave(), AUTOSAVE_DELAY_MS)
    },
    [flushSave],
  )

  useEffect(() => {
    if (draft && dirty.current && !saveTimer.current) {
      saveTimer.current = setTimeout(() => void flushSave(), AUTOSAVE_DELAY_MS)
    }
  }, [draft, flushSave])

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
  }, [])

  const setContext = (field: keyof WizardConfig["context"], value: WizardConfig["context"][typeof field]) => {
    setFieldErrors((errors) => ({ ...errors, [field]: "" }))
    updateConfig((previous) => ({ ...previous, context: { ...previous.context, [field]: value } }))
  }

  const setConfiguration = <K extends keyof WizardConfig["configuration"]>(field: K, value: WizardConfig["configuration"][K]) => {
    setFieldErrors((errors) => ({ ...errors, [field]: "" }))
    updateConfig((previous) => ({ ...previous, configuration: { ...previous.configuration, [field]: value } }))
  }

  // ---------------------------------------------------------------- navigation

  const stepIndex = WIZARD_STEPS.indexOf(step)

  const [focusField, setFocusField] = useState<string | null>(null)

  // El foco va al primer campo inválido una vez pintado el error (CA-F5).
  useEffect(() => {
    if (!focusField) return
    document.getElementById(`wizard-${focusField}`)?.focus()
    setFocusField(null)
  }, [focusField])

  const focusFirstInvalid = (errors: Record<string, string>) => {
    const first = Object.keys(errors)[0]
    if (first) setFocusField(first)
  }

  const goNext = async () => {
    if (!draft || (step !== "context" && step !== "configuration")) return
    setAlert(null)
    const competencies = config?.configuration.competencies ?? []
    if (step === "configuration") {
      const clientErrors: Record<string, string> = {}
      if (isBelowMinimumQuestions(config?.configuration.questionCount, competencies)) {
        clientErrors.questionCount = t("configuration.minimumQuestions", { count: minimumQuestionCount(competencies) })
      }
      for (const field of findInvalidDifficultyMixFields(competencies)) {
        clientErrors[field] = t("fieldErrors.competencyDifficultyMix")
      }
      if (Object.keys(clientErrors).length > 0) {
        setFieldErrors(clientErrors)
        focusFirstInvalid(clientErrors)
        return
      }
    }
    setBusy(true)
    try {
      await flushSave()
      const advanced = await completeWizardStep(draft.id, step === "context" ? 1 : 2)
      setDraft((previous) => (previous ? { ...previous, currentStep: advanced.currentStep } : advanced))
      setFieldErrors({})
      setStep(WIZARD_STEPS[stepIndex + 1])
    } catch (error) {
      const rawErrors = fieldErrorsForStep(getWizardFieldErrors(error), step)
      const errors = localizeFieldErrors(rawErrors, (field) => t(`fieldErrors.${field}`))
      setFieldErrors(errors)
      if (Object.keys(errors).length > 0) focusFirstInvalid(errors)
      else setAlert(t("errors.load"))
    } finally {
      setBusy(false)
    }
  }

  const goBack = async () => {
    if (stepIndex === 0 || step === "review" || step === "application") return
    await flushSave()
    setFieldErrors({})
    setAlert(null)
    setStep(WIZARD_STEPS[stepIndex - 1])
  }

  const loadSummary = useCallback(async (id: string) => {
    setSummaryLoading(true)
    setSummaryError(false)
    try {
      setSummary(await getWizardSummary(id))
    } catch {
      setSummaryError(true)
    } finally {
      setSummaryLoading(false)
    }
  }, [])

  useEffect(() => {
    if (step === "summary" && draft?.id) {
      void loadSummary(draft.id)
    }
  }, [step, draft?.id, loadSummary])

  const currentDraftId = draft?.id ?? null

  // La generación con IA es asíncrona: hasta que el run termine en Succeeded no se puede publicar.
  useEffect(() => {
    if (!currentDraftId || !generationRunId || generationStatus !== "running") return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let consecutiveErrors = 0

    const fail = (message: string) => {
      setGenerationError(message)
      setGenerationStatus("failed")
    }

    const poll = async () => {
      try {
        const run = await getWizardGenerationRun(generationRunId)
        if (cancelled) return
        consecutiveErrors = 0
        if (run.status === "Succeeded") {
          const testId = run.assessmentTestId ?? (await getWizardDraft(currentDraftId)).assessmentTestId
          if (cancelled) return
          setDraft((previous) =>
            previous ? { ...previous, status: "Confirmed", assessmentTestId: testId ?? previous.assessmentTestId } : previous,
          )
          setGenerationRunId(null)
          setGenerationStatus("idle")
          return
        }
        if (run.status === "Failed") {
          fail(run.error?.message || t("errors.generation_failed"))
          return
        }
      } catch {
        if (cancelled) return
        consecutiveErrors += 1
        if (consecutiveErrors >= GENERATION_MAX_POLL_ERRORS) {
          fail(t("errors.generation_failed"))
          return
        }
      }
      timer = setTimeout(() => void poll(), GENERATION_POLL_MS)
    }

    void poll()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [currentDraftId, generationRunId, generationStatus, t])

  const startGeneration = async (configHash?: string | null) => {
    if (!draft) return
    setAlert(null)
    setBusy(true)
    try {
      await flushSave()
      const result = await confirmWizardDraft(draft.id, configHash)
      setDraft(result.draft)
      setStep("review")
      setGenerationError(null)
      if (result.draft.assessmentTestId || !result.generationRunId) {
        setGenerationRunId(null)
        setGenerationStatus("idle")
      } else {
        setGenerationRunId(result.generationRunId)
        setGenerationStatus("running")
      }
    } catch (error) {
      const code = getWizardErrorCode(error)
      if (code === "wizard_summary_stale") {
        setAlert(t("errors.wizard_summary_stale"))
        await loadSummary(draft.id)
      } else if (code === "generation_unavailable") {
        setAlert(t("errors.generation_unavailable"))
      } else if (code === "generation_daily_limit_reached") {
        setAlert(t("errors.generation_daily_limit_reached"))
      } else {
        setAlert(t("errors.generation_failed"))
      }
    } finally {
      setBusy(false)
    }
  }

  const generate = () => startGeneration(summary?.configHash)
  const retryGeneration = () => startGeneration()

  const loadReviewDetail = useCallback(async (testId: string) => {
    setReviewLoading(true)
    setReviewError(false)
    try {
      setReviewDetail(await getAssessmentTestDetail(testId))
    } catch {
      setReviewError(true)
    } finally {
      setReviewLoading(false)
    }
  }, [])

  useEffect(() => {
    if (step === "review" && draft?.assessmentTestId) {
      void loadReviewDetail(draft.assessmentTestId)
    }
  }, [step, draft?.assessmentTestId, loadReviewDetail])

  const regenerateQuestion = async (questionId: string) => {
    if (!draft) return
    setAlert(null)
    setRegeneratingQuestionId(questionId)
    try {
      const updated = await regenerateWizardQuestion(draft.id, questionId)
      setReviewDetail(updated)
    } catch (error) {
      const code = getWizardErrorCode(error)
      setAlert(code === "generation_unavailable" ? t("errors.generation_unavailable") : t("errors.generation_failed"))
    } finally {
      setRegeneratingQuestionId(null)
    }
  }

  const publish = async () => {
    if (!draft || publishing.current || generationStatus !== "idle" || !draft.assessmentTestId) return
    publishing.current = true
    setAlert(null)
    setBusy(true)
    try {
      const result = await publishWizardDraft(draft.id, {
        saveAsTemplate,
        templateTitle: saveAsTemplate ? templateTitle.trim() || undefined : undefined,
      })
      setDraft(result.draft)
      setStep("application")
    } catch (error) {
      const allErrors = getWizardFieldErrors(error)
      const applicationErrors = localizeFieldErrors(
        fieldErrorsForStep(allErrors, "application"),
        (field) => t(`fieldErrors.${field}`),
      )
      if (Object.keys(applicationErrors).length > 0) {
        // La etapa elegida es inválida: se corrige en el paso de aplicación, junto al selector.
        setFieldErrors(applicationErrors)
        setStep("application")
        return
      }
      const messages = allErrors.map((item) => item.message)
      setAlert(messages.length > 0 ? `${t("errors.publish")} ${messages.join(" ")}` : t("errors.publish"))
    } finally {
      publishing.current = false
      setBusy(false)
    }
  }

  // ---------------------------------------------------------------- render

  const stepLabels = useMemo(() => WIZARD_STEPS.map((id) => ({ id, label: t(`steps.${id}`) })), [t])

  if (bootError) {
    return (
      <ErrorState
        title={bootError}
        action={
          <Link href={`/portal-rrhh/vacantes/${vacancyId}/pruebas`} className="font-sans text-sm font-medium text-vo-purple underline underline-offset-4">
            {t("application.backToTests")}
          </Link>
        }
      />
    )
  }

  if (!config || !draft || !source) return <LoadingSkeleton variant="card" rows={6} />

  const vacancyTitle = source.context.roleTitle ?? ""
  const testsHref = customTestsHref ?? `/portal-rrhh/vacantes/${vacancyId}/pruebas`
  const assignHref = customAssignHref ?? buildAssignTestHref(testsHref)
  const nextLabel = stepIndex < WIZARD_STEPS.length - 1 ? stepLabels[stepIndex + 1].label : ""

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex flex-col gap-4 border-b border-border px-4 pb-4 pt-2 md:px-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-foreground">{t("title")}</h1>
          {vacancyTitle ? <p className="mt-0.5 font-sans text-sm text-muted-foreground">{vacancyTitle}</p> : null}
        </div>
        <p className="font-sans text-sm font-medium text-foreground md:sr-only" aria-live="polite">
          {t("steps.progress", { step: stepIndex + 1, total: WIZARD_STEPS.length, label: stepLabels[stepIndex].label })}
        </p>
        <StepIndicator navLabel={t("steps.navLabel")} steps={stepLabels} currentIndex={stepIndex} />
      </header>

      <div className="flex flex-1 flex-col gap-6 px-4 py-6 md:px-8 xl:flex-row">
        <VacancySourceCard source={source} />

        <section className="min-w-0 flex-1 rounded-xl border border-border bg-white p-5 md:p-7" aria-labelledby="wizard-step-heading">
          {alert ? (
            <div role="alert" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 font-sans text-sm text-destructive">
              {alert}
            </div>
          ) : null}

          {step === "context" ? (
            <ContextStep config={config} errors={fieldErrors} onChange={setContext} />
          ) : step === "configuration" ? (
            <ConfigurationStep
              config={config}
              durationEstimate={draft.durationEstimate}
              errors={fieldErrors}
              suggestedKeys={suggestedKeys}
              onChange={setConfiguration}
            />
          ) : step === "summary" ? (
            <WizardSummaryStep
              config={config}
              summary={summary}
              summaryLoading={summaryLoading}
              summaryError={summaryError}
              durationEstimate={draft.durationEstimate}
              busy={busy}
              onEdit={(target) => setStep(target)}
              onRetrySummary={() => {
                if (draft?.id) void loadSummary(draft.id)
              }}
              onGenerate={generate}
            />
          ) : step === "review" ? (
            <ReviewStep
              busy={busy}
              generationStatus={generationStatus}
              generationError={generationError}
              hasTest={Boolean(draft.assessmentTestId)}
              onRetryGeneration={retryGeneration}
              requestedCount={config?.configuration.questionCount ?? null}
              detail={reviewDetail}
              loadingPreview={reviewLoading}
              previewError={reviewError}
              regeneratingQuestionId={regeneratingQuestionId}
              saveAsTemplate={saveAsTemplate}
              templateTitle={templateTitle}
              onToggleTemplate={setSaveAsTemplate}
              onTemplateTitle={setTemplateTitle}
              onEditQuestions={() => setEditorOpen(true)}
              onRegenerateQuestion={regenerateQuestion}
              onRetryPreview={() => {
                if (draft.assessmentTestId) void loadReviewDetail(draft.assessmentTestId)
              }}
              onPublish={publish}
            />
          ) : (
            <ApplicationStep
              autoAssign={config.application.autoAssign}
              autoAssignStageId={config.application.autoAssignStageId}
              stages={stages}
              stageError={fieldErrors.autoAssignStageId ?? null}
              needsPublish={draft.status !== "Published"}
              busy={busy}
              onPublish={publish}
              onAutoAssign={(value) =>
                updateConfig((previous) => ({ ...previous, application: { ...previous.application, autoAssign: value } }))
              }
              onAutoAssignStage={(value) => {
                setFieldErrors((previous) => {
                  const { autoAssignStageId: _removed, ...rest } = previous
                  return rest
                })
                updateConfig((previous) => ({
                  ...previous,
                  application: { ...previous.application, autoAssign: true, autoAssignStageId: value },
                }))
              }}
              sendNowHref={assignHref}
              testsHref={testsHref}
            />
          )}
        </section>
      </div>

      {step === "context" || step === "configuration" ? (
        <footer className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-border bg-white px-4 py-3 md:px-8">
          <SaveStatus state={saveState} />
          <div className="flex gap-2">
            {stepIndex > 0 ? (
              <Button variant="outline" onClick={goBack} disabled={busy}>
                {t("actions.back")}
              </Button>
            ) : null}
            <Button onClick={goNext} loading={busy} disabled={busy}>
              {t("actions.nextTo", { label: nextLabel })}
            </Button>
          </div>
        </footer>
      ) : step === "summary" ? (
        <footer className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-border bg-white px-4 py-3 md:px-8">
          <SaveStatus state={saveState} />
          <Button variant="outline" onClick={goBack} disabled={busy}>
            {t("actions.back")}
          </Button>
        </footer>
      ) : null}

      {editorOpen && draft.assessmentTestId ? (
        <PruebasEvaluationEditor
          mode="edit"
          presentation="modal"
          testId={draft.assessmentTestId}
          onRequestClose={() => {
            setEditorOpen(false)
            if (draft.assessmentTestId) void loadReviewDetail(draft.assessmentTestId)
          }}
          onPersisted={() => {
            setEditorOpen(false)
            if (draft.assessmentTestId) void loadReviewDetail(draft.assessmentTestId)
          }}
        />
      ) : null}
    </div>
  )
}

// ------------------------------------------------------------------ pieces

function SaveStatus({ state }: { state: SaveState }) {
  const t = useTranslations("PruebasPortal.wizard.save")
  if (state === "idle") return <span />
  return (
    <span
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 font-sans text-xs ${state === "offline" ? "text-destructive" : "text-emerald-800"}`}
    >
      {state === "saved" ? <Check className="size-3.5" aria-hidden /> : null}
      {t(state)}
    </span>
  )
}

function VacancySourceCard({ source }: { source: WizardConfig }) {
  const t = useTranslations("PruebasPortal.wizard")
  const requirements = (source.context.requirements ?? "")
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
  const language = source.context.language ?? ""
  const languageLabel = language === "es" || language === "en" ? t(`languages.${language}`) : language

  const body = (
    <dl className="flex flex-col gap-3 font-sans text-sm">
      <SourceRow label={t("source.role")} value={source.context.roleTitle} empty={t("source.empty")} />
      <SourceRow label={t("source.area")} value={source.context.area} empty={t("source.empty")} />
      <div>
        <dt className="text-xs text-muted-foreground">{t("source.requirements")}</dt>
        <dd className="mt-1 flex flex-wrap gap-1.5">
          {requirements.length > 0
            ? requirements.map((item) => (
                <span key={item} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-emerald-900">
                  {item}
                </span>
              ))
            : <span className="text-muted-foreground">{t("source.empty")}</span>}
        </dd>
      </div>
      <SourceRow label={t("source.language")} value={languageLabel} empty={t("source.empty")} />
    </dl>
  )

  return (
    <aside className="xl:w-[300px] xl:shrink-0" aria-labelledby="wizard-source-heading">
      <div className="hidden rounded-xl border border-border bg-white p-5 xl:block">
        <h2 id="wizard-source-heading" className="mb-1 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("source.title")}
        </h2>
        <p className="mb-4 font-sans text-xs leading-5 text-muted-foreground">{t("source.hint")}</p>
        {body}
      </div>
      <details className="rounded-xl border border-border bg-white px-4 py-3 xl:hidden">
        <summary className="flex cursor-pointer items-center justify-between font-sans text-sm font-medium text-foreground">
          {t("source.toggle")}
          <ChevronDown className="size-4" aria-hidden />
        </summary>
        <div className="mt-3">{body}</div>
      </details>
    </aside>
  )
}

function SourceRow({ label, value, empty }: { label: string; value: string | null; empty: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={value ? "text-foreground" : "text-muted-foreground"}>{value || empty}</dd>
    </div>
  )
}

function StepHeading({ title, lead }: { title: string; lead: string }) {
  return (
    <div className="mb-6">
      <h2 id="wizard-step-heading" className="font-display text-xl font-bold text-foreground">{title}</h2>
      <p className="mt-1 max-w-[65ch] font-sans text-sm leading-6 text-muted-foreground">{lead}</p>
    </div>
  )
}

function ContextStep({
  config,
  errors,
  onChange,
}: {
  config: WizardConfig
  errors: Record<string, string>
  onChange: (field: keyof WizardConfig["context"], value: string | null) => void
}) {
  const t = useTranslations("PruebasPortal.wizard")
  const c = config.context
  return (
    <>
      <StepHeading title={t("context.heading")} lead={t("context.lead")} />
      <div className="grid gap-5 md:grid-cols-2">
        <TextField id="wizard-name" label={t("context.name")} hint={t("context.nameHint")} value={c.name ?? ""} maxLength={120} error={errors.name} onChange={(v) => onChange("name", v)} className="md:col-span-2" />
        <TextField id="wizard-roleTitle" label={t("context.roleTitle")} value={c.roleTitle ?? ""} error={errors.roleTitle} onChange={(v) => onChange("roleTitle", v)} />
        <TextField id="wizard-area" label={t("context.area")} value={c.area ?? ""} error={errors.area} onChange={(v) => onChange("area", v)} />
        <SelectField
          id="wizard-seniority"
          label={t("context.seniority")}
          placeholder={t("context.seniorityPlaceholder")}
          value={c.seniority ?? ""}
          error={errors.seniority}
          options={(["Junior", "Mid", "Senior"] as const).map((value) => ({ value, label: t(`seniority.${value}`) }))}
          onChange={(v) => onChange("seniority", v || null)}
        />
        <SelectField
          id="wizard-language"
          label={t("context.language")}
          value={c.language ?? "es"}
          error={errors.language}
          options={(["es", "en"] as const).map((value) => ({ value, label: t(`languages.${value}`) }))}
          onChange={(v) => onChange("language", v)}
        />
        <TextAreaField id="wizard-requirements" label={t("context.requirements")} value={c.requirements ?? ""} rows={3} error={errors.requirements} onChange={(v) => onChange("requirements", v)} className="md:col-span-2" />
        <TextAreaField id="wizard-technicalSheet" label={t("context.technicalSheet")} value={c.technicalSheet ?? ""} rows={3} onChange={(v) => onChange("technicalSheet", v || null)} className="md:col-span-2" />
      </div>
    </>
  )
}

function ConfigurationStep({
  config,
  durationEstimate,
  errors,
  suggestedKeys,
  onChange,
}: {
  config: WizardConfig
  durationEstimate?: AssessmentDurationEstimate | null
  errors: Record<string, string>
  suggestedKeys: ReadonlySet<string>
  onChange: <K extends keyof WizardConfig["configuration"]>(field: K, value: WizardConfig["configuration"][K]) => void
}) {
  const t = useTranslations("PruebasPortal.wizard")
  const c = config.configuration
  const total = weightTotal(c.competencies)
  const totalOk = isWeightTotalValid(c.competencies)
  const theory = c.theoryPercent ?? 50
  const questionCountError = isBelowMinimumQuestions(c.questionCount, c.competencies)
    ? t("configuration.minimumQuestions", { count: minimumQuestionCount(c.competencies) })
    : errors.questionCount

  const updateCompetency = (index: number, patch: Partial<WizardConfig["configuration"]["competencies"][number]>) =>
    onChange("competencies", c.competencies.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  const toggleType = (type: WizardQuestionType) =>
    onChange(
      "allowedQuestionTypes",
      c.allowedQuestionTypes.includes(type) ? c.allowedQuestionTypes.filter((item) => item !== type) : [...c.allowedQuestionTypes, type],
    )

  return (
    <>
      <StepHeading title={t("configuration.heading")} lead={t("configuration.lead")} />

      <fieldset className="mb-7">
        <legend id="wizard-competencies-legend" className="mb-3 font-sans text-sm font-semibold text-foreground">
          {t("configuration.competencies")}
        </legend>
        <ul className="flex flex-col gap-2.5" id="wizard-competencies" tabIndex={-1}>
          {c.competencies.map((competency, index) => {
            const name = competency.name || t("configuration.competencyName", { index: index + 1 })
            const mixError = errors[`competencies[${index}].difficultyMix`]
            return (
              <li key={competency.key || index} className="flex flex-col gap-2">
                <div className="grid grid-cols-[1fr_7rem_2.5rem] items-center gap-2.5">
                  <div className="relative min-w-0">
                    <input
                      aria-label={t("configuration.competencyName", { index: index + 1 })}
                      value={competency.name}
                      onChange={(event) => updateCompetency(index, { name: event.target.value, key: competency.key || keyFor(event.target.value, index) })}
                      className={`glass-input h-10 w-full rounded-md border border-border px-3 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
                        suggestedKeys.has(competency.key) ? "sm:pr-36" : ""
                      }`}
                    />
                    {suggestedKeys.has(competency.key) ? (
                      <span className="mt-1 block font-sans text-xs text-emerald-800 sm:pointer-events-none sm:absolute sm:right-3 sm:top-1/2 sm:mt-0 sm:-translate-y-1/2">
                        · {t("configuration.fromRequirements")}
                      </span>
                    ) : null}
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label={t("configuration.weightOf", { name })}
                      value={competency.weight}
                      onChange={(event) => updateCompetency(index, { weight: Number(event.target.value) || 0 })}
                      className="glass-input h-10 w-full rounded-md border border-border py-2 pl-3 pr-7 font-sans text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                    />
                    <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-sans text-sm text-muted-foreground">%</span>
                  </div>
                  <button
                    type="button"
                    aria-label={t("configuration.removeCompetency", { name })}
                    onClick={() => onChange("competencies", c.competencies.filter((_, i) => i !== index))}
                    className="inline-flex size-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
                <CompetencyDifficultyMixControl
                  competencyName={name}
                  mix={competency.difficultyMix}
                  globalDifficulty={c.difficulty}
                  error={mixError}
                  onChange={(difficultyMix) => updateCompetency(index, { difficultyMix })}
                />
              </li>
            )
          })}
        </ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onChange("competencies", [...c.competencies, { key: `competencia-${c.competencies.length + 1}`, name: "", weight: 0 }])}
            className="inline-flex items-center gap-1.5 rounded-md font-sans text-sm font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            <Plus className="size-4" aria-hidden />
            {t("configuration.addCompetency")}
          </button>
          <p aria-live="polite" className={`font-sans text-sm font-semibold tabular-nums ${totalOk ? "text-emerald-800" : "text-destructive"}`}>
            {totalOk ? (
              <span className="inline-flex items-center gap-1">
                {t("configuration.totalOk")} <Check className="size-4" aria-hidden />
              </span>
            ) : (
              t("configuration.totalBad", { total })
            )}
          </p>
        </div>
        {errors.competencies ? <p className="mt-1 font-sans text-xs text-destructive">{errors.competencies}</p> : null}
      </fieldset>

      <fieldset className="mb-7">
        <legend id="wizard-allowedQuestionTypes" tabIndex={-1} className="mb-3 font-sans text-sm font-semibold text-foreground">
          {t("configuration.questionTypes")}
        </legend>
        <div className="flex flex-wrap gap-2">
          {QUESTION_TYPES.map((type) => {
            const checked = c.allowedQuestionTypes.includes(type)
            return (
              <label
                key={type}
                className={`relative inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 font-sans text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-vo-purple ${
                  checked ? "border-vo-purple bg-muted font-medium text-emerald-900" : "border-border text-foreground hover:bg-muted/60"
                }`}
              >
                <input type="checkbox" className="sr-only left-0 top-0" checked={checked} onChange={() => toggleType(type)} />
                {checked ? <Check className="size-3.5" aria-hidden /> : null}
                {t(`questionTypes.${type}`)}
              </label>
            )
          })}
        </div>
        {errors.allowedQuestionTypes ? <p className="mt-1 font-sans text-xs text-destructive">{errors.allowedQuestionTypes}</p> : null}
      </fieldset>

      <div className="mb-6 grid gap-5 sm:grid-cols-3">
        <NumberField id="wizard-questionCount" label={t("configuration.questionCount")} value={c.questionCount} min={1} max={100} error={questionCountError} onChange={(v) => onChange("questionCount", v)} />
        <SelectField
          id="wizard-difficulty"
          label={t("configuration.difficulty")}
          value={c.difficulty ?? "Medium"}
          error={errors.difficulty}
          options={(["Easy", "Medium", "Hard"] as const).map((value) => ({ value, label: t(`difficulty.${value}`) }))}
          onChange={(v) => onChange("difficulty", v as WizardConfig["configuration"]["difficulty"])}
        />
        <NumberField id="wizard-durationMinutes" label={t("configuration.durationMinutes")} value={c.durationMinutes} min={1} max={durationEstimate?.maxMinutes ?? 120} error={errors.durationMinutes} onChange={(v) => onChange("durationMinutes", v)} />
      </div>

      {durationEstimate ? (
        <div className="mb-6">
          <DurationEstimateBanner estimate={durationEstimate} />
        </div>
      ) : null}

      <div className="mb-6">
        <label htmlFor="wizard-theoryPercent" className="font-sans text-sm font-medium text-foreground">
          {t("configuration.theoryPercent")}
        </label>
        <div className="mt-2 flex items-center gap-4">
          <input
            id="wizard-theoryPercent"
            type="range"
            min={0}
            max={100}
            step={10}
            value={theory}
            onChange={(event) => onChange("theoryPercent", Number(event.target.value))}
            aria-valuetext={t("configuration.theoryValue", { theory, practice: 100 - theory })}
            className="w-full max-w-sm accent-vo-purple"
          />
          <span className="font-sans text-sm tabular-nums text-foreground">
            {t("configuration.theoryValue", { theory, practice: 100 - theory })}
          </span>
        </div>
        {errors.theoryPercent ? <p className="mt-1 font-sans text-xs text-destructive">{errors.theoryPercent}</p> : null}
      </div>

      <TextAreaField
        id="wizard-generationNotes"
        label={t("configuration.generationNotes")}
        hint={t("configuration.generationNotesHint")}
        value={c.generationNotes ?? ""}
        maxLength={GENERATION_NOTES_MAX_LENGTH}
        showCount
        error={errors.generationNotes}
        onChange={(v) => onChange("generationNotes", v || null)}
        className="mb-6"
      />

      <details className="group rounded-lg border border-border" open={Boolean(errors.maxAttempts || errors.validityDays || errors.passingScorePercent || errors.instructions)}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
          <span>
            <span className="block font-sans text-sm font-semibold text-foreground">{t("configuration.moreOptions")}</span>
            <span className="block font-sans text-xs text-muted-foreground">{t("configuration.moreOptionsHint")}</span>
          </span>
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-5 border-t border-border px-4 py-4 sm:grid-cols-3">
          <NumberField id="wizard-maxAttempts" label={t("configuration.maxAttempts")} value={c.maxAttempts} min={1} max={5} error={errors.maxAttempts} onChange={(v) => onChange("maxAttempts", v)} />
          <NumberField id="wizard-validityDays" label={t("configuration.validityDays")} value={c.validityDays} min={1} max={365} error={errors.validityDays} onChange={(v) => onChange("validityDays", v)} />
          <NumberField id="wizard-passingScorePercent" label={t("configuration.passingScorePercent")} value={c.passingScorePercent} min={0} max={100} error={errors.passingScorePercent} onChange={(v) => onChange("passingScorePercent", v)} />
          <label className="flex items-center gap-2.5 font-sans text-sm text-foreground sm:col-span-3">
            <input type="checkbox" checked={c.shuffleQuestions ?? false} onChange={(event) => onChange("shuffleQuestions", event.target.checked)} className="size-4 accent-vo-purple" />
            {t("configuration.shuffleQuestions")}
          </label>
          <TextAreaField
            id="wizard-instructions"
            label={t("configuration.instructions")}
            hint={t("configuration.instructionsHint")}
            value={c.instructions ?? ""}
            maxLength={2000}
            error={errors.instructions}
            onChange={(v) => onChange("instructions", v || null)}
            className="sm:col-span-3"
          />
        </div>
      </details>
    </>
  )
}

function keyFor(name: string, index: number) {
  const key = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return key || `competencia-${index + 1}`
}

function ReviewStep({
  busy,
  generationStatus,
  generationError,
  hasTest,
  onRetryGeneration,
  detail,
  requestedCount,
  loadingPreview,
  previewError,
  regeneratingQuestionId,
  saveAsTemplate,
  templateTitle,
  onToggleTemplate,
  onTemplateTitle,
  onEditQuestions,
  onRegenerateQuestion,
  onRetryPreview,
  onPublish,
}: {
  busy: boolean
  generationStatus: GenerationUiStatus
  generationError: string | null
  hasTest: boolean
  onRetryGeneration: () => void
  detail: AssessmentTestDetailView | null
  requestedCount: number | null
  loadingPreview: boolean
  previewError: boolean
  regeneratingQuestionId: string | null
  saveAsTemplate: boolean
  templateTitle: string
  onToggleTemplate: (value: boolean) => void
  onTemplateTitle: (value: string) => void
  onEditQuestions: () => void
  onRegenerateQuestion: (questionId: string) => void
  onRetryPreview: () => void
  onPublish: () => void
}) {
  const t = useTranslations("PruebasPortal.wizard")
  const version = detail?.openDraft ?? detail?.versions[0] ?? null
  const questions = detail?.currentQuestions ?? []
  const partial = partialGeneration(questions.length, requestedCount)
  const versionCompetencies =
    version && "competencies" in version && Array.isArray(version.competencies)
      ? (version.competencies as { key: string; name: string }[])
      : []
  const competencyNames = new Map(versionCompetencies.map((c) => [c.key, c.name]))
  const formatQuestionType = (kind: string) => {
    const mapped = QUESTION_KIND_TO_TYPE[kind] ?? (kind as WizardQuestionType)
    return QUESTION_TYPES.includes(mapped) ? t(`questionTypes.${mapped}`) : kind
  }

  return (
    <>
      <StepHeading title={t("review.heading")} lead={t("review.lead")} />

      {generationStatus === "running" ? (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-5 font-sans text-sm">
          <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-emerald-800 motion-reduce:animate-none" aria-hidden />
          <div>
            <p className="font-medium text-foreground">{t("review.generating")}</p>
            <p className="mt-1 text-muted-foreground">{t("review.generatingHint")}</p>
          </div>
        </div>
      ) : generationStatus === "failed" ? (
        <ErrorState
          title={generationError ?? t("errors.generation_failed")}
          action={
            <Button variant="outline" onClick={onRetryGeneration} loading={busy} disabled={busy}>
              {t("errors.retry")}
            </Button>
          }
        />
      ) : loadingPreview && !detail ? (
        <div aria-label={t("review.previewLoading")}>
          <LoadingSkeleton variant="list" rows={3} />
        </div>
      ) : previewError && !detail ? (
        <ErrorState
          title={t("review.previewError")}
          action={
            <Button variant="outline" onClick={onRetryPreview}>
              {t("errors.retry")}
            </Button>
          }
        />
      ) : questions.length === 0 ? (
        <div className="rounded-xl border border-border bg-muted/40 p-5 font-sans text-sm text-muted-foreground">
          <p>{t("review.previewEmpty")}</p>
          <Button variant="outline" className="mt-3" onClick={onEditQuestions} disabled={!hasTest}>
            {t("review.editQuestions")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {version?.durationEstimate ? (
            <DurationEstimateBanner estimate={version.durationEstimate} />
          ) : null}
          {partial ? (
            <div role="status" className="flex items-start gap-2.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 font-sans text-sm text-amber-900">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                <span className="font-semibold">{t("review.partialTitle", partial)}</span> {t("review.partialBody", { missing: partial.requested - partial.generated })}
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="font-sans font-medium text-foreground">
              {t("review.questionCount", { count: questions.length })}
              {version?.durationMinutes ? ` · ${version.durationMinutes} min` : ""}
            </span>
          </div>
          <ol className="flex flex-col gap-3">
            {questions.map((question, index) => {
              const isRegenerating = regeneratingQuestionId === question.id
              const competencyKey =
                "competencyKey" in question && typeof question.competencyKey === "string" ? question.competencyKey : null
              const points = "points" in question && typeof question.points === "number" ? question.points : null
              const rubricCriteria =
                "rubricCriteria" in question && Array.isArray(question.rubricCriteria)
                  ? (question.rubricCriteria as { label: string }[])
                  : []
              return (
                <li key={question.id} className="rounded-xl border border-border bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex size-6 items-center justify-center rounded-full bg-ats-arena font-sans text-xs font-semibold text-emerald-900">
                        {index + 1}
                      </span>
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-sans text-xs font-medium text-foreground">
                        {formatQuestionType(question.kind)}
                      </span>
                      {competencyKey ? (
                        <span className="rounded-full bg-ats-arena/70 px-2.5 py-0.5 font-sans text-xs text-emerald-900">
                          {competencyNames.get(competencyKey) ?? competencyKey}
                        </span>
                      ) : null}
                    </div>
                    {points !== null ? (
                      <span className="font-sans text-xs font-medium tabular-nums text-muted-foreground">
                        {t("review.points", { points })}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-3 break-words font-sans text-sm font-medium text-foreground">{question.prompt}</p>

                  {question.kind === "short_text" && question.acceptedAnswers.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-sans text-xs text-muted-foreground">
                      <span>{t("review.acceptedAnswers")}</span>
                      {question.acceptedAnswers.map((answer) => (
                        <span key={answer} className="rounded-md bg-ats-arena px-2 py-0.5 font-medium text-emerald-900">
                          {answer}
                        </span>
                      ))}
                    </div>
                  ) : question.kind === "true_false" ? (
                    <ul className="mt-2.5 flex flex-col gap-1 font-sans text-xs">
                      {[true, false].map((val) => {
                        const isCorrect = question.correct === val
                        return (
                          <li
                            key={String(val)}
                            className={`flex items-start gap-2 rounded-md px-2.5 py-1 ${
                              isCorrect ? "bg-ats-arena/70 font-medium text-emerald-900" : "text-muted-foreground"
                            }`}
                          >
                            <span aria-hidden className="mt-0.5 shrink-0">
                              {isCorrect ? <Check className="size-3.5 text-emerald-800" /> : "·"}
                            </span>
                            <span>{val ? "Verdadero" : "Falso"}</span>
                          </li>
                        )
                      })}
                    </ul>
                  ) : "options" in question && question.options.length > 0 ? (
                    <ul className="mt-2.5 flex flex-col gap-1 font-sans text-xs">
                      {question.options.map((opt) => {
                        const isCorrect =
                          question.kind === "single_choice"
                            ? question.correctOptionId === opt.id
                            : question.kind === "multiple_choice"
                              ? question.correctOptionIds.includes(opt.id)
                              : false
                        return (
                          <li
                            key={opt.id}
                            className={`flex items-start gap-2 rounded-md px-2.5 py-1 ${
                              isCorrect ? "bg-ats-arena/70 font-medium text-emerald-900" : "text-muted-foreground"
                            }`}
                          >
                            <span aria-hidden className="mt-0.5 shrink-0">
                              {isCorrect ? <Check className="size-3.5 text-emerald-800" /> : "·"}
                            </span>
                            <span className="break-words">{opt.label}</span>
                          </li>
                        )
                      })}
                    </ul>
                  ) : question.kind === "open" && rubricCriteria.length > 0 ? (
                    <p className="mt-2.5 font-sans text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{t("review.rubric")} </span>
                      {rubricCriteria.map((item) => item.label).join(" · ")}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                    <Button
                      variant="outline"
                      className="px-3 py-1.5 text-xs"
                      disabled={busy || regeneratingQuestionId !== null}
                      onClick={onEditQuestions}
                    >
                      {t("review.editManually")}
                    </Button>
                    <Button
                      variant="outline"
                      className="px-3 py-1.5 text-xs"
                      loading={isRegenerating}
                      disabled={busy || regeneratingQuestionId !== null}
                      onClick={() => onRegenerateQuestion(question.id)}
                    >
                      {isRegenerating ? t("review.regenerating") : t("review.regenerateAi")}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      <div className="mt-7 flex flex-col gap-3 border-t border-border pt-6">
        <label className="flex items-center gap-2.5 font-sans text-sm text-foreground">
          <input type="checkbox" checked={saveAsTemplate} onChange={(event) => onToggleTemplate(event.target.checked)} className="size-4 accent-vo-purple" />
          {t("review.saveAsTemplate")}
        </label>
        {saveAsTemplate ? (
          <TextField id="wizard-templateTitle" label={t("review.templateTitle")} value={templateTitle} maxLength={120} onChange={onTemplateTitle} className="max-w-md" />
        ) : null}
      </div>
      <div className="mt-7">
        <Button
          onClick={onPublish}
          loading={busy}
          disabled={busy || regeneratingQuestionId !== null || generationStatus !== "idle" || !hasTest}
        >
          {t("review.publish")}
        </Button>
      </div>
    </>
  )
}

function ApplicationStep({
  autoAssign,
  autoAssignStageId,
  stages,
  stageError,
  needsPublish,
  busy,
  onPublish,
  onAutoAssign,
  onAutoAssignStage,
  sendNowHref,
  testsHref,
}: {
  autoAssign: boolean
  autoAssignStageId: string | null
  stages: readonly RecruiterStageOption[]
  stageError: string | null
  /** El borrador sigue sin publicar (la publicación falló por la etapa): se reintenta aquí. */
  needsPublish: boolean
  busy: boolean
  onPublish: () => void
  onAutoAssign: (value: boolean) => void
  onAutoAssignStage: (value: string | null) => void
  sendNowHref: string
  testsHref: string
}) {
  const t = useTranslations("PruebasPortal.wizard")
  return (
    <>
      <StepHeading title={t("application.heading")} lead={t("application.lead")} />
      <div className="flex flex-col gap-5">
        <Link
          href={sendNowHref}
          className="inline-flex w-fit items-center justify-center rounded-md bg-vo-purple px-6 py-3 font-sans text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
        >
          {t("application.sendNow")}
        </Link>
        <AutoAssignStageControl
          autoAssign={autoAssign}
          stageId={autoAssignStageId}
          stages={stages}
          error={stageError}
          onAutoAssignChange={onAutoAssign}
          onStageChange={onAutoAssignStage}
        />
        {needsPublish ? (
          <Button onClick={onPublish} loading={busy} disabled={busy || Boolean(stageError)} className="w-fit">
            {t("review.publish")}
          </Button>
        ) : null}
        <Link href={testsHref} className="w-fit font-sans text-sm font-medium text-emerald-800 underline underline-offset-4">
          {t("application.backToTests")}
        </Link>
      </div>
    </>
  )
}
