"use client"

import { createContext, useContext } from "react"
import { useTranslations } from "next-intl"
import {
  activeKanbanCriteriaKeys,
  kanbanCriteriaTone,
  readCriteriaMatch,
  type KanbanCriteriaFilters,
  type KanbanCriteriaTone,
} from "@/lib/vacancies/kanban-criteria-filters"

/** Filtros activos del tablero, para que las tarjetas listen los criterios que faltan. */
export const KanbanCriteriaFiltersContext =
  createContext<KanbanCriteriaFilters | null>(null)

const TONE_CLASS: Record<KanbanCriteriaTone, string> = {
  all: "bg-emerald-100 text-emerald-800 border-emerald-300",
  some: "bg-amber-100 text-amber-800 border-amber-300",
  none: "bg-slate-100 text-slate-600 border-slate-300",
}

export interface KanbanCriteriaBadgeProps {
  match: unknown
}

/** Badge `3/4` + tooltip con cumplidos/faltantes. No renderiza si `criteriaMatch` es null. */
export function KanbanCriteriaBadge({ match }: KanbanCriteriaBadgeProps) {
  const filters = useContext(KanbanCriteriaFiltersContext)
  const t = useTranslations("RecruiterPortal.vacancies.matching.criteriaFilters")
  const criteria = readCriteriaMatch(match)
  if (!criteria) return null

  const tone = kanbanCriteriaTone(criteria)
  const matched = criteria.matchedCriteria
  const missing = filters
    ? activeKanbanCriteriaKeys(filters).filter((key) => !matched.includes(key))
    : []
  const matchedLabels = matched.map((key) => t(`criteria.${key}`))
  const missingLabels = missing.map((key) => t(`criteria.${key}`))
  const title = [
    matchedLabels.length > 0
      ? `${t("matchedTitle")}: ${matchedLabels.join(", ")}`
      : null,
    missingLabels.length > 0
      ? `${t("missingTitle")}: ${missingLabels.join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n")

  return (
    <span
      className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 font-sans text-xs font-semibold ${TONE_CLASS[tone]}`}
      title={title || undefined}
      aria-label={t("badgeAria", {
        matched: criteria.matchedCount,
        total: criteria.totalCount,
      })}
      data-testid="kanban-criteria-badge"
    >
      {criteria.matchedCount}/{criteria.totalCount}
    </span>
  )
}
