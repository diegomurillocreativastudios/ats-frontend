"use client"

import { useTranslations } from "next-intl"

import type { ProfileOutOfScopeItem, ProfileTrait } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { useLevelsLabel } from "./use-levels-label"

export interface ProfileTraitListProps {
  traits: readonly ProfileTrait[]
}

/** Rasgos con su nivel esperado (solo lectura). El nivel va en texto, no solo en color. */
export function ProfileTraitList({ traits }: ProfileTraitListProps) {
  const t = useTranslations("PsychometricProfile")
  const levelsLabel = useLevelsLabel()
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-white">
      {traits.map((trait) => (
        <li key={trait.key} className="flex flex-col gap-1 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-sans text-sm font-medium text-foreground">{trait.name}</p>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-sans text-xs font-medium text-foreground">
              {t("expectedLevel", { level: levelsLabel(trait.expectedLevels) })}
            </span>
          </div>
          {trait.description ? <p className="font-sans text-xs text-muted-foreground">{trait.description}</p> : null}
          {trait.rationale ? <p className="font-sans text-xs text-muted-foreground">{trait.rationale}</p> : null}
        </li>
      ))}
    </ul>
  )
}

export interface ProfileOutOfScopeListProps {
  items: readonly ProfileOutOfScopeItem[]
}

/** "Esto no se mide con pruebas de personalidad" + dónde validarlo. */
export function ProfileOutOfScopeList({ items }: ProfileOutOfScopeListProps) {
  const t = useTranslations("PsychometricProfile.outOfScope")
  if (items.length === 0) return null
  return (
    <section aria-label={t("heading")} className="rounded-xl border border-border bg-muted/40 px-4 py-3">
      <h4 className="font-sans text-sm font-semibold text-foreground">{t("heading")}</h4>
      <ul className="mt-2 space-y-1.5 font-sans text-xs text-muted-foreground">
        {items.map((item) => (
          <li key={item.text}>
            <span className="font-medium text-foreground">{item.text}</span>
            {item.reason ? ` — ${item.reason}` : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
