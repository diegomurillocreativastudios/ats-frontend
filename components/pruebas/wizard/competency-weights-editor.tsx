"use client"

import { Plus, Scale, X } from "lucide-react"
import { useTranslations } from "next-intl"

import type { WizardCompetency } from "@/lib/api/recruiter-assessment-wizard"
import { evenPercents, normalizePercents, questionsPerWeight, rebalancePercents } from "@/lib/pruebas/assessment-wizard"

interface CompetencyWeightsEditorProps {
  competencies: readonly WizardCompetency[]
  questionCount: number | null | undefined
  suggestedKeys: ReadonlySet<string>
  error?: string
  onChange: (competencies: WizardCompetency[]) => void
}

const SHADES = ["bg-emerald-700", "bg-emerald-500", "bg-emerald-300", "bg-emerald-800", "bg-emerald-600", "bg-emerald-400"]

function slug(name: string, index: number) {
  const key = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
  return key || `competencia-${index + 1}`
}

/**
 * Competencias con un slider de peso cada una. Mover un slider reparte la diferencia entre las demás,
 * así el total siempre es 100 % y nadie tiene que sumar a mano.
 */
export function CompetencyWeightsEditor({ competencies, questionCount, suggestedKeys, error, onChange }: CompetencyWeightsEditorProps) {
  const t = useTranslations("PruebasPortal.wizard")
  const weights = competencies.map((c) => c.weight || 0)
  const questions = questionsPerWeight(weights, questionCount)

  const withWeights = (list: readonly WizardCompetency[], next: readonly number[]) =>
    list.map((item, i) => ({ ...item, weight: next[i] ?? 0 }))

  const setWeight = (index: number, value: number) => onChange(withWeights(competencies, rebalancePercents(weights, index, value)))

  const rename = (index: number, name: string) =>
    onChange(competencies.map((item, i) => (i === index ? { ...item, name, key: item.key || slug(name, index) } : item)))

  const remove = (index: number) => {
    const rest = competencies.filter((_, i) => i !== index)
    onChange(withWeights(rest, normalizePercents(rest.map((c) => c.weight || 0))))
  }

  const add = () => {
    const list = [...competencies, { key: `competencia-${competencies.length + 1}`, name: "", weight: 0 }]
    onChange(withWeights(list, evenPercents(list.length)))
  }

  return (
    <fieldset className="mb-7">
      <legend id="wizard-competencies-legend" className="mb-1 font-sans text-sm font-semibold text-foreground">
        {t("configuration.competencies")}
      </legend>
      <p className="mb-3 font-sans text-xs text-muted-foreground">{t("configuration.competenciesHint")}</p>

      {competencies.length > 0 ? (
        <div className="mb-3 flex items-center gap-3">
          <div aria-hidden className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
            {competencies.map((competency, index) =>
              weights[index] > 0 ? (
                <div
                  key={competency.key || index}
                  style={{ width: `${weights[index]}%` }}
                  className={`${SHADES[index % SHADES.length]} border-r-2 border-white transition-[width] duration-150 last:border-r-0`}
                />
              ) : null,
            )}
          </div>
          <button
            type="button"
            onClick={() => onChange(withWeights(competencies, evenPercents(competencies.length)))}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md font-sans text-xs font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            <Scale className="size-3.5" aria-hidden />
            {t("configuration.splitEvenly")}
          </button>
        </div>
      ) : null}

      <ul className="flex flex-col gap-2.5" id="wizard-competencies" tabIndex={-1}>
        {competencies.map((competency, index) => {
          const name = competency.name || t("configuration.competencyName", { index: index + 1 })
          const weight = weights[index]
          return (
            <li key={competency.key || index} className="rounded-lg border border-border/70 bg-background/40 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${SHADES[index % SHADES.length]}`} />
                <input
                  aria-label={t("configuration.competencyName", { index: index + 1 })}
                  value={competency.name}
                  onChange={(event) => rename(index, event.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 font-sans text-sm font-medium text-foreground hover:border-border focus-visible:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                />
                {suggestedKeys.has(competency.key) ? (
                  <span className="hidden shrink-0 font-sans text-xs text-emerald-800 sm:inline">{t("configuration.fromRequirements")}</span>
                ) : null}
                <button
                  type="button"
                  aria-label={t("configuration.removeCompetency", { name })}
                  onClick={() => remove(index)}
                  className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-3 pl-4">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={weight}
                  disabled={competencies.length === 1}
                  aria-label={t("configuration.weightOf", { name })}
                  aria-valuetext={t("configuration.weightValue", { weight, questions: questions[index] })}
                  onChange={(event) => setWeight(index, Number(event.target.value))}
                  className="h-2 flex-1 cursor-pointer accent-emerald-700 disabled:cursor-default"
                />
                <span className="w-12 shrink-0 text-right font-sans text-sm font-semibold tabular-nums text-foreground">{weight} %</span>
                <span className="w-24 shrink-0 font-sans text-xs tabular-nums text-muted-foreground">
                  {t("configuration.questionsApprox", { count: questions[index] })}
                </span>
              </div>
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={add}
        className="mt-3 inline-flex items-center gap-1.5 rounded-md font-sans text-sm font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
      >
        <Plus className="size-4" aria-hidden />
        {t("configuration.addCompetency")}
      </button>
      {error ? <p className="mt-1 font-sans text-xs text-destructive">{error}</p> : null}
    </fieldset>
  )
}
