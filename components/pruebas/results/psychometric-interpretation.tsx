"use client"

import { ProfileFitView } from "@/components/pruebas/results/psychometric-profile-fit"
import { useEffect, useState } from "react"
import { useLocale, useTranslations } from "next-intl"

import {
  classifyAiSummaryError,
  generateAssignmentAiSummary,
  type AiSummaryErrorKind,
  type AssignmentResultSession,
  type PsychometricAiSummary,
  type PsychometricAlignmentPoint,
  type PsychometricScale,
  type PsychometricValidityFlag,
} from "@/lib/api/recruiter-assessments-results"

export interface PsychometricInterpretationProps {
  assignmentId: string
  session: AssignmentResultSession
  /** Only the latest submitted attempt can generate / regenerate the summary. */
  canGenerateSummary: boolean
  onSummaryChange: (sessionId: string, summary: PsychometricAiSummary) => void
}

const BUTTON_PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-vo-purple bg-vo-purple px-4 font-sans text-sm font-medium text-white shadow-sm hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
const BUTTON_SECONDARY =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const KNOWN_FLAG_CODES = [
  "same_answers",
  "long_string",
  "too_fast",
  "inconsistent",
  "incomplete",
]

function formatPercent(value: number): string {
  return String(Math.round(value * 10) / 10)
}

function ScaleBar({ percent }: { percent: number }) {
  const width = Math.min(100, Math.max(0, percent))
  return (
    <div
      className="relative h-2.5 w-full rounded-full bg-slate-200"
      data-testid="psychometric-bar"
    >
      {/* Same dark green for every level (brand standard): the color never says good or bad. */}
      <div
        className="h-full rounded-full bg-[var(--color-green-dark)]"
        style={{ width: `${width}%` }}
      />
      <span className="absolute inset-y-0 left-[40%] w-px bg-white/80" />
      <span className="absolute inset-y-0 left-[60%] w-px bg-white/80" />
    </div>
  )
}

