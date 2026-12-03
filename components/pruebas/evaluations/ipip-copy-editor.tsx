"use client"

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { ChevronDown, Lock, RefreshCw, Sparkles } from "lucide-react"

import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { IpipBadges } from "@/components/pruebas/shared/ipip-badges"
import { Button } from "@/components/ui/Button"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  classifyAiSuggestionError,
  requestAssessmentAiSuggestion,
  type AiSuggestionAdjust,
  type AiSuggestionErrorKind,
} from "@/lib/api/recruiter-assessment-ai-suggestions"
import {
  getAssessmentApiErrorCode,
  getAssessmentVersionSnapshot,
  getAssessmentTestDetail,
  openAssessmentTestDraft,
  publishAssessmentTest,
  resolveAssessmentErrorMessage,
  updateAssessmentTest,
  type AssessmentQuestionView,
  type AssessmentTestDetailView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DESCRIPTION_MAX,
  DURATION_MAX,
  TITLE_MAX,
} from "@/lib/pruebas/evaluation-editor"
import { linkPublishedVersionToVacancy } from "@/lib/api/recruiter-vacancy-assessments"
import { resolveCurrentVersion } from "@/lib/pruebas/evaluations"
import { resolveLatestPublishedVersionId } from "@/lib/pruebas/links"
import { joinIpipInstructions } from "@/lib/pruebas/ipip"
import {
  ipipCopyFormFromDetail,
  ipipCopyFormsEqual,
  ipipCopyPatch,
  ipipMinimumDuration,
  validateIpipCopyForm,
  type IpipCopyFieldErrors,
  type IpipCopyForm,
} from "@/lib/pruebas/ipip-copy-editor"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const TEXTAREA_CLASS =
  "min-h-24 w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

type SuggestionField = "description" | "intro"

type FieldSuggestions = Record<SuggestionField, string | null>

/** "fresh" asks for a new text from scratch; the others rework the one on screen. */
type RegenerateOption = AiSuggestionAdjust | "fresh"

const REGENERATE_OPTIONS: readonly RegenerateOption[] = [
  "longer",
  "shorter",
  "rephrase",
  "fresh",
]

const NO_SUGGESTIONS: FieldSuggestions = { description: null, intro: null }

type SnackbarState = { open: boolean; variant: "success" | "error"; message: string }

interface IpipCopyEditorProps {
  initialDetail: AssessmentTestDetailView
  /** Al guardar: publica la copia y la vincula a esta vacante (viene de "Usar" en la biblioteca). */
  linkVacancyId?: string
}

/**
 * Editor for a company copy of an IPIP form (T2857). Only texts, duration and
 * attempts change; questions and the official instructions stay fixed.
 */
