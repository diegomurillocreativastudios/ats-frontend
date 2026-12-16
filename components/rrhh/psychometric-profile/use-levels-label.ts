"use client"

import { useTranslations } from "next-intl"

import type { PsychometricExpectedLevel } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import { describeLevels } from "@/lib/pruebas/psychometric-profile"

/** "Alto" para un nivel; "Medio a alto" para dos vecinos. */
export function useLevelsLabel(): (levels: readonly PsychometricExpectedLevel[]) => string {
  const t = useTranslations("PsychometricProfile.levels")
  return (levels) => {
    const description = describeLevels(levels)
    if (description.kind === "single") return t(description.level)
    if (description.kind === "range") {
      return t("range", { from: t(description.from), to: t(description.to).toLowerCase() })
    }
    return "—"
  }
}
