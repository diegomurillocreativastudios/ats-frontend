"use client"

import { useRef, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react"

import { QuestionCandidatePreview } from "@/components/pruebas/questions/question-candidate-preview"
import { Button } from "@/components/ui/Button"
import {
  addOption,
  moveOption,
  PROMPT_MAX,
  readChoiceDraft,
  removeOption,
  switchQuestionKind,
  type ChoiceDraft,
  type QuestionFieldErrors,
} from "@/lib/pruebas/question-editor"
import type { MockQuestion, QuestionKind } from "@/lib/pruebas/types"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const TEXTAREA_CLASS =
  "w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

export function QuestionFormFields({
  form,
  fieldErrors,
  kinds,
  onChange,
  actions,
}: {
  form: MockQuestion
  fieldErrors: QuestionFieldErrors
  kinds: readonly QuestionKind[]
  onChange: (next: MockQuestion) => void
  actions?: ReactNode
}) {
  const t = useTranslations("PruebasPortal.questionsBank")
  const choiceDraftRef = useRef<ChoiceDraft | null>(null)

  const errorMessage = (key: keyof QuestionFieldErrors): string =>
    t(`validation.${key}`)

  const setKind = (kind: QuestionKind) => {
    if (!kinds.includes(kind)) return
    const fromCurrent = readChoiceDraft(form)
    if (fromCurrent) choiceDraftRef.current = fromCurrent
    onChange(switchQuestionKind(form, kind, choiceDraftRef.current))
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 md:p-6">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="question-kind"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.kind")}
          </label>
          <select
            id="question-kind"
            className={CONTROL_CLASS}
            value={form.kind}
            onChange={(event) => setKind(event.target.value as QuestionKind)}
          >
            {kinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(`kind.${kind}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="question-prompt"
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("fields.prompt")}
          </label>
          <textarea
            id="question-prompt"
            className={TEXTAREA_CLASS}
            rows={3}
            maxLength={PROMPT_MAX + 50}
            value={form.prompt}
            onChange={(event) =>
              onChange({ ...form, prompt: event.target.value })
            }
            aria-invalid={Boolean(
              fieldErrors.promptRequired || fieldErrors.promptTooLong,
            )}
            aria-describedby={
              fieldErrors.promptRequired || fieldErrors.promptTooLong
                ? "question-prompt-error"
                : undefined
            }
          />
          {fieldErrors.promptRequired ? (
            <p
              id="question-prompt-error"
              className="font-sans text-sm text-destructive"
              role="alert"
            >
              {errorMessage("promptRequired")}
            </p>
          ) : null}
          {fieldErrors.promptTooLong ? (
            <p
              id="question-prompt-error"
              className="font-sans text-sm text-destructive"
              role="alert"
            >
              {errorMessage("promptTooLong")}
            </p>
          ) : null}
        </div>

        {form.kind === "single_choice" || form.kind === "multiple_choice" ? (
          <OptionsEditor
            form={form}
            fieldErrors={fieldErrors}
            onChange={onChange}
            t={t}
          />
        ) : null}

        {form.kind === "true_false" ? (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="font-sans text-sm font-medium text-foreground">
                {t("fields.correctAnswer")}
              </legend>
              <div className="flex flex-wrap gap-3">
                <label className="inline-flex min-h-11 items-center gap-2 font-sans text-sm">
                  <input
                    type="radio"
                    name="tf-correct"
                    checked={form.correct === true}
                    onChange={() => onChange({ ...form, correct: true })}
                  />
                  {t("fields.true")}
                </label>
                <label className="inline-flex min-h-11 items-center gap-2 font-sans text-sm">
                  <input
                    type="radio"
                    name="tf-correct"
                    checked={form.correct === false}
                    onChange={() => onChange({ ...form, correct: false })}
                  />
                  {t("fields.false")}
                </label>
              </div>
            </fieldset>
            <PointsField
              id="tf-points"
              value={form.points}
              hasError={Boolean(fieldErrors.pointsRange)}
              label={t("fields.points")}
              error={errorMessage("pointsRange")}
              onChange={(points) => onChange({ ...form, points })}
            />
          </>
        ) : null}

        {form.kind === "likert" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="likert-dimension"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("fields.dimension")}
              </label>
              <input
                id="likert-dimension"
                className={CONTROL_CLASS}
                value={form.dimension}
                onChange={(event) =>
                  onChange({ ...form, dimension: event.target.value })
                }
                aria-invalid={Boolean(fieldErrors.dimensionRequired)}
              />
              {fieldErrors.dimensionRequired ? (
                <p className="font-sans text-sm text-destructive" role="alert">
                  {errorMessage("dimensionRequired")}
                </p>
              ) : null}
            </div>
            <label className="inline-flex min-h-11 items-center gap-2 font-sans text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.reversed}
                onChange={(event) =>
                  onChange({ ...form, reversed: event.target.checked })
                }
              />
              {t("fields.reversed")}
            </label>
            <p className="font-sans text-sm text-muted-foreground">
              {t("hints.likertScale")}
            </p>
          </>
        ) : null}

        {form.kind === "numeric" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="numeric-expected"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("fields.expected")}
              </label>
              <input
                id="numeric-expected"
                type="number"
                className={CONTROL_CLASS}
                value={form.expected}
                onChange={(event) =>
                  onChange({ ...form, expected: Number(event.target.value) })
                }
                aria-invalid={Boolean(fieldErrors.expectedRequired)}
              />
              {fieldErrors.expectedRequired ? (
                <p className="font-sans text-sm text-destructive" role="alert">
                  {errorMessage("expectedRequired")}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="numeric-tolerance"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("fields.tolerance")}
              </label>
              <input
                id="numeric-tolerance"
                type="number"
                min={0}
                className={CONTROL_CLASS}
                value={form.tolerance}
                onChange={(event) =>
                  onChange({ ...form, tolerance: Number(event.target.value) })
                }
                aria-invalid={Boolean(fieldErrors.toleranceRange)}
              />
              {fieldErrors.toleranceRange ? (
                <p className="font-sans text-sm text-destructive" role="alert">
                  {errorMessage("toleranceRange")}
                </p>
              ) : null}
              <p className="font-sans text-sm text-muted-foreground">
                {t("hints.numericDemo")}
              </p>
            </div>
            <PointsField
              id="numeric-points"
              value={form.points}
              hasError={Boolean(fieldErrors.pointsRange)}
              label={t("fields.points")}
              error={errorMessage("pointsRange")}
              onChange={(points) => onChange({ ...form, points })}
            />
          </>
        ) : null}

        {form.kind === "open" ? (
          <>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="open-rubric"
                className="font-sans text-sm font-medium text-foreground"
              >
                {t("fields.rubric")}
              </label>
              <textarea
                id="open-rubric"
                className={TEXTAREA_CLASS}
                rows={3}
                value={form.rubric}
                onChange={(event) =>
                  onChange({ ...form, rubric: event.target.value })
                }
                aria-invalid={Boolean(fieldErrors.rubricRequired)}
              />
              {fieldErrors.rubricRequired ? (
                <p className="font-sans text-sm text-destructive" role="alert">
                  {errorMessage("rubricRequired")}
                </p>
              ) : null}
              <p className="font-sans text-sm text-muted-foreground">
                {t("hints.openReview")}
              </p>
            </div>
            <PointsField
              id="open-max-points"
              value={form.maxPoints}
              hasError={Boolean(fieldErrors.pointsRange)}
              label={t("fields.maxPoints")}
              error={errorMessage("pointsRange")}
              onChange={(maxPoints) => onChange({ ...form, maxPoints })}
            />
          </>
        ) : null}

        {form.kind === "short_text" ? (
          <>
            <fieldset className="flex flex-col gap-2" aria-describedby="short-text-hint">
              <legend className="mb-1 font-sans text-sm font-medium text-foreground">
                {t("fields.acceptedAnswers")}
              </legend>
              {form.acceptedAnswers.map((answer, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    className={CONTROL_CLASS}
                    value={answer}
                    maxLength={200}
                    aria-label={t("fields.acceptedAnswer", { index: index + 1 })}
                    aria-invalid={Boolean(fieldErrors.acceptedAnswersRequired)}
                    onChange={(event) =>
                      onChange({
                        ...form,
                        acceptedAnswers: form.acceptedAnswers.map((item, i) => (i === index ? event.target.value : item)),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="inline-flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                    aria-label={t("fields.removeAcceptedAnswer", { index: index + 1 })}
                    onClick={() =>
                      onChange({ ...form, acceptedAnswers: form.acceptedAnswers.filter((_, i) => i !== index) })
                    }
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="inline-flex w-fit items-center gap-1.5 rounded-md font-sans text-sm font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                onClick={() => onChange({ ...form, acceptedAnswers: [...form.acceptedAnswers, ""] })}
              >
                <Plus className="size-4" aria-hidden />
                {t("fields.addAcceptedAnswer")}
              </button>
              {fieldErrors.acceptedAnswersRequired ? (
                <p className="font-sans text-sm text-destructive" role="alert">
                  {errorMessage("acceptedAnswersRequired")}
                </p>
              ) : null}
              <p id="short-text-hint" className="font-sans text-sm text-muted-foreground">
                {t("hints.shortTextScoring")}
              </p>
            </fieldset>
            <PointsField
              id="short-text-points"
              value={form.points}
              hasError={Boolean(fieldErrors.pointsRange)}
              label={t("fields.points")}
              error={errorMessage("pointsRange")}
              onChange={(points) => onChange({ ...form, points })}
            />
          </>
        ) : null}

        {form.kind === "single_choice" || form.kind === "multiple_choice" ? (
          <>
            {form.kind === "multiple_choice" ? (
              <p className="font-sans text-sm text-muted-foreground">
                {t("hints.multipleChoiceScoring")}
              </p>
            ) : null}
            <PointsField
              id="choice-points"
              value={form.points}
              hasError={Boolean(fieldErrors.pointsRange)}
              label={t("fields.points")}
              error={errorMessage("pointsRange")}
              onChange={(points) => onChange({ ...form, points })}
            />
          </>
        ) : null}

        {actions}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-semibold text-foreground">
          {t("preview.title")}
        </h2>
        <QuestionCandidatePreview question={form} />
      </div>
    </div>
  )
}

function PointsField({
  id,
  value,
  label,
  hasError,
  error,
  onChange,
}: {
  id: string
  value: number
  label: string
  hasError: boolean
  error: string
  onChange: (value: number) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-sans text-sm font-medium text-foreground">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={1}
        max={100}
        className={CONTROL_CLASS}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-invalid={hasError}
      />
      {hasError ? (
        <p className="font-sans text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function OptionsEditor({
  form,
  fieldErrors,
  onChange,
  t,
}: {
  form: Extract<MockQuestion, { kind: "single_choice" | "multiple_choice" }>
  fieldErrors: QuestionFieldErrors
  onChange: (next: MockQuestion) => void
  t: ReturnType<typeof useTranslations>
}) {
  const isMultiple = form.kind === "multiple_choice"

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-sm font-medium text-foreground">
          {t("fields.options")}
        </h3>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() =>
            onChange({
              ...form,
              options: addOption(form.options, form.id),
            })
          }
        >
          <Plus className="size-4" aria-hidden />
          {t("fields.addOption")}
        </Button>
      </div>
      {fieldErrors.optionsMin ? (
        <p className="font-sans text-sm text-destructive" role="alert">
          {t("validation.optionsMin")}
        </p>
      ) : null}
      {fieldErrors.optionLabelRequired ? (
        <p className="font-sans text-sm text-destructive" role="alert">
          {t("validation.optionLabelRequired")}
        </p>
      ) : null}
      {fieldErrors.correctOptionRequired || fieldErrors.correctOptionsRequired ? (
        <p className="font-sans text-sm text-destructive" role="alert">
          {t(
            fieldErrors.correctOptionsRequired
              ? "validation.correctOptionsRequired"
              : "validation.correctOptionRequired",
          )}
        </p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {form.options.map((option, index) => (
          <li
            key={option.id}
            className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center"
          >
            <label className="inline-flex min-h-11 items-center gap-2 font-sans text-sm">
              <input
                type={isMultiple ? "checkbox" : "radio"}
                name={isMultiple ? undefined : "correct-option"}
                checked={
                  isMultiple
                    ? form.correctOptionIds.includes(option.id)
                    : form.correctOptionId === option.id
                }
                onChange={() => {
                  if (isMultiple) {
                    const next = form.correctOptionIds.includes(option.id)
                      ? form.correctOptionIds.filter((id) => id !== option.id)
                      : [...form.correctOptionIds, option.id]
                    onChange({ ...form, correctOptionIds: next })
                  } else {
                    onChange({ ...form, correctOptionId: option.id })
                  }
                }}
                aria-label={t("fields.markCorrect", { index: index + 1 })}
              />
              <span className="sr-only sm:not-sr-only sm:text-muted-foreground">
                {t("fields.correct")}
              </span>
            </label>
            <input
              className={`${CONTROL_CLASS} flex-1`}
              value={option.label}
              placeholder={t("fields.optionPlaceholder", { index: index + 1 })}
              onChange={(event) => {
                const options = form.options.map((item) =>
                  item.id === option.id
                    ? { ...item, label: event.target.value }
                    : item,
                )
                onChange({ ...form, options })
              }}
              aria-label={t("fields.optionLabel", { index: index + 1 })}
            />
            <div className="flex gap-1">
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-md border border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                aria-label={t("fields.moveUp", { index: index + 1 })}
                disabled={index === 0}
                onClick={() =>
                  onChange({
                    ...form,
                    options: moveOption(form.options, index, -1),
                  })
                }
              >
                <ChevronUp className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-md border border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                aria-label={t("fields.moveDown", { index: index + 1 })}
                disabled={index === form.options.length - 1}
                onClick={() =>
                  onChange({
                    ...form,
                    options: moveOption(form.options, index, 1),
                  })
                }
              >
                <ChevronDown className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-md border border-border hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:opacity-50"
                aria-label={t("fields.removeOption", { index: index + 1 })}
                disabled={form.options.length <= 2}
                onClick={() => {
                  const options = removeOption(form.options, option.id)
                  if (isMultiple) {
                    onChange({
                      ...form,
                      options,
                      correctOptionIds: form.correctOptionIds.filter((id) =>
                        options.some((item) => item.id === id),
                      ),
                    })
                  } else {
                    const correctStillExists = options.some(
                      (item) => item.id === form.correctOptionId,
                    )
                    onChange({
                      ...form,
                      options,
                      correctOptionId: correctStillExists
                        ? form.correctOptionId
                        : (options[0]?.id ?? ""),
                    })
                  }
                }}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
