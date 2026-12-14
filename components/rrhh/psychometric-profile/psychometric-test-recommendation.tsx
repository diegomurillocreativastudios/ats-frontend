"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"

import { Sparkles } from "lucide-react"

import { SelectionMark } from "@/components/pruebas/shared/selection-mark"
import { TextAreaField, TextField } from "@/components/pruebas/wizard/wizard-fields"
import { Button } from "@/components/ui/Button"
import {
  classifyAiSuggestionError,
  requestAssessmentAiSuggestion,
  type AiSuggestionAdjust,
  type AiSuggestionErrorKind,
} from "@/lib/api/recruiter-assessment-ai-suggestions"
import type {
  AcceptTestItemInput,
  ProfileAcceptedTest,
  ProfileRecommendedTest,
  ProfileTestRecommendation,
  PsychometricProfileFieldError,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"
import type { PsychometricProfileBusyAction } from "@/hooks/use-vacancy-psychometric-profile"
import { fieldErrorKey, isAcceptConfigLocked } from "@/lib/pruebas/psychometric-profile"
import { AutoAssignStageControl } from "@/components/rrhh/assessment-stage/auto-assign-stage-control"
import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import { useLevelsLabel } from "./use-levels-label"

export interface PsychometricTestRecommendationProps {
  recommendation: ProfileTestRecommendation
  vacancyId: string
  /** Pruebas ya aceptadas: sirven para el valor inicial de "envío automático". */
  acceptedTests: readonly ProfileAcceptedTest[]
  busy: PsychometricProfileBusyAction | null
  fieldErrors: readonly PsychometricProfileFieldError[]
  stages: readonly RecruiterStageOption[]
  onAccept: (items: AcceptTestItemInput[]) => Promise<boolean>
  onRegenerate: () => void
}

interface IntroAiState {
  loading: boolean
  text: string | null
  error: AiSuggestionErrorKind | null
}

const IDLE_AI: IntroAiState = { loading: false, text: null, error: null }

interface TestFormState {
  selected: boolean
  intro: string
  minutes: string
  attempts: string
  autoAssign: boolean
  /** `null` = default (anterior a la entrevista). */
  autoAssignStageId: string | null
}

function initialState(test: ProfileRecommendedTest, accepted: readonly ProfileAcceptedTest[]): TestFormState {
  const link = test.linkId ? accepted.find((item) => item.linkId === test.linkId) : undefined
  return {
    selected: false,
    intro: "",
    minutes: String(test.minutes),
    attempts: String(test.maxAttempts),
    autoAssign: link?.autoAssign ?? false,
    autoAssignStageId: link?.autoAssignStageId ?? null,
  }
}

/** Recomendación de IA 2: tarjetas por prueba, formulario de configuración y "Usar pruebas". */
export function PsychometricTestRecommendation({
  recommendation,
  vacancyId,
  acceptedTests,
  busy,
  fieldErrors,
  stages,
  onAccept,
  onRegenerate,
}: PsychometricTestRecommendationProps) {
  const t = useTranslations("PsychometricProfile.recommendation")
  const tFieldErrors = useTranslations("PsychometricProfile.fieldErrors")
  const levelsLabel = useLevelsLabel()
  const [forms, setForms] = useState<Record<string, TestFormState>>(() =>
    Object.fromEntries(recommendation.tests.map((test) => [test.testId, initialState(test, acceptedTests)])),
  )
  const isBusy = busy !== null
  const [introAi, setIntroAi] = useState<Record<string, IntroAiState>>({})
  const aiOf = (testId: string): IntroAiState => introAi[testId] ?? IDLE_AI
  const patchAi = (testId: string, change: Partial<IntroAiState>) =>
    setIntroAi((current) => ({ ...current, [testId]: { ...(current[testId] ?? IDLE_AI), ...change } }))

  /** Pide a la IA la introducción para el candidato. No guarda nada: el usuario decide si la usa. */
  const suggestIntro = async (test: ProfileRecommendedTest, adjust?: AiSuggestionAdjust) => {
    const currentText = aiOf(test.testId).text
    patchAi(test.testId, { loading: true, error: null })
    try {
      const result = await requestAssessmentAiSuggestion(test.testId, {
        vacancyId,
        fields: ["instructionsIntro"],
        ...(adjust && currentText ? { adjust: { mode: adjust, currentText } } : {}),
      })
      if (!result.instructionsIntro) {
        patchAi(test.testId, { loading: false, error: "unknown" })
        return
      }
      patchAi(test.testId, { loading: false, text: result.instructionsIntro })
    } catch (error) {
      patchAi(test.testId, { loading: false, error: classifyAiSuggestionError(error) })
    }
  }

  const stateOf = (test: ProfileRecommendedTest): TestFormState => forms[test.testId] ?? initialState(test, acceptedTests)
  const patch = (testId: string, change: Partial<TestFormState>, test: ProfileRecommendedTest) =>
    setForms((current) => ({ ...current, [testId]: { ...(current[testId] ?? initialState(test, acceptedTests)), ...change } }))

  // Una prueba ya vinculada o enviada no se vuelve a aceptar: se gestiona en "Pruebas del perfil".
  const isSelectable = (test: ProfileRecommendedTest): boolean => !isAcceptConfigLocked(test.state)

  const minutesInvalid = (test: ProfileRecommendedTest): boolean => {
    const state = stateOf(test)
    if (!state.selected || isAcceptConfigLocked(test.state)) return false
    const value = Number(state.minutes)
    return !Number.isFinite(value) || value < test.minimumMinutes
  }
  const attemptsInvalid = (test: ProfileRecommendedTest): boolean => {
    const state = stateOf(test)
    if (!state.selected || isAcceptConfigLocked(test.state)) return false
    const value = Number(state.attempts)
    return !Number.isInteger(value) || value < 1
  }

  const selectedTests = recommendation.tests.filter((test) => isSelectable(test) && stateOf(test).selected)
  const canAccept =
    selectedTests.length > 0 && !selectedTests.some((test) => minutesInvalid(test) || attemptsInvalid(test)) && !isBusy

  const handleAccept = async () => {
    const items = selectedTests.map((test): AcceptTestItemInput => {
      const state = stateOf(test)
      if (isAcceptConfigLocked(test.state)) return { testId: test.testId, autoAssign: state.autoAssign }
      return {
        testId: test.testId,
        instructionsIntro: state.intro.trim() || null,
        durationMinutes: Number(state.minutes),
        maxAttempts: Number(state.attempts),
        autoAssign: state.autoAssign,
        autoAssignStageId: state.autoAssignStageId,
      }
    })
    const ok = await onAccept(items)
    // Lo aceptado deja de estar seleccionado; el resto del formulario se conserva.
    if (ok) {
      setForms((current) =>
        Object.fromEntries(
          Object.entries(current).map(([testId, form]) => [
            testId,
            selectedTests.some((test) => test.testId === testId) ? { ...form, selected: false } : form,
          ]),
        ),
      )
    }
  }

  return (
    <section aria-labelledby="psychometric-recommendation-heading" className="flex flex-col gap-4" data-testid="psychometric-recommendation">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="psychometric-recommendation-heading" className="font-sans text-sm font-semibold text-foreground">
            {t("heading")}
          </h3>
          <p className="mt-0.5 font-sans text-xs text-muted-foreground">{t("aiLegend")}</p>
        </div>
        <Button variant="outline" loading={busy === "recommend"} disabled={isBusy} onClick={onRegenerate}>
          {t("regenerate")}
        </Button>
      </div>

      {recommendation.summary ? <p className="font-sans text-sm text-foreground">{recommendation.summary}</p> : null}

      <p className="font-sans text-xs text-muted-foreground">
        {t("totalMinutes", { minutes: recommendation.totalMinutes })}
      </p>
      {recommendation.exceedsMaxMinutes ? (
        <p role="status" className="rounded-lg border border-border bg-muted px-3 py-2 font-sans text-xs text-foreground">
          {t("exceedsMax", { max: recommendation.maxTotalMinutes })}
        </p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {recommendation.tests.map((test) => {
          const state = stateOf(test)
          const locked = isAcceptConfigLocked(test.state)
          const selectable = isSelectable(test)
          const ai = aiOf(test.testId)
          const idBase = `psychometric-rec-${test.testId}`
          return (
            <li key={test.testId} className="rounded-xl border border-border bg-white p-4">
              <label
                className={`relative flex items-start gap-3 font-sans text-sm ${selectable ? "cursor-pointer" : "cursor-not-allowed"}`}
              >
                <input
                  type="checkbox"
                  checked={selectable && state.selected}
                  disabled={!selectable}
                  onChange={(event) => patch(test.testId, { selected: event.target.checked }, test)}
                  className="peer sr-only left-0 top-0"
                />
                <SelectionMark checked={selectable && state.selected} disabled={!selectable} />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-foreground">{test.title}</span>
                    {test.state !== "available" ? (
                      <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                        {t(`state.${test.state}`)}
                      </span>
                    ) : null}
                  </span>
                  {test.description ? <span className="text-xs text-muted-foreground">{test.description}</span> : null}
                  {test.reason ? <span className="text-xs text-muted-foreground">{test.reason}</span> : null}
                  <span className="text-xs text-muted-foreground">
                    {t("testMeta", { items: test.itemCount, minutes: test.minutes })}
                  </span>
                </span>
              </label>

              {test.mappings.length > 0 ? (
                <ul className="mt-2 space-y-0.5 pl-7 font-sans text-xs text-muted-foreground">
                  {test.mappings.map((mapping) => (
                    <li key={`${mapping.traitKey}-${mapping.scaleKey}`}>
                      <span className="text-foreground">
                        {mapping.traitName}: {levelsLabel(mapping.traitExpectedLevels).toLowerCase()}
                      </span>
                      {" · "}
                      {t("measuredAs", {
                        scale: mapping.scaleName,
                        level: levelsLabel(mapping.expectedLevels).toLowerCase(),
                      })}
                    </li>
                  ))}
                </ul>
              ) : null}

              {selectable && state.selected ? (
                <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3 pl-7">
                  {locked ? <p className="font-sans text-xs text-muted-foreground">{t("lockedHint")}</p> : null}
                  {!locked ? (
                    <>
                      <TextAreaField
                        id={`${idBase}-intro`}
                        label={t("form.intro")}
                        hint={t("form.introHint")}
                        value={state.intro}
                        onChange={(value) => patch(test.testId, { intro: value }, test)}
                        rows={2}
                      />
                      <div className="flex flex-col gap-2">
                        <div>
                          <Button
                            variant="outline"
                            loading={ai.loading}
                            disabled={ai.loading || isBusy}
                            onClick={() => void suggestIntro(test)}
                          >
                            <Sparkles className="size-4" aria-hidden />
                            {ai.loading ? t("ai.writing") : ai.text ? t("ai.regenerate") : t("ai.write")}
                          </Button>
                        </div>
                        {ai.error ? (
                          <p role="alert" className="font-sans text-xs text-destructive">
                            {t(`ai.errors.${ai.error === "locked" || ai.error === "unavailable" || ai.error === "not_found" ? ai.error : "unknown"}`)}
                          </p>
                        ) : null}
                        {ai.text ? (
                          <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2">
                            <p className="font-sans text-xs font-medium text-muted-foreground">{t("ai.suggestion")}</p>
                            <p className="whitespace-pre-line font-sans text-sm text-muted-foreground">{ai.text}</p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                disabled={ai.loading}
                                onClick={() => {
                                  patch(test.testId, { intro: ai.text ?? "" }, test)
                                  patchAi(test.testId, { text: null })
                                }}
                              >
                                {t("ai.use")}
                              </Button>
                              <Button variant="ghost" disabled={ai.loading} onClick={() => patchAi(test.testId, { text: null })}>
                                {t("ai.discard")}
                              </Button>
                            </div>
                            <div role="group" aria-label={t("ai.adjustLabel")} className="flex flex-wrap gap-2 border-t border-dashed border-border pt-2">
                              {(["longer", "shorter", "rephrase"] as const).map((mode) => (
                                <Button
                                  key={mode}
                                  variant="outline"
                                  disabled={ai.loading || isBusy}
                                  onClick={() => void suggestIntro(test, mode)}
                                >
                                  {t(`ai.adjust.${mode}`)}
                                </Button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <TextField
                          id={`${idBase}-minutes`}
                          label={t("form.minutes")}
                          value={state.minutes}
                          onChange={(value) => patch(test.testId, { minutes: value.replace(/[^0-9]/g, "") }, test)}
                          hint={t("form.minutesHint", { min: test.minimumMinutes })}
                          error={minutesInvalid(test) ? t("form.minutesInvalid", { min: test.minimumMinutes }) : undefined}
                        />
                        <TextField
                          id={`${idBase}-attempts`}
                          label={t("form.attempts")}
                          value={state.attempts}
                          onChange={(value) => patch(test.testId, { attempts: value.replace(/[^0-9]/g, "") }, test)}
                          error={attemptsInvalid(test) ? t("form.attemptsInvalid") : undefined}
                        />
                      </div>
                    </>
                  ) : null}
                  <div className="flex flex-col gap-1.5">
                    <span className="font-sans text-xs font-medium text-foreground">{t("form.autoAssignLabel")}</span>
                    <AutoAssignStageControl
                      autoAssign={state.autoAssign}
                      stageId={state.autoAssignStageId}
                      stages={stages}
                      onAutoAssignChange={(autoAssign) => patch(test.testId, { autoAssign }, test)}
                      onStageChange={(autoAssignStageId) =>
                        patch(test.testId, { autoAssignStageId, autoAssign: true }, test)
                      }
                    />
                  </div>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>

      {recommendation.uncovered.length > 0 ? (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 font-sans text-xs text-muted-foreground">
          <p className="font-medium text-foreground">{t("uncoveredHeading")}</p>
          <ul className="mt-1 list-disc pl-5">
            {recommendation.uncovered.map((trait) => (
              <li key={trait.traitKey}>{trait.traitName}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {fieldErrors.length > 0 ? (
        <ul role="alert" className="list-disc space-y-0.5 pl-5 font-sans text-xs text-destructive">
          {fieldErrors.map((fieldError) => (
            <li key={`${fieldError.field}-${fieldError.code ?? "x"}`}>
              {t.has(`fields.${fieldError.field}`) ? t(`fields.${fieldError.field}`) : t("fields.generic")}:{" "}
              {tFieldErrors(fieldErrorKey(fieldError), { max: recommendation.tests.length })}
            </li>
          ))}
        </ul>
      ) : null}

      <div>
        <Button loading={busy === "accept"} disabled={!canAccept} onClick={() => void handleAccept()}>
          {t("useTests")}
        </Button>
        <p className="mt-1 font-sans text-xs text-muted-foreground">{t("useTestsHint")}</p>
      </div>
    </section>
  )
}