function ScaleRow({
  scale,
  isFacet,
}: {
  scale: PsychometricScale
  isFacet: boolean
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  const [isOpen, setIsOpen] = useState(false)
  const hasFacets = scale.facets.length > 0
  const facetsId = `facets-${scale.key}`
  const Heading = isFacet ? "h6" : "h5"

  return (
    <li
      className="flex flex-col gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 shadow-sm"
      data-testid={isFacet ? "psychometric-facet" : "psychometric-trait"}
      data-scale-key={scale.key}
    >
      <div className="flex items-center justify-between gap-3">
        <Heading className="min-w-0 font-sans text-sm font-semibold text-foreground">
          {scale.displayName}
        </Heading>
        <div className="flex shrink-0 items-center gap-3">
          <span
            className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 font-sans text-xs font-medium text-slate-800"
            data-level={scale.level}
          >
            {t(`levels.${scale.level}`)}
          </span>
          <span
            className="min-w-[3.5rem] text-right font-sans text-base font-bold text-foreground"
            title={t("percentTooltip")}
          >
            {formatPercent(scale.percent)} %
          </span>
        </div>
      </div>
      <ScaleBar percent={scale.percent} />
      {scale.text ? (
        <p className="font-sans text-sm text-muted-foreground">{scale.text}</p>
      ) : null}
      {hasFacets ? (
        <>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={facetsId}
            onClick={() => setIsOpen((open) => !open)}
            className="inline-flex min-h-11 w-fit items-center gap-1 font-sans text-sm font-medium text-slate-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className={`h-4 w-4 transition-transform ${isOpen ? "rotate-90" : ""}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 4l6 6-6 6" />
            </svg>
            {t("viewFacets", { count: scale.facets.length })}
          </button>
          {isOpen ? (
            <ul id={facetsId} className="flex flex-col gap-2 pl-3">
              {scale.facets.map((facet) => (
                <ScaleRow key={facet.key} scale={facet} isFacet />
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </li>
  )
}

function flagMessage(
  flag: PsychometricValidityFlag,
  t: ReturnType<typeof useTranslations>,
): string {
  if (!KNOWN_FLAG_CODES.includes(flag.code)) return t("flags.unknown")
  switch (flag.code) {
    case "same_answers":
    case "inconsistent":
      return t(`flags.${flag.code}`, { value: Math.round(flag.value * 100) })
    case "long_string":
      return t("flags.long_string", { value: Math.round(flag.value) })
    case "too_fast":
      return t("flags.too_fast", {
        value: flag.value.toFixed(1),
        threshold: flag.threshold,
      })
    default:
      return t("flags.incomplete", {
        value: Math.round(flag.value),
        threshold: Math.round(flag.threshold),
      })
  }
}

function ValidityNotice({
  session,
}: {
  session: AssignmentResultSession
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  const validity = session.interpretation?.validity
  if (!validity) return null

  if (validity.status === "reliable") {
    return (
      <p
        className="inline-flex w-fit items-center rounded-full border border-slate-300 bg-slate-100 px-3 py-1 font-sans text-xs font-medium text-slate-800"
        data-testid="psychometric-validity"
        data-status="reliable"
      >
        {t("validity.reliable")}
      </p>
    )
  }

  const isCaution = validity.status === "caution"
  return (
    <div
      role="status"
      className={`flex flex-col gap-2 rounded-lg border p-4 ${
        isCaution
          ? "border-orange-300 bg-orange-50 text-orange-950"
          : "border-slate-300 bg-slate-50 text-slate-800"
      }`}
      data-testid="psychometric-validity"
      data-status={validity.status}
    >
      <p className="font-sans text-sm font-semibold">
        {isCaution ? t("validity.cautionTitle") : t("validity.incompleteTitle")}
      </p>
      {validity.flags.length > 0 ? (
        <ul className="list-disc pl-5 font-sans text-sm">
          {validity.flags.map((flag, index) => (
            <li key={`${flag.code}-${index}`}>{flagMessage(flag, t)}</li>
          ))}
        </ul>
      ) : null}
      {isCaution ? (
        <p className="font-sans text-xs">{t("validity.cautionNote")}</p>
      ) : null}
    </div>
  )
}

function AlignmentIcon({ kind }: { kind: "strength" | "explore" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="mt-0.5 h-4 w-4 shrink-0 text-slate-600"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "strength" ? (
        <path d="M4 10.5l4 4 8-9" />
      ) : (
        <>
          <circle cx="9" cy="9" r="5" />
          <path d="M13 13l4 4" />
        </>
      )}
    </svg>
  )
}

export function AlignmentGroup({
  title,
  kind,
  points,
}: {
  title: string
  kind: "strength" | "explore"
  points: PsychometricAlignmentPoint[]
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  if (points.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <h5 className="font-sans text-sm font-semibold text-foreground">
        {title}
      </h5>
      <ul className="flex flex-col gap-2">
        {points.map((point) => (
          <li key={`${point.kind}-${point.scaleKey}`} className="flex gap-2">
            <AlignmentIcon kind={kind} />
            <div className="flex flex-col">
              <p className="font-sans text-sm font-medium text-foreground">
                {point.displayName} · {formatPercent(point.percent)} % ·{" "}
                {t(`levels.${point.level}`)}
              </p>
              <p className="font-sans text-sm text-muted-foreground">
                {point.text}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function GeneratingProgress() {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    const handle = setInterval(() => setElapsed((value) => value + 1), 1000)
    return () => clearInterval(handle)
  }, [])

  const isSlow = elapsed >= GENERATING_SLOW_SECONDS
  const messageKey = isSlow
    ? "summary.generatingSlow"
    : elapsed >= GENERATING_WRITING_SECONDS
      ? "summary.generatingWriting"
      : elapsed >= GENERATING_ANALYZING_SECONDS
        ? "summary.generatingAnalyzing"
        : "summary.generating"

  return (
    <div
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${isSlow ? "border-orange-300 bg-orange-50" : "border-slate-300 bg-slate-50"}`}
    >
      <span
        aria-hidden
        className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-vo-purple border-t-transparent motion-reduce:animate-none"
      />
      <p
        role="status"
        data-testid="psychometric-generating-message"
        className={`font-sans text-sm font-medium ${isSlow ? "text-orange-950" : "text-foreground"}`}
      >
        {t(messageKey)}
      </p>
    </div>
  )
}

const GENERATING_ANALYZING_SECONDS = 4
const GENERATING_WRITING_SECONDS = 9
const GENERATING_SLOW_SECONDS = 20

function AiSummaryView({
  summary,
  isBusy,
  canGenerate,
  onRegenerate,
}: {
  summary: PsychometricAiSummary
  isBusy: boolean
  canGenerate: boolean
  onRegenerate: () => void
}) {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  const locale = useLocale()
  const tFit = useTranslations("PsychometricProfile.fit")
  const [isConfirming, setIsConfirming] = useState(false)
  const paragraphs = summary.overview
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
  const generatedAt = new Date(summary.generatedAtUtc)
  const hasDate = !Number.isNaN(generatedAt.getTime())

  return (
    <div className="flex flex-col gap-4" data-testid="psychometric-summary">
      {summary.profileOutdated ? (
        <p
          role="status"
          data-testid="psychometric-summary-outdated"
          className="rounded-lg border border-slate-300 bg-slate-100 p-3 font-sans text-sm text-foreground"
        >
          {tFit("outdatedSummary")}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        <h5 className="font-sans text-sm font-semibold text-foreground">
          {t("summary.overview")}
        </h5>
        {paragraphs.map((paragraph, index) => (
          <p key={index} className="font-sans text-sm text-foreground">
            {paragraph}
          </p>
        ))}
      </div>
      <AlignmentGroup
        title={t("summary.strengths")}
        kind="strength"
        points={summary.alignment.filter((p) => p.kind === "strength")}
      />
      <AlignmentGroup
        title={t("summary.explore")}
        kind="explore"
        points={summary.alignment.filter((p) => p.kind === "explore")}
      />
      {summary.interviewQuestions.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h5 className="font-sans text-sm font-semibold text-foreground">
            {t("summary.questions")}
          </h5>
          <ol className="list-decimal pl-5 font-sans text-sm text-foreground">
            {summary.interviewQuestions.map((question, index) => (
              <li key={index}>{question}</li>
            ))}
          </ol>
        </div>
      ) : null}
      {summary.validityNote ? (
        <div
          className="rounded-lg border border-orange-300 bg-orange-50 p-3"
          data-testid="psychometric-validity-note"
        >
          <p className="font-sans text-sm font-semibold text-orange-950">
            {t("summary.validityNote")}
          </p>
          <p className="font-sans text-sm text-orange-950">
            {summary.validityNote}
          </p>
        </div>
      ) : null}
      {summary.integrityNote ? (
        <div
          className="rounded-lg border border-border bg-muted/40 p-3"
          data-testid="psychometric-integrity-note"
        >
          <p className="font-sans text-sm font-semibold text-foreground">
            {t("summary.integrityNote")}
          </p>
          <p className="whitespace-pre-line font-sans text-sm text-foreground">
            {summary.integrityNote}
          </p>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <p className="font-sans text-xs text-muted-foreground">
          {t("summary.footer")}
        </p>
        {hasDate ? (
          <p className="font-sans text-xs text-muted-foreground">
            {t("summary.generatedAt", {
              date: new Intl.DateTimeFormat(locale, {
                dateStyle: "short",
                timeStyle: "short",
              }).format(generatedAt),
            })}
          </p>
        ) : null}
      </div>
      {canGenerate ? (
        isConfirming ? (
          <div
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
            data-testid="psychometric-regenerate-confirm"
          >
            <p className="font-sans text-sm text-foreground">
              {t("summary.regenerateConfirm")}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setIsConfirming(false)
                  onRegenerate()
                }}
                className={BUTTON_PRIMARY}
              >
                {t("summary.confirm")}
              </button>
              <button
                type="button"
                onClick={() => setIsConfirming(false)}
                className={BUTTON_SECONDARY}
              >
                {t("summary.cancel")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setIsConfirming(true)}
            className={`${BUTTON_SECONDARY} w-fit`}
            data-testid="psychometric-regenerate"
          >
            {t("summary.regenerate")}
          </button>
        )
      ) : null}
    </div>
  )
}

export function PsychometricInterpretation({
  assignmentId,
  session,
  canGenerateSummary,
  onSummaryChange,
}: PsychometricInterpretationProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.interpretation")
  const [isGenerating, setIsGenerating] = useState(false)
  const [errorKind, setErrorKind] = useState<AiSummaryErrorKind | null>(null)
  const interpretation = session.interpretation
  if (!interpretation) return null

  const canUseAi =
    canGenerateSummary && interpretation.validity.status !== "incomplete"
  const summary = session.aiSummary

  async function handleGenerate() {
    setIsGenerating(true)
    setErrorKind(null)
    try {
      onSummaryChange(
        session.sessionId,
        await generateAssignmentAiSummary(assignmentId),
      )
    } catch (error) {
      // The previous summary (if any) stays on screen.
      setErrorKind(classifyAiSummaryError(error))
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <div
      className="flex flex-col gap-4"
      data-testid="psychometric-interpretation"
    >
      <ValidityNotice session={session} />
      {interpretation.traits.length > 0 ? (
        <div className="flex flex-col gap-3">
          <h4 className="font-sans text-sm font-semibold text-foreground">
            {t("traitsTitle")}
          </h4>
          <ul className="flex flex-col gap-3">
            {interpretation.traits.map((trait) => (
              <ScaleRow key={trait.key} scale={trait} isFacet={false} />
            ))}
          </ul>
        </div>
      ) : null}
      {session.profileFit ? <ProfileFitView fit={session.profileFit} /> : null}
      {interpretation.validity.status !== "incomplete" &&
      (summary || canUseAi) ? (
        <section
          className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm"
          data-testid="psychometric-ai-section"
          aria-live="polite"
        >
          <h4 className="font-sans text-sm font-semibold text-foreground">
            {t("summary.title")}
          </h4>
          {isGenerating ? (
            <div
              className="flex flex-col gap-2"
              aria-busy="true"
              data-testid="psychometric-generating"
            >
              <GeneratingProgress />
              <div className="h-3 w-full animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
              <div className="h-3 w-5/6 animate-pulse rounded bg-slate-200 motion-reduce:animate-none" />
            </div>
          ) : null}
          {summary && !isGenerating ? (
            <AiSummaryView
              summary={summary}
              isBusy={isGenerating}
              canGenerate={canUseAi}
              onRegenerate={() => void handleGenerate()}
            />
          ) : !isGenerating ? (
            <div className="flex flex-col items-start gap-3">
              <p className="font-sans text-sm text-muted-foreground">
                {t("summary.empty")}
              </p>
              {errorKind === "ai_failed" ? null : (
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  className={BUTTON_PRIMARY}
                  data-testid="psychometric-generate"
                >
                  {t("summary.generate")}
                </button>
              )}
            </div>
          ) : null}
          {errorKind ? (
            <div role="alert" className="flex flex-col items-start gap-2">
              <p className="font-sans text-sm text-red-700">
                {t(`summary.errors.${errorKind}`)}
              </p>
              {errorKind === "ai_failed" ? (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void handleGenerate()}
                  className={BUTTON_SECONDARY}
                  data-testid="psychometric-retry"
                >
                  {t("summary.retry")}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
