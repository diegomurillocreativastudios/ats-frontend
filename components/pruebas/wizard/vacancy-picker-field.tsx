"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { Check, Loader2, Search, X } from "lucide-react"

import { Button } from "@/components/ui/Button"
import type { RecruiterVacancyOption } from "@/lib/api/admin-interviews-calendar"

export interface VacancyPickerFieldProps {
  vacancies: readonly RecruiterVacancyOption[]
  value: string
  onChange: (vacancyId: string) => void
  id?: string
  isLoading?: boolean
}

function foldText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

function isClosedStatus(status?: string | null): boolean {
  if (!status) return false
  const normalized = status.trim().toLowerCase()
  return normalized === "closed" || normalized === "cerrada" || normalized === "archived"
}

/**
 * Searchable and filterable vacancy picker to start the AI assessment wizard (ATS-PR-003).
 */
export function VacancyPickerField({
  vacancies,
  value,
  onChange,
  id = "vacancy-picker",
  isLoading = false,
}: VacancyPickerFieldProps) {
  const t = useTranslations("PruebasPortal.evaluations.aiPicker")
  const [query, setQuery] = useState("")
  const [companyFilter, setCompanyFilter] = useState("")

  const companies = useMemo(() => {
    const seen = new Map<string, string>()
    for (const item of vacancies) {
      const label = item.companyName?.trim()
      if (!label) continue
      const key = item.companyId ?? label
      if (!seen.has(key)) seen.set(key, label)
    }
    return Array.from(seen.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => a.label.localeCompare(b.label))
  }, [vacancies])

  const filtered = useMemo(() => {
    const needle = foldText(query)
    return vacancies.filter((item) => {
      if (companyFilter) {
        const key = item.companyId ?? item.companyName?.trim() ?? ""
        if (key !== companyFilter) return false
      }
      if (!needle) return true
      const haystack = foldText(
        [item.title, item.companyName, item.departmentName, item.publicCode].filter(Boolean).join(" "),
      )
      return haystack.includes(needle)
    })
  }, [vacancies, query, companyFilter])

  const hasFilters = query.trim().length > 0 || companyFilter.length > 0

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" role="status" aria-live="polite">
        <div className="h-11 w-full animate-pulse rounded-md border border-border bg-muted/60" />
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin text-emerald-800" aria-hidden />
          <span className="font-sans">{t("loadingVacancies")}</span>
        </div>
        <div className="divide-y divide-border rounded-xl border border-border bg-white">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex flex-col gap-2 px-4 py-3">
              <div className="h-4 w-3/5 animate-pulse rounded bg-muted/70" />
              <div className="h-3 w-2/5 animate-pulse rounded bg-muted/50" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className={`grid gap-2 ${companies.length > 1 ? "sm:grid-cols-[1fr_180px]" : ""}`}>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            id={`${id}-search`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="glass-input h-11 w-full rounded-md border border-border pl-9 pr-9 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("clearFilters")}
              className="absolute right-2 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>

        {companies.length > 1 ? (
          <select
            aria-label={t("companyFilter")}
            value={companyFilter}
            onChange={(event) => setCompanyFilter(event.target.value)}
            className="glass-input h-11 w-full rounded-md border border-border px-3 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            <option value="">{t("allCompanies")}</option>
            {companies.map((company) => (
              <option key={company.key} value={company.key}>
                {company.label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-sans tabular-nums">{t("resultsCount", { count: filtered.length })}</span>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setQuery("")
              setCompanyFilter("")
            }}
            className="font-sans font-medium text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            {t("clearFilters")}
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-muted/30 p-4 font-sans text-sm text-muted-foreground">
          <p>{t("noMatches")}</p>
          {hasFilters ? (
            <Button
              variant="outline"
              className="px-3 py-1.5 text-xs"
              onClick={() => {
                setQuery("")
                setCompanyFilter("")
              }}
            >
              {t("clearFilters")}
            </Button>
          ) : null}
        </div>
      ) : (
        <ul
          role="listbox"
          aria-label={t("vacancyLabel")}
          className="max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-white"
        >
          {filtered.map((item) => {
            const selected = item.id === value
            const closed = isClosedStatus(item.status)
            const meta = [item.companyName, item.departmentName, item.publicCode].filter(Boolean).join(" · ")
            return (
              <li key={item.id} role="none">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => onChange(item.id)}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-vo-purple ${
                    selected ? "bg-ats-arena/80" : "hover:bg-muted/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-words font-sans text-sm font-medium text-foreground">{item.title}</span>
                      {closed ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-[11px] font-medium text-muted-foreground">
                          {t("closedBadge")}
                        </span>
                      ) : null}
                    </div>
                    {meta ? <p className="mt-0.5 truncate font-sans text-xs text-muted-foreground">{meta}</p> : null}
                  </div>
                  {selected ? <Check className="size-4 shrink-0 text-emerald-800" aria-hidden /> : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
