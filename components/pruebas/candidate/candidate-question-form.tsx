"use client"

import type { KeyboardEvent } from "react"
import { useTranslations } from "next-intl"

import type { CandidateSafeQuestion } from "@/lib/candidato/candidate-assessments"
import type { MockQuestion } from "@/lib/pruebas/types"
import { SHORT_TEXT_MAX } from "@/lib/pruebas/question-editor"

type CandidateQuestionFormProps = {
  /** Safe take payload or demo MockQuestion (keys never rendered). */
  question: CandidateSafeQuestion | MockQuestion
  value: unknown
  onChange: (value: unknown) => void
  disabled?: boolean
  /** Id(s) of the error message(s) that describe the answer controls (T2851 CA-9). */
  describedBy?: string
}

type ScalePoint = { id: string; label: string; value: unknown }

const CONTROL =
  "min-h-11 rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:opacity-50"

/** Id of the prompt element; the take pages move focus here when the question changes (T2851 CA-9). */
export function questionPromptId(questionId: string): string {
  return `q-prompt-${questionId}`
}

/**
 * Likert points come from the question's own options (T2851 CA-1); a question without options
 * (demo data) falls back to its own scaleMin..scaleMax, never to frontend constants.
 */
function likertPoints(question: CandidateSafeQuestion | MockQuestion): ScalePoint[] {
  if (question.kind !== "likert") return []
  const options = "options" in question ? question.options : undefined
  if (Array.isArray(options) && options.length > 0) {
    return options.map((o) => ({ id: o.id, label: o.label, value: o.value }))
  }
  const min = Math.ceil(question.scaleMin)
  const max = Math.floor(question.scaleMax)
  return Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => ({
    id: String(min + i),
    label: String(min + i),
    value: min + i,
  }))
}

/**
 * Interactive candidate question controls. Never shows correct answers or points.
 */
