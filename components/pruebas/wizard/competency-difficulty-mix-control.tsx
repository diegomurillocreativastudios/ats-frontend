"use client"

import { Check, RotateCcw, SlidersHorizontal } from "lucide-react"
import { useTranslations } from "next-intl"

import type { CompetencyDifficultyMix, WizardDifficulty } from "@/lib/api/recruiter-assessment-wizard"
import { defaultDifficultyMixFor, difficultyMixTotal, isDifficultyMixValid } from "@/lib/pruebas/assessment-wizard"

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
  { key: "easyPercent", labelKey: "Easy", barClass: "bg-emerald-500" },
  { key: "mediumPercent", labelKey: "Medium", barClass: "bg-amber-500" },
  { key: "hardPercent", labelKey: "Hard", barClass: "bg-vo-purple" },
]

export function CompetencyDifficultyMixControl({
  competencyName,
  mix,
  globalDifficulty,
  error,
  onChange,
}: CompetencyDifficultyMixControlProps) {
  const t = useTranslations("PruebasPortal.wizard")
  const globalLabel = globalDifficulty ? t(`difficulty.${globalDifficulty}`) : t("difficulty.Medium")

  if (!mix) {
    return (
      <div className="flex flex-wrap items-center gap-2 pl-0.5">
        <button
          type="button"
          onClick={() => onChange(defaultDifficultyMixFor(globalDifficulty))}
          className="inline-flex items-center gap-1.5 rounded-md border border-border/80 bg-background/60 px-2.5 py-1 font-sans text-xs font-medium text-muted-foreground transition-colors hover:border-vo-purple/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
        >
          <SlidersHorizontal className="size-3" aria-hidden />
          {t("configuration.customizeDifficulty", { name: competencyName })}
        </button>
        <span className="font-sans text-xs text-muted-foreground">
          {t("configuration.inheritsGlobalDifficulty", { difficulty: globalLabel })}
        </span>
      </div>
    )
  }

  const total = difficultyMixTotal(mix)
  const valid = isDifficultyMixValid(mix)

  const updatePercent = (key: keyof CompetencyDifficultyMix, rawValue: string) => {
    const parsed = rawValue === "" ? 0 : Math.trunc(Number(rawValue))
    onChange({
      ...mix,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    })
  }

  return (
    <div className="rounded-md border border-border/80 bg-muted/35 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-sans text-xs font-medium text-foreground">
          {t("configuration.difficultyMixLabel", { name: competencyName })}
        </span>
        <div className="flex items-center gap-3">
          <span
            aria-live="polite"
            className={`font-sans text-xs font-semibold tabular-nums ${valid ? "text-emerald-800" : "text-destructive"}`}
          >
            {valid ? (
              <span className="inline-flex items-center gap-1">
                100 % <Check className="size-3.5" aria-hidden />
              </span>
            ) : (
              t("configuration.difficultyMixBad", { total })
            )}
          </span>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 rounded font-sans text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            <RotateCcw className="size-3" aria-hidden />
            {t("configuration.useGlobalDifficulty")}
          </button>
        </div>
      </div>

      <div aria-hidden className="mb-2.5 flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
        {LEVELS.map(({ key, barClass }) => {
          const pct = Math.max(0, Math.min(100, Number(mix[key]) || 0))
          return pct > 0 ? <div key={key} style={{ width: `${pct}%` }} className={`${barClass} transition-all`} /> : null
        })}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {LEVELS.map(({ key, labelKey }) => {
          const label = t(`difficulty.${labelKey}`)
          return (
            <label key={key} className="flex flex-col gap-1">
              <span className="font-sans text-xs text-muted-foreground">{label}</span>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={100}
                  aria-label={t("configuration.difficultyLevelOf", { level: label, name: competencyName })}
                  value={mix[key]}
                  onChange={(event) => updatePercent(key, event.target.value)}
                  className="glass-input h-9 w-full rounded-md border border-border py-1.5 pl-2.5 pr-6 font-sans text-xs tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                />
                <span aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-sans text-xs text-muted-foreground">
                  %
                </span>
              </div>
            </label>
          )
        })}
      </div>

      {error ? <p className="mt-1.5 font-sans text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