export function IpipCopyEditor({ initialDetail, linkVacancyId }: IpipCopyEditorProps) {
  const t = useTranslations("PruebasPortal.ipipCopy")
  const tEval = useTranslations("PruebasPortal.evaluations")
  const router = useRouter()

  const [detail, setDetail] = useState(initialDetail)
  const test = detail.test
  const official = test.ipipOfficialInstructions ?? ""
  const minimumDuration = ipipMinimumDuration(test)
  const version = useMemo(
    () => detail.openDraft ?? resolveCurrentVersion(detail.versions, test.id),
    [detail.openDraft, detail.versions, test.id],
  )
  const needsDraft = test.lifecycleStatus === "published" && !detail.openDraft

  const [form, setForm] = useState<IpipCopyForm>(() =>
    ipipCopyFormFromDetail(test, version),
  )
  const [saved, setSaved] = useState<IpipCopyForm>(form)
  const [fieldErrors, setFieldErrors] = useState<IpipCopyFieldErrors>({})
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>(
    detail.currentQuestions,
  )
  const [isSaving, setIsSaving] = useState(false)
  /** Versión ya publicada cuando falló la vinculación: el reintento no vuelve a editar. */
  const [publishedVersionId, setPublishedVersionId] = useState<string | null>(null)
  const [isOpeningDraft, setIsOpeningDraft] = useState(false)
  const [showDiscard, setShowDiscard] = useState(false)
  /** One AI request at a time; each field asks, regenerates and fails on its own. */
  const [suggestingField, setSuggestingField] = useState<SuggestionField | null>(null)
  const [suggestionErrors, setSuggestionErrors] = useState<
    Partial<Record<SuggestionField, AiSuggestionErrorKind>>
  >({})
  const [suggestions, setSuggestions] = useState<FieldSuggestions>(NO_SUGGESTIONS)
  /** Which regenerate option is running, to label its button "Generando…". */
  const [pendingRegenerate, setPendingRegenerate] = useState<RegenerateOption | null>(null)
  const [acceptingField, setAcceptingField] = useState<SuggestionField | null>(null)
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const detailHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}`
  const isDirty = !ipipCopyFormsEqual(form, saved)
  const isBusy = isSaving || acceptingField !== null || isOpeningDraft

  const showToast = useCallback((variant: "success" | "error", message: string) => {
    setSnackbar({ open: true, variant, message })
  }, [])

  // The detail may omit question bodies: fetch the version snapshot once.
  useEffect(() => {
    if (questions.length > 0 || !version || version.questionIds.length === 0) return
    let cancelled = false
    getAssessmentVersionSnapshot(test.id, version.id)
      .then((snapshot) => {
        if (!cancelled) setQuestions(snapshot.questions)
      })
      .catch(() => {
        // The read-only list shows its empty notice.
      })
    return () => {
      cancelled = true
    }
  }, [questions.length, test.id, version])

  const patchForm = (patch: Partial<IpipCopyForm>) => {
    setForm((current) => ({ ...current, ...patch }))
    setFieldErrors({})
  }

  const adopt = (next: AssessmentTestDetailView) => {
    const nextVersion = next.openDraft ?? resolveCurrentVersion(next.versions, next.test.id)
    const nextForm = ipipCopyFormFromDetail(next.test, nextVersion)
    setDetail(next)
    setForm(nextForm)
    setSaved(nextForm)
    if (next.currentQuestions.length > 0) setQuestions(next.currentQuestions)
  }

  const handleOpenDraft = async () => {
    setIsOpeningDraft(true)
    try {
      adopt(await openAssessmentTestDraft(test.id))
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
    } finally {
      setIsOpeningDraft(false)
    }
  }

  const reportSaveError = (error: unknown) => {
    const code = getAssessmentApiErrorCode(error)
    if (code === "ipip_duration_below_minimum") {
      setFieldErrors({ durationBelowMinimum: true })
      showToast("error", t("errors.durationBelowMinimum", { min: minimumDuration }))
      return
    }
    if (code === "ipip_official_instructions_required") {
      showToast("error", t("errors.officialRequired"))
      return
    }
    showToast("error", resolveAssessmentErrorMessage(error, tEval))
  }

  const handleSave = async () => {
    const errors = validateIpipCopyForm(form, minimumDuration)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return
    setIsSaving(true)
    try {
      if (!publishedVersionId) {
        await updateAssessmentTest(test.id, ipipCopyPatch(form, official))
        setSaved(form)
      }
      if (linkVacancyId && test.lifecycleStatus !== "published") {
        // Dos pasos (no usar link-ipip: crearía otra copia): publicar y vincular la versión.
        // Si vincular falla, la versión ya queda publicada: el reintento solo vuelve a vincular.
        try {
          let versionId = publishedVersionId
          if (!versionId) {
            const published = await publishAssessmentTest(test.id)
            versionId =
              published?.id ??
              resolveLatestPublishedVersionId(
                test.id,
                (await getAssessmentTestDetail(test.id)).versions,
              )
            if (!versionId) throw new Error("version_missing")
            setPublishedVersionId(versionId)
          }
          await linkPublishedVersionToVacancy(linkVacancyId, versionId)
        } catch (error) {
          const code = getAssessmentApiErrorCode(error)
          const reason = resolveAssessmentErrorMessage(error, tEval)
          showToast(
            "error",
            code === "ipip_already_linked"
              ? t("errors.alreadyLinked")
              : /active and open/i.test(reason)
                ? t("errors.vacancyNotOpen")
                : `${t("errors.publishLinkFailed")} ${reason}`,
          )
          return
        }
      }
      router.push(detailHref)
    } catch (error) {
      reportSaveError(error)
    } finally {
      setIsSaving(false)
    }
  }

  /**
   * Asks (or regenerates) the suggestion for one field. `fields` makes the
   * backend generate only that text, so the other field and its cost are untouched.
   * With `adjust`, the text on screen is expanded, summarized or reworded.
   */
  const handleSuggest = async (field: SuggestionField, adjust?: AiSuggestionAdjust) => {
    const currentText = suggestions[field]
    setSuggestingField(field)
    setPendingRegenerate(adjust ?? "fresh")
    setSuggestionErrors((current) => ({ ...current, [field]: undefined }))
    try {
      const result = await requestAssessmentAiSuggestion(test.id, {
        fields: [field === "description" ? "description" : "instructionsIntro"],
        ...(adjust && currentText ? { adjust: { mode: adjust, currentText } } : {}),
      })
      const text = field === "description" ? result.description : result.instructionsIntro
      if (!text) {
        setSuggestionErrors((current) => ({ ...current, [field]: "unknown" }))
        return
      }
      setSuggestions((current) => ({ ...current, [field]: text }))
    } catch (error) {
      setSuggestionErrors((current) => ({
        ...current,
        [field]: classifyAiSuggestionError(error),
      }))
    } finally {
      setSuggestingField(null)
      setPendingRegenerate(null)
    }
  }

  const dropSuggestion = (field: SuggestionField) => {
    setSuggestions((current) => ({ ...current, [field]: null }))
  }

  /** "Aceptar" saves that text right away; "Descartar" never calls the backend. */
  const handleAccept = async (field: SuggestionField) => {
    const value = suggestions[field]
    if (!value) return
    setAcceptingField(field)
    try {
      if (field === "description") {
        await updateAssessmentTest(test.id, { description: value })
        setForm((current) => ({ ...current, description: value }))
        setSaved((current) => ({ ...current, description: value }))
      } else {
        await updateAssessmentTest(test.id, {
          instructions: joinIpipInstructions(value, official),
        })
        setForm((current) => ({ ...current, intro: value }))
        setSaved((current) => ({ ...current, intro: value }))
      }
      dropSuggestion(field)
      showToast("success", t("ai.accepted"))
    } catch (error) {
      reportSaveError(error)
    } finally {
      setAcceptingField(null)
    }
  }

  const requestCancel = () => {
    if (isBusy) return
    if (isDirty) {
      setShowDiscard(true)
      return
    }
    router.push(detailHref)
  }

  const formDisabled = isBusy || needsDraft || publishedVersionId !== null
  const canSuggest = !formDisabled && suggestingField === null

  const renderAiAssist = (field: SuggestionField, fieldLabel: string) => {
    const error = suggestionErrors[field]
    const text = suggestions[field]
    return (
      <>
        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-lg border border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="font-sans text-sm text-foreground">{t(`ai.errors.${error}`)}</p>
            {error === "unavailable" || error === "unknown" ? (
              <Button
                variant="outline"
                className="min-h-11 shrink-0"
                disabled={!canSuggest}
                onClick={() => void handleSuggest(field)}
              >
                {t("ai.retry")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {text ? (
          <SuggestionBlock
            label={t("ai.suggestionFor", { field: fieldLabel })}
            text={text}
            acceptLabel={t("ai.accept")}
            discardLabel={t("ai.discard")}
            regenerateLabel={t("ai.regenerate")}
            regenerateOptions={REGENERATE_OPTIONS.map((option) => ({
              option,
              label:
                suggestingField === field && pendingRegenerate === option
                  ? t("ai.regenerating")
                  : t(`ai.regenerateOptions.${option}`),
            }))}
            isAccepting={acceptingField === field}
            isRegenerating={suggestingField === field}
            pendingOption={suggestingField === field ? pendingRegenerate : null}
            disabled={isBusy || suggestingField !== null}
            onAccept={() => void handleAccept(field)}
            onDiscard={() => dropSuggestion(field)}
            onRegenerate={(option) =>
              void handleSuggest(field, option === "fresh" ? undefined : option)
            }
          />
        ) : null}
      </>
    )
  }

  const suggestButton = (field: SuggestionField, label: string) => {
    const isFirstRequest = suggestingField === field && !suggestions[field]
    return (
      <Button
        variant="outline"
        className="min-h-11"
        loading={isFirstRequest}
        disabled={!canSuggest}
        onClick={() => void handleSuggest(field)}
      >
        <Sparkles className="size-4" aria-hidden />
        {isFirstRequest ? t("ai.suggesting") : label}
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-ipip-copy-editor"
        title={t("title")}
        description={t("description")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <AssessmentTypeBadge kind={test.kind} label={tEval(`kind.${test.kind}`)} />
        <IpipBadges variant="copy" />
      </div>
      <p className="font-sans text-sm text-muted-foreground">{t("ai.lead")}</p>

      {needsDraft ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/40 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-sans text-sm text-foreground">{t("draft.publishedNotice")}</p>
          <Button
            variant="primary"
            className="min-h-11 shrink-0"
            loading={isOpeningDraft}
            disabled={isOpeningDraft}
            onClick={() => void handleOpenDraft()}
          >
            {t("draft.open")}
          </Button>
        </div>
      ) : null}

      <Section
        title={t("sections.info")}
        action={suggestButton("description", t("ai.suggestDescription"))}
      >
        <Field id="ipip-title" label={t("fields.title")} error={titleError(fieldErrors, t)}>
          <input
            id="ipip-title"
            className={CONTROL_CLASS}
            value={form.title}
            maxLength={TITLE_MAX}
            disabled={formDisabled}
            aria-invalid={Boolean(fieldErrors.titleRequired || fieldErrors.titleTooLong)}
            onChange={(event) => patchForm({ title: event.target.value })}
          />
        </Field>
        <Field
          id="ipip-description"
          label={t("fields.description")}
          error={
            fieldErrors.descriptionTooLong
              ? t("errors.descriptionTooLong", { max: DESCRIPTION_MAX })
              : null
          }
        >
          <textarea
            id="ipip-description"
            className={TEXTAREA_CLASS}
            value={form.description}
            disabled={formDisabled}
            aria-invalid={Boolean(fieldErrors.descriptionTooLong)}
            onChange={(event) => patchForm({ description: event.target.value })}
          />
        </Field>
        {renderAiAssist("description", t("fields.description"))}
      </Section>

      <Section
        title={t("sections.instructions")}
        action={suggestButton("intro", t("ai.suggestIntro"))}
      >
        <Field id="ipip-intro" label={t("fields.intro")} hint={t("fields.introHint")}>
          <textarea
            id="ipip-intro"
            className={TEXTAREA_CLASS}
            value={form.intro}
            disabled={formDisabled}
            onChange={(event) => patchForm({ intro: event.target.value })}
          />
        </Field>
        {renderAiAssist("intro", t("fields.intro"))}
        <div className="flex flex-col gap-1.5">
          <p
            id="ipip-official-label"
            className="flex items-center gap-1.5 font-sans text-sm font-medium text-foreground"
          >
            <Lock className="size-3.5" aria-hidden />
            {t("fields.official")}
          </p>
          <div
            aria-labelledby="ipip-official-label"
            className="whitespace-pre-line rounded-md border border-border bg-muted/40 px-3 py-2 font-sans text-sm text-foreground"
            data-testid="ipip-official-instructions"
          >
            {official || t("fields.officialMissing")}
          </div>
        </div>
      </Section>

      <Section title={t("sections.config")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="ipip-duration"
            label={t("fields.duration")}
            hint={t("fields.durationHint", { min: minimumDuration })}
            error={
              fieldErrors.durationBelowMinimum
                ? t("errors.durationBelowMinimum", { min: minimumDuration })
                : fieldErrors.durationTooLong
                  ? t("errors.durationTooLong", { max: DURATION_MAX })
                  : null
            }
          >
            <input
              id="ipip-duration"
              type="number"
              inputMode="numeric"
              className={CONTROL_CLASS}
              min={minimumDuration}
              max={DURATION_MAX}
              value={form.hasNoTimeLimit ? "" : form.durationMinutes}
              disabled={formDisabled || form.hasNoTimeLimit}
              aria-invalid={Boolean(fieldErrors.durationBelowMinimum || fieldErrors.durationTooLong)}
              onChange={(event) =>
                patchForm({ durationMinutes: Number.parseInt(event.target.value, 10) || 0 })
              }
            />
          </Field>
          <Field
            id="ipip-attempts"
            label={t("fields.maxAttempts")}
            error={
              fieldErrors.attemptsInvalid
                ? t("errors.attemptsInvalid", { min: ATTEMPTS_MIN, max: ATTEMPTS_MAX })
                : null
            }
          >
            <input
              id="ipip-attempts"
              type="number"
              inputMode="numeric"
              className={CONTROL_CLASS}
              min={ATTEMPTS_MIN}
              max={ATTEMPTS_MAX}
              value={form.maxAttempts}
              disabled={formDisabled}
              aria-invalid={Boolean(fieldErrors.attemptsInvalid)}
              onChange={(event) =>
                patchForm({ maxAttempts: Number.parseInt(event.target.value, 10) || 0 })
              }
            />
          </Field>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-sans text-sm text-foreground">
          <input
            type="checkbox"
            className="size-4 accent-vo-purple"
            checked={form.hasNoTimeLimit}
            disabled={formDisabled}
            onChange={(event) => patchForm({ hasNoTimeLimit: event.target.checked })}
          />
          {t("fields.noTimeLimit")}
        </label>
      </Section>

      <Section title={t("sections.questions")}>
        <p className="font-sans text-sm text-muted-foreground">
          {t("questions.lead")} {t("questions.count", { count: questions.length })}
        </p>
        {questions.length === 0 ? (
          <p className="font-sans text-sm text-muted-foreground">{t("questions.empty")}</p>
        ) : (
          <ol className="flex flex-col gap-2" aria-label={t("sections.questions")}>
            {questions.map((question, index) => (
              <li
                key={question.id}
                className="flex gap-3 rounded-lg border border-border bg-background px-4 py-3"
              >
                <span className="font-sans text-sm font-semibold text-muted-foreground">
                  {index + 1}.
                </span>
                <span className="min-w-0 flex-1 font-sans text-sm text-foreground">
                  {question.prompt}
                </span>
                <span className="shrink-0 font-sans text-xs text-muted-foreground">
                  {tEval(`questionKind.${question.kind}`)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
        <Button variant="outline" className="min-h-11" disabled={isBusy} onClick={requestCancel}>
          {t("actions.cancel")}
        </Button>
        <Button
          variant="primary"
          className="min-h-11"
          loading={isSaving}
          disabled={isBusy || needsDraft}
          onClick={() => void handleSave()}
        >
          {isSaving
            ? t("actions.saving")
            : linkVacancyId && test.lifecycleStatus !== "published"
              ? t("actions.saveAndPublish")
              : t("actions.save")}
        </Button>
      </div>

      <ConfirmDialog
        isOpen={showDiscard}
        title={t("discard.title")}
        description={t("discard.description")}
        confirmLabel={t("discard.confirm")}
        cancelLabel={t("discard.cancel")}
        onConfirm={() => {
          setShowDiscard(false)
          router.push(detailHref)
        }}
        onClose={() => setShowDiscard(false)}
      />

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </div>
  )
}

function titleError(
  errors: IpipCopyFieldErrors,
  t: ReturnType<typeof useTranslations>,
): string | null {
  if (errors.titleRequired) return t("errors.titleRequired")
  if (errors.titleTooLong) return t("errors.titleTooLong", { max: TITLE_MAX })
  return null
}

function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="glass-card flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  hint?: string
  error?: string | null
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-sans text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {hint ? <p className="font-sans text-xs text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p role="alert" className="font-sans text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Pending AI text in soft gray; it turns into a regular field value once accepted. */
function SuggestionBlock({
  label,
  text,
  acceptLabel,
  discardLabel,
  regenerateLabel,
  regenerateOptions,
  isAccepting,
  isRegenerating,
  pendingOption,
  disabled,
  onAccept,
  onDiscard,
  onRegenerate,
}: {
  label: string
  text: string
  acceptLabel: string
  discardLabel: string
  regenerateLabel: string
  regenerateOptions: ReadonlyArray<{ option: RegenerateOption; label: string }>
  isAccepting: boolean
  isRegenerating: boolean
  pendingOption: RegenerateOption | null
  disabled: boolean
  onAccept: () => void
  onDiscard: () => void
  onRegenerate: (option: RegenerateOption) => void
}) {
  const optionsId = useId()
  // Stays open while regenerating so the chosen option shows its progress.
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3"
      data-testid="ipip-ai-suggestion"
      aria-busy={isRegenerating}
    >
      <p className="flex items-center gap-1.5 font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Sparkles className="size-3.5" aria-hidden />
        {label}
      </p>
      <p className="whitespace-pre-line font-sans text-sm text-muted-foreground">{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          className="min-h-11"
          loading={isAccepting}
          disabled={disabled}
          onClick={onAccept}
        >
          {acceptLabel}
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={disabled}
          aria-expanded={isMenuOpen}
          aria-controls={optionsId}
          onClick={() => setIsMenuOpen((open) => !open)}
        >
          <RefreshCw className="size-4" aria-hidden />
          {regenerateLabel}
          <ChevronDown
            className={`size-4 transition-transform motion-reduce:transition-none ${isMenuOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </Button>
        <Button variant="outline" className="min-h-11" disabled={disabled} onClick={onDiscard}>
          {discardLabel}
        </Button>
      </div>
      {isMenuOpen ? (
        <div
          id={optionsId}
          role="group"
          aria-label={regenerateLabel}
          className="flex flex-wrap gap-2 border-t border-dashed border-border pt-3"
        >
          {regenerateOptions.map(({ option, label: optionLabel }) => (
            <Button
              key={option}
              variant="outline"
              className="min-h-11"
              loading={pendingOption === option}
              disabled={disabled}
              onClick={() => onRegenerate(option)}
            >
              {optionLabel}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
