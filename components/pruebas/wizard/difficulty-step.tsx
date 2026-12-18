"use client"

import { useTranslations } from "next-intl"

import type { WizardConfig, WizardDifficulty } from "@/lib/api/recruiter-assessment-wizard"
import { questionsPerWeight } from "@/lib/pruebas/assessment-wizard"
import { CompetencyDifficultyMixControl } from "./competency-difficulty-mix-control"

const LEVELS: readonly WizardDifficulty[] = ["Easy", "Medium", "Hard"]

interface DifficultyStepProps {
  config: WizardConfig
  errors: Record<string, string>
  onChange: <K extends keyof WizardConfig["configuration"]>(field: K, value: WizardConfig["configuration"][K]) => void
}

/** Paso "Dificultad": nivel general y, si hace falta, uno distinto por competencia. */
export function DifficultyStep({ config, errors, onChange }: DifficultyStepProps) {
  const t = useTranslations("PruebasPortal.wizard")
  const c = config.configuration
  const global = c.difficulty ?? "Medium"
  const questions = questionsPerWeight(
    c.competencies.map((item) => item.weight || 0),
    c.questionCount,
  )

  return (
    <>
      <div className="mb-6">
        <h2 id="wizard-step-heading" className="font-display text-xl font-bold text-foreground">{t("difficultyStep.heading")}</h2>
        <p className="mt-1 max-w-[65ch] font-sans text-sm leading-6 text-muted-foreground">{t("difficultyStep.lead")}</p>
      </div>

      <fieldset className="mb-8">
        <legend id="wizard-difficulty" tabIndex={-1} className="mb-1 font-sans text-sm font-semibold text-foreground">
          {t("difficultyStep.global")}
        </legend>
        <p className="mb-3 font-sans text-xs text-muted-foreground">{t("difficultyStep.globalHint")}</p>
        <div role="radiogroup" aria-labelledby="wizard-difficulty" className="grid max-w-xl grid-cols-3 gap-2">
          {LEVELS.map((level) => {
            const active = level === global
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange("difficulty", level)}
                className={`rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
                  active ? "border-vo-purple bg-muted" : "border-border hover:border-vo-purple/50"
                }`}
              >
                <span className={`block font-sans text-sm ${active ? "font-semibold text-emerald-900" : "font-medium text-foreground"}`}>
                  {t(`difficulty.${level}`)}
                </span>
                <span className="block font-sans text-xs text-muted-foreground">{t(`difficultyStep.levelHint.${level}`)}</span>
              </button>
            )
          })}
        </div>
        {errors.difficulty ? <p className="mt-1 font-sans text-xs text-destructive">{errors.difficulty}</p> : null}
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-sans text-sm font-semibold text-foreground">{t("difficultyStep.perCompetency")}</legend>
        <p className="mb-3 font-sans text-xs text-muted-foreground">{t("difficultyStep.perCompetencyHint")}</p>
        <ul className="flex flex-col gap-2.5">
          {c.competencies.map((competency, index) => {
            const name = competency.name || t("configuration.competencyName", { index: index + 1 })
            return (
              <li key={competency.key || index} className="rounded-lg border border-border/70 bg-background/40 p-3">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-sans text-sm font-medium text-foreground">{name}</span>
                  <span className="font-sans text-xs tabular-nums text-muted-foreground">
                    {competency.weight || 0} % · {t("configuration.questionsApprox", { count: questions[index] })}
                  </span>
                </div>
                <CompetencyDifficultyMixControl
                  competencyName={name}
                  mix={competency.difficultyMix}
                  globalDifficulty={global}
                  error={errors[`competencies[${index}].difficultyMix`]}
                  onChange={(difficultyMix) =>
                    onChange(
                      "competencies",
                      c.competencies.map((item, i) => (i === index ? { ...item, difficultyMix } : item)),
                    )
                  }
                />
              </li>
            )
          })}
        </ul>
      </fieldset>
    </>
  )
}
