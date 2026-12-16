"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"

import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { TextAreaField } from "@/components/pruebas/wizard/wizard-fields"
import { Button } from "@/components/ui/Button"
import { useRecruiterStages } from "@/hooks/use-recruiter-stages"
import { useVacancyPsychometricProfile } from "@/hooks/use-vacancy-psychometric-profile"
import type { ManualTraitInput, ProfileVersion } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { profileScreenStage } from "@/lib/pruebas/psychometric-profile"
import { ProfileErrorNotice } from "./profile-error-notice"
import { ProfileOutOfScopeList, ProfileTraitList } from "./profile-trait-list"
import { PsychometricAcceptedTests } from "./psychometric-accepted-tests"
import { PsychometricProfileDraftPreview } from "./psychometric-profile-draft-preview"
import { PsychometricProfileManualEditor } from "./psychometric-profile-manual-editor"
import { PsychometricTestRecommendation } from "./psychometric-test-recommendation"

export interface VacancyPsychometricProfileSectionProps {
  vacancyId: string
  /** Vacante cerrada (del padre). El back también manda `editable`. */
  readOnly?: boolean
  /** Cambian las pruebas vinculadas (aceptar, quitar, dejar de enviar): refresca la lista de Evaluaciones. */
  onTestsChanged?: () => void
}

function toManualTraits(version: ProfileVersion | null): ManualTraitInput[] {
  return (version?.traits ?? []).map((trait) => ({
    key: trait.key,
    name: trait.name,
    description: trait.description,
    expectedLevels: trait.expectedLevels,
    rationale: trait.rationale,
  }))
}