export function CandidateQuestionForm({
  question,
  value,
  onChange,
  disabled = false,
  describedBy,
}: CandidateQuestionFormProps) {
  const t = useTranslations("PruebasPortal.candidate.question")
  const tTake = useTranslations("AssessmentTake")

  const trueFalseOptions =
    question.kind === "true_false" && "options" in question && Array.isArray(question.options) && question.options.length > 0
      ? question.options.map((o) => ({ key: o.id, label: o.label, bool: o.value }))
      : [
          { key: "true", label: t("trueLabel"), bool: true },
          { key: "false", label: t("falseLabel"), bool: false },
        ]

  return (
    <div
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4"
      data-testid="candidate-question-form"
      data-kind={question.kind}
    >
      <p
        id={questionPromptId(question.id)}
        data-integrity-zone="question"
        tabIndex={-1}
        className="font-sans text-base font-medium text-foreground focus:outline-none"
      >
        {question.prompt}
      </p>

      {question.kind === "single_choice" ? (
        <div
          role="radiogroup"
          aria-label={t("optionsAria")}
          data-integrity-zone="question"
          aria-describedby={describedBy}
          className="flex flex-col gap-2"
        >
          {question.options.map((option) => {
            const checked = value === option.id
            return (
              <label
                key={option.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 font-sans text-sm ${
                  checked
                    ? "border-vo-purple bg-vo-purple/10 text-foreground"
                    : "border-border text-foreground"
                }`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  value={option.id}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onChange(option.id)}
                  className="size-4 border-border text-vo-purple focus:ring-vo-purple"
                />
                <span>{option.label}</span>
              </label>
            )
          })}
        </div>
      ) : null}

      {question.kind === "multiple_choice" ? (
        <div
          role="group"
          aria-label={t("optionsAria")}
          data-integrity-zone="question"
          aria-describedby={describedBy}
          className="flex flex-col gap-2"
        >
          {question.options.map((option) => {
            const selected = Array.isArray(value)
              ? (value as string[]).includes(option.id)
              : false
            return (
              <label
                key={option.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 font-sans text-sm ${
                  selected
                    ? "border-vo-purple bg-vo-purple/10 text-foreground"
                    : "border-border text-foreground"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={disabled}
                  onChange={() => {
                    const current = Array.isArray(value)
                      ? ([...value] as string[])
                      : []
                    if (selected) {
                      onChange(current.filter((id) => id !== option.id))
                    } else {
                      onChange([...current, option.id])
                    }
                  }}
                  className="size-4 rounded border-border text-vo-purple focus:ring-vo-purple"
                />
                <span>{option.label}</span>
              </label>
            )
          })}
        </div>
      ) : null}

      {question.kind === "true_false" ? (
        <div
          role="radiogroup"
          aria-label={t("trueFalseAria")}
          data-integrity-zone="question"
          aria-describedby={describedBy}
          className="flex flex-wrap gap-2"
        >
          {trueFalseOptions.map((option) => {
            const checked = value === option.bool
            return (
              <label
                key={option.key}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 font-sans text-sm ${
                  checked
                    ? "border-vo-purple bg-vo-purple/10"
                    : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name={`q-${question.id}`}
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onChange(option.bool)}
                  className="size-4 border-border text-vo-purple focus:ring-vo-purple"
                />
                {option.label}
              </label>
            )
          })}
        </div>
      ) : null}

      {question.kind === "likert" ? (
        <LikertScale
          name={`q-${question.id}`}
          points={likertPoints(question)}
          value={value}
          onChange={onChange}
          disabled={disabled}
          describedBy={describedBy}
          ariaLabel={tTake("likert.scaleAria")}
        />
      ) : null}

      {question.kind === "numeric" ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`numeric-${question.id}`}
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("numericLabel")}
          </label>
          <input
            id={`numeric-${question.id}`}
            type="number"
            data-integrity-zone="answer"
            disabled={disabled}
            aria-describedby={describedBy}
            className={`${CONTROL} w-full max-w-xs`}
            value={typeof value === "number" ? value : ""}
            onChange={(event) => {
              const next = event.target.value
              if (next === "") {
                onChange(undefined)
                return
              }
              const parsed = Number(next)
              onChange(Number.isFinite(parsed) ? parsed : undefined)
            }}
          />
        </div>
      ) : null}

      {question.kind === "short_text" ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`short-${question.id}`}
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("openLabel")}
          </label>
          <input
            id={`short-${question.id}`}
            type="text"
            data-integrity-zone="answer"
            maxLength={SHORT_TEXT_MAX}
            autoComplete="off"
            disabled={disabled}
            aria-describedby={[`short-${question.id}-count`, describedBy].filter(Boolean).join(" ")}
            className={`${CONTROL} w-full`}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value)}
          />
          <p
            id={`short-${question.id}-count`}
            className="self-end font-sans text-xs tabular-nums text-muted-foreground"
          >
            {t("shortTextCounter", {
              count: typeof value === "string" ? value.length : 0,
              max: SHORT_TEXT_MAX,
            })}
          </p>
        </div>
      ) : null}

      {question.kind === "open" ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`open-${question.id}`}
            className="font-sans text-sm font-medium text-foreground"
          >
            {t("openLabel")}
          </label>
          <textarea
            id={`open-${question.id}`}
            rows={4}
            data-integrity-zone="answer"
            disabled={disabled}
            aria-describedby={describedBy}
            className={`${CONTROL} w-full py-2`}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
      ) : null}
    </div>
  )
}

/**
 * Likert scale (T2851 CA-1): one native radio per option, named by its label. A row of points with
 * the end labels under it from 640 px (`sm`); a vertical list with every label below that.
 * Left/Right (and Up/Down) arrows move the choice.
 */
function LikertScale({
  name,
  points,
  value,
  onChange,
  disabled,
  describedBy,
  ariaLabel,
}: {
  name: string
  points: ScalePoint[]
  value: unknown
  onChange: (value: unknown) => void
  disabled: boolean
  describedBy?: string
  ariaLabel: string
}) {
  const selectedIndex = points.findIndex((p) => p.value === value)
  const selected = selectedIndex >= 0 ? points[selectedIndex] : null
  const first = points[0]
  const last = points[points.length - 1]

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || points.length === 0) return
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0
    if (step === 0) return
    event.preventDefault()
    const from = selectedIndex >= 0 ? selectedIndex : step > 0 ? -1 : points.length
    const next = Math.min(points.length - 1, Math.max(0, from + step))
    onChange(points[next].value)
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        onKeyDown={handleKeyDown}
        className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-1"
      >
        {points.map((point, index) => {
          const checked = index === selectedIndex
          return (
            <label
              key={point.id}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 font-sans text-sm transition-colors duration-150 motion-reduce:transition-none sm:size-11 sm:min-h-0 sm:shrink-0 sm:justify-center sm:rounded-full sm:p-0 ${
                checked
                  ? "border-vo-purple bg-vo-purple text-white"
                  : "border-border bg-background text-foreground hover:border-vo-purple/60"
              } has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-vo-purple has-[:focus-visible]:ring-offset-2`}
            >
              <input
                type="radio"
                name={name}
                aria-label={point.label}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(point.value)}
                className="size-4 border-border text-vo-purple focus:outline-none sm:sr-only"
              />
              <span className="sm:hidden">{point.label}</span>
              <span className="hidden font-medium tabular-nums sm:inline" aria-hidden>
                {index + 1}
              </span>
            </label>
          )
        })}
      </div>
      {first && last && points.length > 1 ? (
        <div className="hidden justify-between gap-4 font-sans text-xs text-muted-foreground sm:flex" aria-hidden>
          <span data-likert-end className="max-w-[45%]">{first.label}</span>
          <span data-likert-end className="max-w-[45%] text-right">{last.label}</span>
        </div>
      ) : null}
      {selected ? (
        <p className="hidden font-sans text-sm font-medium text-foreground sm:block" aria-hidden>
          <span data-likert-selected>{selected.label}</span>
        </p>
      ) : null}
    </div>
  )
}
