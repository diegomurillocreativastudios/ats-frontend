"use client"

import { useTranslations } from "next-intl"
import { AlertCircle, CheckCircle2, Info, Pencil } from "lucide-react"

import { DurationEstimateBanner } from "@/components/pruebas/shared/duration-estimate-banner"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import type {
  CompetencyDifficultyMix,
  WizardConfig,
  WizardSummary,
  WizardSummaryCompetency,
} from "@/lib/api/recruiter-assessment-wizard"
import type { AssessmentDurationEstimate } from "@/lib/pruebas/duration-estimate"
import type { WizardStepId } from "@/lib/pruebas/assessment-wizard"

export interface WizardSummaryStepProps {
  config: WizardConfig
  summary: WizardSummary | null
  summaryLoading: boolean
  summaryError: boolean
  durationEstimate?: AssessmentDurationEstimate | null
  busy: boolean
  onEdit: (step: WizardStepId) => void
  onRetrySummary: () => void
  onGenerate: () => void
}

function formatDifficultyMix(mix: CompetencyDifficultyMix | null): string {
  if (!mix) return "—"
  return `${mix.easyPercent}% / ${mix.mediumPercent}% / ${mix.hardPercent}%`
}

export function WizardSummaryStep({
  config,
  summary,
  summaryLoading,
  summaryError,
  durationEstimate,
  busy,
  onEdit,
  onRetrySummary,
  onGenerate,
}: WizardSummaryStepProps) {
  const t = useTranslations("PruebasPortal.wizard")

  if (summaryLoading && !summary) {
    return (
      <div>
        <h2 id="wizard-step-heading" className="font-display text-xl font-bold text-foreground">
          {t("summary.heading")}
        </h2>
        <p className="mt-1 mb-6 font-sans text-sm text-muted-foreground">{t("summary.lead")}</p>
        <LoadingSkeleton variant="card" rows={4} />
      </div>
    )
  }

  if (summaryError && !summary) {
    return (
      <div>
        <h2 id="wizard-step-heading" className="font-display text-xl font-bold text-foreground">
          {t("summary.heading")}
        </h2>
        <p className="mt-1 mb-6 font-sans text-sm text-muted-foreground">{t("summary.lead")}</p>
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 font-sans text-sm text-destructive">
          <p>{t("summary.loadError")}</p>
          <Button type="button" variant="outline" onClick={onRetrySummary} className="mt-3">
            {t("errors.retry")}
          </Button>
        </div>
      </div>
    )
  }

  const effectiveEstimate = summary?.durationEstimate ?? durationEstimate
  const name = summary?.name ?? config.context.name
  const roleTitle = summary?.roleTitle ?? config.context.roleTitle
  const area = summary?.area ?? config.context.area
  const seniority = summary?.seniority ?? config.context.seniority
  const language = summary?.language ?? config.context.language
  const questionCount = summary?.questionCount ?? config.configuration.questionCount ?? 0
  const difficulty = summary?.difficulty ?? config.configuration.difficulty
  const theoryPercent = summary?.theoryPercent ?? config.configuration.theoryPercent ?? 50
  const durationMinutes = summary?.durationMinutes ?? config.configuration.durationMinutes ?? 0
  const maxAttempts = summary?.maxAttempts ?? config.configuration.maxAttempts
  const validityDays = summary?.validityDays ?? config.configuration.validityDays
  const passingScorePercent = summary?.passingScorePercent ?? config.configuration.passingScorePercent
  const shuffleQuestions = summary?.shuffleQuestions ?? config.configuration.shuffleQuestions
  const allowedQuestionTypes = summary?.allowedQuestionTypes ?? config.configuration.allowedQuestionTypes
  const hasGenerationNotes = summary?.hasGenerationNotes ?? false
  const suggestions = summary?.suggestions ?? []

  const competencies: WizardSummaryCompetency[] =
    summary?.competencies ??
    config.configuration.competencies.map((item) => ({
      key: item.key,
      name: item.name,
      weight: item.weight,
      questionCount: 0,
      theoryCount: 0,
      difficultyMix: item.difficultyMix ?? null,
      difficultySource: item.difficultyMix ? "competency" : "global",
    }))

  return (
    <div className="space-y-6">
      <div>
        <h2 id="wizard-step-heading" className="font-display text-xl font-bold text-foreground">
          {t("summary.heading")}
        </h2>
        <p className="mt-1 font-sans text-sm text-muted-foreground">{t("summary.lead")}</p>
      </div>

      {/* Block 1: What the recruiter chose (explicitly separated from system suggestions) */}
      <section aria-labelledby="summary-chosen-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="size-4 text-[#256D35]" aria-hidden />
          <h3 id="summary-chosen-heading" className="font-sans text-xs font-semibold uppercase tracking-wider text-[#256D35]">
            {t("summary.chosenSection")}
          </h3>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <SummaryCard title={t("steps.context")} editLabel={t("summary.edit")} onEdit={() => onEdit("context")}>
            <p className="font-semibold text-foreground break-words">{name}</p>
            <p className="mt-1 break-words">
              {roleTitle}
              {seniority ? ` · ${t(`seniority.${seniority}`)}` : ""}
              {area ? ` · ${area}` : ""}
              {language ? ` · ${language.toUpperCase()}` : ""}
            </p>
          </SummaryCard>

          <SummaryCard title={t("steps.configuration")} editLabel={t("summary.edit")} onEdit={() => onEdit("configuration")}>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 tabular-nums">
              <div>
                <dt className="text-xs text-muted-foreground">{t("configuration.questionCount")}</dt>
                <dd className="font-semibold text-foreground">{questionCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("configuration.difficulty")}</dt>
                <dd className="font-semibold text-foreground">{difficulty ? t(`difficulty.${difficulty}`) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("configuration.theoryPercent")}</dt>
                <dd className="font-semibold text-foreground">
                  {t("configuration.theoryValue", { theory: theoryPercent, practice: 100 - theoryPercent })}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("configuration.durationMinutes")}</dt>
                <dd className="font-semibold text-foreground">{durationMinutes} min</dd>
              </div>
              {maxAttempts !== null ? (
                <div>
                  <dt className="text-xs text-muted-foreground">{t("configuration.maxAttempts")}</dt>
                  <dd className="font-medium text-foreground">{maxAttempts}</dd>
                </div>
              ) : null}
              {validityDays !== null ? (
                <div>
                  <dt className="text-xs text-muted-foreground">{t("configuration.validityDays")}</dt>
                  <dd className="font-medium text-foreground">{validityDays} d</dd>
                </div>
              ) : null}
              {passingScorePercent !== null ? (
                <div>
                  <dt className="text-xs text-muted-foreground">{t("configuration.passingScorePercent")}</dt>
                  <dd className="font-medium text-foreground">{passingScorePercent} %</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-muted-foreground">{t("summary.shuffleLabel")}</dt>
                <dd className="font-medium text-foreground">{shuffleQuestions ? t("summary.yes") : t("summary.no")}</dd>
              </div>
            </dl>

            {allowedQuestionTypes.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {allowedQuestionTypes.map((type) => (
                  <span key={type} className="rounded-md bg-[#E8F5E0] px-2 py-0.5 font-sans text-xs font-medium text-[#256D35]">
                    {t(`questionTypes.${type}`)}
                  </span>
                ))}
              </div>
            ) : null}

            {hasGenerationNotes ? (
              <p className="mt-3 flex items-center gap-1.5 font-sans text-xs text-muted-foreground">
                <Info className="size-3.5 shrink-0 text-[#256D35]" aria-hidden />
                {t("summary.hasGenerationNotes")}
              </p>
            ) : null}
          </SummaryCard>
        </div>

        {/* Competencies quota & effective difficulty table */}
        <div className="rounded-lg border border-border bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-sans text-sm font-semibold text-foreground">{t("summary.competenciesTitle")}</h4>
            <button
              type="button"
              onClick={() => onEdit("configuration")}
              className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#256D35] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            >
              <Pencil className="size-3" aria-hidden />
              {t("summary.edit")}
            </button>
          </div>

          {competencies.length === 0 ? (
            <p className="font-sans text-sm text-muted-foreground">{t("summary.noCompetenciesChosen")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left font-sans text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-2 pr-3">{t("summary.colCompetency")}</th>
                    <th className="pb-2 px-2 text-right">{t("summary.colWeight")}</th>
                    <th className="pb-2 px-2 text-right">{t("summary.colQuestions")}</th>
                    <th className="pb-2 px-2 text-right">{t("summary.colSplit")}</th>
                    <th className="pb-2 pl-2">{t("summary.colDifficulty")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 tabular-nums">
                  {competencies.map((item) => {
                    const practiceCount = Math.max(0, item.questionCount - item.theoryCount)
                    const isCustomMix = item.difficultySource === "competency"
                    return (
                      <tr key={item.key}>
                        <td className="py-2.5 pr-3 font-medium text-foreground">{item.name}</td>
                        <td className="py-2.5 px-2 text-right text-foreground">{item.weight} %</td>
                        <td className="py-2.5 px-2 text-right font-semibold text-foreground">{item.questionCount}</td>
                        <td className="py-2.5 px-2 text-right text-muted-foreground">
                          {item.theoryCount}T / {practiceCount}P
                        </td>
                        <td className="py-2.5 pl-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-foreground">{formatDifficultyMix(item.difficultyMix)}</span>
                            <span
                              className={
                                isCustomMix
                                  ? "rounded-full bg-[#E8F5E0] px-2 py-0.5 text-[11px] font-medium text-[#256D35]"
                                  : "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                              }
                            >
                              {isCustomMix ? t("summary.difficultyOwn") : t("summary.difficultyGlobal")}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {effectiveEstimate ? (
            <div className="mt-4">
              <DurationEstimateBanner estimate={effectiveEstimate} compact />
            </div>
          ) : null}
        </div>
      </section>

      {/* Block 2: System suggestions (strictly separated from chosen config) */}
      {suggestions.length > 0 ? (
        <section
          aria-labelledby="summary-suggestions-heading"
          className="rounded-lg border border-amber-200 bg-amber-50/50 p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 text-amber-700" aria-hidden />
              <h3 id="summary-suggestions-heading" className="font-sans text-sm font-semibold text-amber-950">
                {t("summary.suggestionsSection")}
              </h3>
            </div>
            <span className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 font-sans text-[11px] font-medium text-amber-900">
              {t("summary.suggestionsSourceSystem")}
            </span>
          </div>

          <ul className="space-y-2">
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.code}-${suggestion.value ?? index}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-200/80 bg-white px-3 py-2.5 font-sans text-sm text-foreground"
              >
                <span className="min-w-0 flex-1 break-words">{suggestion.message}</span>
                {suggestion.field.startsWith("configuration") ? (
                  <button
                    type="button"
                    onClick={() => onEdit("configuration")}
                    className="shrink-0 font-medium text-[#256D35] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                  >
                    {t("summary.editConfiguration")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <Button onClick={onGenerate} loading={busy} disabled={busy || summaryLoading || summaryError}>
          {t("summary.generate")}
        </Button>
        {busy ? (
          <p className="font-sans text-sm text-muted-foreground" aria-live="polite">
            {t("summary.generating")}
          </p>
        ) : null}
      </div>
    </div>
  )
}

function SummaryCard({
  title,
  editLabel,
  onEdit,
  children,
}: {
  title: string
  editLabel: string
  onEdit: () => void
  children: React.ReactNode
}) {
  return (
    <section className="rounded-lg border border-border bg-white p-4 font-sans text-sm text-muted-foreground">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="font-semibold text-foreground">{title}</h4>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#256D35] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
        >
          <Pencil className="size-3" aria-hidden />
          {editLabel}
          <span className="sr-only"> {title}</span>
        </button>
      </div>
      {children}
    </section>
  )
}