/** T2798 · Perfil psicométrico esperado de la vacante (texto libre → IA → confirmar → pruebas). */
export function VacancyPsychometricProfileSection({
  vacancyId,
  readOnly = false,
  onTestsChanged,
}: VacancyPsychometricProfileSectionProps) {
  const t = useTranslations("PsychometricProfile")
  const state = useVacancyPsychometricProfile(vacancyId)
  const { stages } = useRecruiterStages(!readOnly)
  const { profile, loadState, busy, error } = state
  const [requestText, setRequestText] = useState("")
  const [changesOpen, setChangesOpen] = useState(false)
  const [changesText, setChangesText] = useState("")
  const [manualOpen, setManualOpen] = useState(false)
  const [reviewDismissed, setReviewDismissed] = useState(false)

  const testsSignature = profile ? profile.tests.map((item) => `${item.linkId}:${item.isActive}`).join("|") : null
  const lastSignature = useRef<string | null>(null)
  useEffect(() => {
    if (testsSignature === null) return
    if (lastSignature.current !== null && lastSignature.current !== testsSignature) onTestsChanged?.()
    lastSignature.current = testsSignature
  }, [testsSignature, onTestsChanged])

  const header = (
    <header>
      <h2 className="font-display text-lg font-bold text-foreground">{t("title")}</h2>
      <p className="mt-1 font-sans text-sm text-muted-foreground">{t("lead")}</p>
    </header>
  )

  if (loadState === "error") {
    return (
      <section aria-labelledby="psychometric-profile-title" className="flex flex-col gap-4">
        {header}
        <ErrorState
          title={t("loadError")}
          action={
            <Button variant="outline" onClick={() => void state.reload()}>
              {t("retry")}
            </Button>
          }
        />
      </section>
    )
  }

  if (!profile) {
    return (
      <section aria-busy="true" className="flex flex-col gap-4">
        {header}
        <LoadingSkeleton variant="list" rows={3} />
      </section>
    )
  }

  const canEdit = profile.editable && !readOnly
  const stage = profileScreenStage(profile)
  const isBusy = busy !== null
  const isAiBusy = busy === "suggest" || busy === "regenerate" || busy === "requestChanges" || busy === "recommend"
  const showReviewNotice = profile.testsReviewSuggested && !reviewDismissed && canEdit
  const manualSource = profile.draft ?? profile.current

  const sendChanges = async () => {
    const text = changesText.trim()
    if (!text) return
    const ok = await state.requestChanges(text)
    if (ok) {
      setChangesText("")
      setChangesOpen(false)
    }
  }

  const openManual = () => {
    state.clearError()
    setManualOpen(true)
  }

  return (
    <section
      aria-labelledby="psychometric-profile-title"
      className="flex flex-col gap-5 rounded-2xl border border-border bg-white p-5"
      data-testid="psychometric-profile-section"
    >
      <div id="psychometric-profile-title">{header}</div>

      {!canEdit ? (
        <p className="rounded-lg border border-border bg-muted px-4 py-3 font-sans text-sm text-foreground">
          {t("readOnly")}
        </p>
      ) : null}

      {isAiBusy ? (
        <p role="status" className="font-sans text-xs text-muted-foreground">
          {t("aiWorking")}
        </p>
      ) : null}

      {error ? (
        <ProfileErrorNotice
          error={error}
          onRetry={
            busy === null && stage === "empty"
              ? () => void state.suggest(requestText)
              : undefined
          }
        />
      ) : null}

      {stage === "empty" && canEdit ? (
        <div className="flex flex-col gap-3">
          <TextAreaField
            id="psychometric-request-text"
            label={t("request.label")}
            value={requestText}
            onChange={setRequestText}
            rows={3}
            maxLength={profile.limits.requestMaxLength}
            showCount
            hint={t("request.hint")}
          />
          <div>
            <Button
              loading={busy === "suggest"}
              disabled={isBusy || requestText.trim() === ""}
              onClick={() => void state.suggest(requestText.trim())}
            >
              {t("request.suggest")}
            </Button>
          </div>
        </div>
      ) : null}

      {stage === "empty" && !canEdit ? (
        <p className="font-sans text-sm text-muted-foreground">{t("emptyReadOnly")}</p>
      ) : null}

      {stage === "draft" && profile.draft ? (
        canEdit ? (
          <PsychometricProfileDraftPreview
            draft={profile.draft}
            limits={profile.limits}
            busy={busy}
            onConfirm={() => void state.confirmDraft()}
            onCancel={() => void state.discardDraft()}
            onRegenerate={() => void state.regenerate()}
            onRequestChanges={state.requestChanges}
            onEdit={openManual}
          />
        ) : null
      ) : null}

      {stage === "confirmed" && profile.current ? (
        <div className="flex flex-col gap-4" data-testid="psychometric-current-profile">
          <div>
            <h3 className="font-sans text-sm font-semibold text-foreground">
              {t("current.heading", { version: profile.current.version })}
            </h3>
            {profile.current.isAiGenerated ? (
              <p className="mt-0.5 font-sans text-xs text-muted-foreground">{t("current.aiLegend")}</p>
            ) : null}
          </div>
          <p className="whitespace-pre-line font-sans text-sm text-foreground">{profile.current.description}</p>
          <ProfileTraitList traits={profile.current.traits} />
          <ProfileOutOfScopeList items={profile.current.outOfScope} />

          {canEdit ? (
            <>
              {changesOpen ? (
                <div className="flex flex-col gap-2">
                  <TextAreaField
                    id="psychometric-current-changes"
                    label={t("draft.feedbackLabel")}
                    value={changesText}
                    onChange={setChangesText}
                    rows={2}
                    maxLength={profile.limits.feedbackMaxLength}
                    showCount
                    hint={t("draft.feedbackHint")}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      loading={busy === "requestChanges"}
                      disabled={isBusy || changesText.trim() === ""}
                      onClick={() => void sendChanges()}
                    >
                      {t("draft.feedbackSend")}
                    </Button>
                    <Button variant="ghost" disabled={isBusy} onClick={() => setChangesOpen(false)}>
                      {t("draft.feedbackCancel")}
                    </Button>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                {profile.recommendation || showReviewNotice ? null : (
                  <Button loading={busy === "recommend"} disabled={isBusy} onClick={() => void state.recommendTests()}>
                    {t("recommendation.request")}
                  </Button>
                )}
                <Button variant="outline" disabled={isBusy} onClick={() => setChangesOpen((open) => !open)}>
                  {t("draft.requestChanges")}
                </Button>
                <Button variant="outline" disabled={isBusy} onClick={openManual}>
                  {t("draft.edit")}
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {showReviewNotice ? (
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-border bg-muted px-4 py-3 font-sans text-sm text-foreground">
          <p>{t("reviewSuggested.question")}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              loading={busy === "recommend"}
              disabled={isBusy}
              onClick={() => void state.recommendTests()}
            >
              {t("reviewSuggested.yes")}
            </Button>
            <Button variant="ghost" disabled={isBusy} onClick={() => setReviewDismissed(true)}>
              {t("reviewSuggested.no")}
            </Button>
          </div>
        </div>
      ) : null}

      {profile.recommendation && canEdit && stage === "confirmed" ? (
        <PsychometricTestRecommendation
          // Una recomendación nueva (otra generación) reinicia el formulario.
          key={profile.recommendation.generatedAtUtc ?? "recommendation"}
          recommendation={profile.recommendation}
          vacancyId={vacancyId}
          acceptedTests={profile.tests}
          busy={busy}
          fieldErrors={error?.fieldErrors ?? []}
          stages={stages}
          onAccept={state.acceptTests}
          onRegenerate={() => void state.recommendTests()}
        />
      ) : null}

      <PsychometricAcceptedTests
        tests={profile.tests}
        uncoveredTraits={profile.uncoveredTraits}
        busy={busy}
        readOnly={!canEdit}
        onRemove={state.removeTest}
        onStopSending={state.stopSending}
        stages={stages}
        onAutoAssignChange={state.setAutoAssign}
      />

      {manualOpen && manualSource ? (
        <PsychometricProfileManualEditor
          isOpen
          initial={{ description: manualSource.description, traits: toManualTraits(manualSource) }}
          limits={profile.limits}
          isSaving={busy === "saveManual"}
          fieldErrors={error?.fieldErrors ?? []}
          onSave={async (input) => {
            const ok = await state.saveManual({ ...input, requestText: null })
            if (ok) setManualOpen(false)
          }}
          onClose={() => {
            state.clearError()
            setManualOpen(false)
          }}
        />
      ) : null}
    </section>
  )
}
