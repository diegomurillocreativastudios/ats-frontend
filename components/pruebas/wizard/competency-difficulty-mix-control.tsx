"use client"

import { useTranslations } from "next-intl"

import type { CompetencyDifficultyMix, WizardDifficulty } from "@/lib/api/recruiter-assessment-wizard"
import { defaultDifficultyMixFor, rebalancePercents } from "@/lib/pruebas/assessment-wizard"

interface CompetencyDifficultyMixControlProps {
  competencyName: string
  mix: CompetencyDifficultyMix | null | undefined
  globalDifficulty: WizardDifficulty | null | undefined
  error?: string
  onChange: (mix: CompetencyDifficultyMix | null) => void
}

const LEVELS: readonly {
  key: keyof CompetencyDifficultyMix
  labelKey: "Easy" | "Medium" | "Hard"
  barClass: string
}[] = [
  { key: "easyPercent", labelKey: "Easy", barClass: "bg-emerald-600/30" },
  { key: "mediumPercent", labelKey: "Medium", barClass: "bg-emerald-600/65" },
  { key: "hardPercent", labelKey: "Hard", barClass: "bg-emerald-800" },
]

const SINGLE_LEVELS = ["Easy", "Medium", "Hard"] as const
const DEFAULT_CUSTOM_MIX: CompetencyDifficultyMix = { easyPercent: 30, mediumPercent: 40, hardPercent: 30 }

type Choice = "global" | (typeof SINGLE_LEVELS)[number] | "custom"

function choiceFor(mix: CompetencyDifficultyMix | null | undefined): Choice {
  if (!mix) return "global"
  if (mix.easyPercent === 100 && mix.mediumPercent === 0 && mix.hardPercent === 0) return "Easy"
  if (mix.mediumPercent === 100 && mix.easyPercent === 0 && mix.hardPercent === 0) return "Medium"
  if (mix.hardPercent === 100 && mix.easyPercent === 0 && mix.mediumPercent === 0) return "Hard"
  return "custom"
}

export function CompetencyDifficultyMixControl({
  competencyName,
  mix,
  globalDifficulty,
  error,
  onChange,
}: CompetencyDifficultyMixControlProps) {
  const t = useTranslations("PruebasPortal.wizard")
  const globalLabel = globalDifficulty ? t(`difficulty.${globalDifficulty}`) : t("difficulty.Medium")
  const choice = choiceFor(mix)

  const options: { value: Choice; label: string }[] = [
    { value: "global", label: t("configuration.difficultyGlobal", { difficulty: globalLabel }) },
    ...SINGLE_LEVELS.map((level) => ({ value: level as Choice, label: t(`difficulty.${level}`) })),
    { value: "custom", label: t("configuration.difficultyCustom") },
  ]

  const select = (value: Choice) => {
    if (value === "global") onChange(null)
    else if (value === "custom") onChange(choice === "custom" && mix ? mix : DEFAULT_CUSTOM_MIX)
    else onChange(defaultDifficultyMixFor(value))
  }

  const setLevel = (index: number, value: number) => {
    if (!mix) return
    const [easyPercent, mediumPercent, hardPercent] = rebalancePercents(
      LEVELS.map(({ key }) => mix[key]),
      index,
      value,
    )
    onChange({ easyPercent, mediumPercent, hardPercent })
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        role="radiogroup"
        aria-label={t("configuration.difficultyMixLabel", { name: competencyName })}
        className="flex flex-wrap items-center gap-1.5"
      >
        <span className="mr-1 font-sans text-xs font-medium text-muted-foreground">{t("configuration.difficultyShort")}</span>
        {options.map((option) => {
          const active = option.value === choice
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => select(option.value)}
              className={`rounded-full border px-2.5 py-1 font-sans text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
                active
                  ? "border-vo-purple bg-muted font-semibold text-emerald-900"
                  : "border-border/80 text-muted-foreground hover:border-vo-purple/50 hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      {choice === "custom" && mix ? (
        <div className="rounded-md border border-border/80 bg-muted/35 p-3">
          <p className="mb-2 font-sans text-xs text-muted-foreground">{t("configuration.difficultyCustomHint")}</p>
          <div aria-hidden className="mb-3 flex h-2 w-full overflow-hidden rounded-full bg-muted">
            {LEVELS.map(({ key, barClass }) =>
              mix[key] > 0 ? (
                <div key={key} style={{ width: `${mix[key]}%` }} className={`${barClass} border-r-2 border-white transition-[width] duration-150 last:border-r-0`} />
              ) : null,
            )}
          </div>
          <div className="flex flex-col gap-2">
            {LEVELS.map(({ key, labelKey, barClass }, index) => {
              const label = t(`difficulty.${labelKey}`)
              return (
                <label key={key} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-sans text-xs text-foreground">
                    <span aria-hidden className={`size-2 rounded-full ${barClass}`} />
                    {label}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={mix[key]}
                    aria-label={t("configuration.difficultyLevelOf", { level: label, name: competencyName })}
                    onChange={(event) => setLevel(index, Number(event.target.value))}
                    className="h-2 w-full cursor-pointer accent-emerald-700"
                  />
                  <span className="text-right font-sans text-xs font-semibold tabular-nums text-foreground">{mix[key]} %</span>
                </label>
              )
            })}
          </div>
        </div>
      ) : null}

      {error ? <p className="font-sans text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
