"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"
import { CalendarX2, ShieldAlert, UserSearch } from "lucide-react"

import type { CandidateRestrictionSummary } from "@/lib/api/candidate-restrictions"
import {
  RESTRICTION_PILL_HIDE,
  RESTRICTION_PILL_LABEL,
  formatRestrictionDate,
} from "@/components/rrhh/restrictions/restriction-format"

export interface CandidateRestrictionBadgesProps {
  restriction: CandidateRestrictionSummary | null | undefined
  possibleRestrictionMatch?: boolean | null
  className?: string
}

export const RESTRICTION_MATCHES_HREF = "/portal-rrhh/candidatos/restringidos?vista=coincidencias"

/**
 * CA-40 / CA-41: píldoras junto al nombre del candidato. No bloquean nada; informan.
 * "No disponible hasta" para motivos con etiqueta, "Candidato restringido" si el motivo oculta
 * (solo se ve en la ficha o por enlace directo) y la marca de posible coincidencia.
 */
export function CandidateRestrictionBadges({
  restriction,
  possibleRestrictionMatch,
  className = "",
}: CandidateRestrictionBadgesProps) {
  const t = useTranslations("CandidateRestrictions")
  const showMatch = possibleRestrictionMatch === true
  if (!restriction && !showMatch) return null

  let restrictionPill = null
  if (restriction) {
    const label =
      restriction.effect === "Hide"
        ? t("panel.title")
        : restriction.endsOn
          ? t("badges.unavailableUntil", { date: formatRestrictionDate(restriction.endsOn) })
          : t("badges.unavailable")
    const Icon = restriction.effect === "Hide" ? ShieldAlert : CalendarX2
    restrictionPill = (
      <span
        role="img"
        aria-label={t("badges.withReason", { label, reason: restriction.reasonName })}
        title={restriction.reasonName}
        className={restriction.effect === "Hide" ? RESTRICTION_PILL_HIDE : RESTRICTION_PILL_LABEL}
      >
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
        <span aria-hidden>{label}</span>
      </span>
    )
  }

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {restrictionPill}
      {showMatch ? (
        <Link
          href={RESTRICTION_MATCHES_HREF}
          aria-label={t("badges.possibleMatch")}
          title={t("badges.possibleMatch")}
          className={`${RESTRICTION_PILL_HIDE} transition-colors hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-1`}
        >
          <UserSearch className="h-3 w-3 shrink-0" aria-hidden />
          <span aria-hidden>{t("badges.possibleMatchShort")}</span>
        </Link>
      ) : null}
    </span>
  )
}
