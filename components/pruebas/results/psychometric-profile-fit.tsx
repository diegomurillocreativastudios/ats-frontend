"use client"

import { useTranslations } from "next-intl"

import { useLevelsLabel } from "@/components/rrhh/psychometric-profile/use-levels-label"
import type { ProfileFit, ProfileFitCounts } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { profileFitMetCount, profileFitStatusTone } from "@/lib/pruebas/psychometric-profile"

export interface ProfileFitViewProps {
  fit: ProfileFit
}

/**
 * T2798 · Comparación de un intento con el perfil esperado de la vacante.
 * Nunca es un puntaje: sin colores de aprobado/reprobado, no ordena ni descarta.
 * El estado siempre va en texto, no solo en el borde o el fondo.
 */
export function ProfileFitView({ fit }: ProfileFitViewProps) {
  const t = useTranslations("PsychometricProfile.fit")
  const levelsLabel = useLevelsLabel()
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-white p-4"
      data-testid="psychometric-profile-fit"
      aria-label={t("heading")}
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="font-sans text-sm font-semibold text-foreground">{t("heading")}</h4>
        <p className="font-sans text-xs text-muted-foreground">{t("legend")}</p>
        <p className="font-sans text-xs text-muted-foreground">{t("version", { version: fit.profileVersion })}</p>
      </div>

      <p className="font-sans text-sm font-medium text-foreground">
        {t("summary", { met: profileFitMetCount(fit), total: fit.total })}
      </p>

      <ul className="flex flex-col gap-2">
        {fit.traits.map((trait) => (
          <li
            key={trait.traitKey}
            data-status={trait.status}
            className={`flex flex-col gap-1 rounded-md border px-3 py-2 ${profileFitStatusTone(trait.status)}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-sans text-sm font-medium">{trait.traitName}</p>
              <span className="font-sans text-xs font-semibold">{t(`status.${trait.status}`)}</span>
            </div>
            <p className="font-sans text-xs text-muted-foreground">
              {t("expected", { level: levelsLabel(trait.expectedLevels) })}
            </p>
            {trait.scales
              .filter((scale) => scale.level != null && scale.percent != null && scale.displayName)
              .map((scale) => (
                <p key={scale.scaleKey} className="font-sans text-xs text-muted-foreground">
                  {t("scaleDetail", {
                    scale: scale.displayName ?? "",
                    level: scale.level ? levelsLabel([scale.level]).toLowerCase() : "",
                    percent: Math.round(scale.percent ?? 0),
                    expected: levelsLabel(scale.expectedLevels).toLowerCase(),
                  })}
                </p>
              ))}
          </li>
        ))}
      </ul>
    </section>
  )
}

export interface ProfileFitCountsLabelProps {
  counts: ProfileFitCounts | null
}

/** "4 de 6 rasgos dentro" y, si aplica, chips de fuera / en el límite / sin medir. */
export function ProfileFitCountsLabel({ counts }: ProfileFitCountsLabelProps) {
  const t = useTranslations("PsychometricProfile.fit")
  if (!counts) {
    return <span className="font-sans text-sm text-muted-foreground">—</span>
  }
  const chips: { key: string; label: string }[] = []
  if (counts.outside > 0) chips.push({ key: "outside", label: t("chips.outside", { count: counts.outside }) })
  if (counts.borderline > 0) chips.push({ key: "borderline", label: t("chips.borderline", { count: counts.borderline }) })
  if (counts.notMeasured > 0) chips.push({ key: "notMeasured", label: t("chips.notMeasured", { count: counts.notMeasured }) })
  return (
    <div className="flex flex-col gap-1" data-testid="psychometric-profile-fit-counts">
      <span className="font-sans text-sm text-foreground">
        {t("summary", { met: profileFitMetCount(counts), total: counts.total })}
      </span>
      {chips.length > 0 ? (
        <span className="flex flex-wrap gap-1">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 font-sans text-xs text-foreground"
            >
              {chip.label}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  )
}
