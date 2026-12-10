"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select"
import { useVacancyCountryOptions } from "@/hooks/use-vacancy-country-options"
import {
  KANBAN_EDUCATION_LEVELS,
  KANBAN_LANGUAGE_VALUES,
  countActiveKanbanCriteria,
  type KanbanCriteriaFilters,
  type KanbanEducationLevel,
} from "@/lib/vacancies/kanban-criteria-filters"

const DEBOUNCE_MS = 400
const FIELD_CLASS =
  "glass-input h-11 w-full rounded-md px-3 font-sans text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
const LABEL_CLASS = "font-sans text-sm font-medium text-foreground"

export interface KanbanCriteriaFilterBarProps {
  filters: KanbanCriteriaFilters
  onChange: (next: KanbanCriteriaFilters) => void
  onClear: () => void
  /** La vacante no define salario: el criterio de salario nunca se cumple. */
  vacancyHasSalary: boolean
  isLoading?: boolean
  errorMessage?: string | null
}

export function KanbanCriteriaFilterBar({
  filters,
  onChange,
  onClear,
  vacancyHasSalary,
  isLoading = false,
  errorMessage = null,
}: KanbanCriteriaFilterBarProps) {
  const t = useTranslations("RecruiterPortal.vacancies.matching.criteriaFilters")
  const { options: countryOptions, loading: countriesLoading } =
    useVacancyCountryOptions()

  const filtersRef = useRef(filters)
  useEffect(() => {
    filtersRef.current = filters
  }, [filters])

  // Texto local de los inputs numéricos; se confirma tras el debounce.
  const [scoreText, setScoreText] = useState(
    filters.minScorePercent != null ? String(filters.minScorePercent) : ""
  )
  const [yearsText, setYearsText] = useState(
    filters.minYearsExperience != null ? String(filters.minYearsExperience) : ""
  )

  // Sincroniza cuando los filtros cambian desde fuera (limpiar, URL).
  useEffect(() => {
    setScoreText(filters.minScorePercent != null ? String(filters.minScorePercent) : "")
  }, [filters.minScorePercent])
  useEffect(() => {
    setYearsText(
      filters.minYearsExperience != null ? String(filters.minYearsExperience) : ""
    )
  }, [filters.minYearsExperience])

  const commitNumber = (
    key: "minScorePercent" | "minYearsExperience",
    text: string,
    max?: number
  ) => {
    const trimmed = text.trim()
    let value: number | null = null
    if (trimmed !== "") {
      const n = Number(trimmed)
      if (!Number.isFinite(n)) return
      value = Math.max(0, max != null ? Math.min(max, n) : n)
    }
    if (filtersRef.current[key] === value) return
    onChange({ ...filtersRef.current, [key]: value })
  }

  const scoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const yearsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (scoreTimer.current) clearTimeout(scoreTimer.current)
      if (yearsTimer.current) clearTimeout(yearsTimer.current)
    },
    []
  )

  /** Quita ceros a la izquierda, solo dígitos y tope 0–100. */
  const sanitizePercentLike = (raw: string): string => {
    const digits = raw.replace(/[^\d]/g, "").replace(/^0+(?=\d)/, "")
    if (digits === "") return ""
    return String(Math.min(100, Math.max(0, Number(digits))))
  }

  const handleScoreText = (raw: string) => {
    const text = sanitizePercentLike(raw)
    setScoreText(text)
    if (scoreTimer.current) clearTimeout(scoreTimer.current)
    scoreTimer.current = setTimeout(
      () => commitNumber("minScorePercent", text, 100),
      DEBOUNCE_MS
    )
  }
  const handleYearsText = (raw: string) => {
    const text = sanitizePercentLike(raw)
    setYearsText(text)
    if (yearsTimer.current) clearTimeout(yearsTimer.current)
    yearsTimer.current = setTimeout(
      () => commitNumber("minYearsExperience", text, 100),
      DEBOUNCE_MS
    )
  }

  const countrySelectOptions = useMemo(
    () => countryOptions.map((c) => ({ value: c.iso2, label: c.label })),
    [countryOptions]
  )
  const languageOptions = useMemo(
    () =>
      KANBAN_LANGUAGE_VALUES.map((value) => ({
        value,
        label: t(`languages.${value}`),
      })),
    [t]
  )
  const selectedLanguages = useMemo(
    () => languageOptions.filter((o) => filters.languages.includes(o.value)),
    [languageOptions, filters.languages]
  )

  const activeCount = countActiveKanbanCriteria(filters)
  const showSalaryWarning = filters.salaryNearVacancy && !vacancyHasSalary

  return (
    <section
      aria-label={t("regionLabel")}
      aria-busy={isLoading}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="kanban-filter-country" className={LABEL_CLASS}>
            {t("country")}
          </label>
          <SearchableSelect
            id="kanban-filter-country"
            options={[{ value: "", label: t("anyCountry") }, ...countrySelectOptions]}
            value={filters.countryCode}
            onChange={(countryCode) => onChange({ ...filters, countryCode })}
            placeholder={t("anyCountry")}
            emptyFilterLabel={t("noResults")}
            openOptionsLabel={t("openOptions")}
            disabled={countriesLoading}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kanban-filter-score" className={LABEL_CLASS}>
            {t("minScore")}
          </label>
          <input
            id="kanban-filter-score"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            value={scoreText}
            placeholder="0–100"
            onChange={(e) => handleScoreText(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kanban-filter-years" className={LABEL_CLASS}>
            {t("minYears")}
          </label>
          <input
            id="kanban-filter-years"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            value={yearsText}
            onChange={(e) => handleYearsText(e.target.value)}
            className={FIELD_CLASS}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={LABEL_CLASS}>{t("languagesLabel")}</span>
          <SearchableMultiSelect
            id="kanban-filter-languages"
            options={languageOptions}
            selected={selectedLanguages}
            onChange={(next) =>
              onChange({ ...filters, languages: next.map((o) => o.value) })
            }
            labels={{
              placeholder: t("languagesPlaceholder"),
              selectedSummary: (count) => t("languagesSelected", { count }),
              searchPlaceholder: t("searchPlaceholder"),
              searchAria: t("searchAria"),
              listAria: t("languagesLabel"),
              noResults: t("noResults"),
              loading: t("loading"),
              selectVisible: t("selectVisible"),
              clear: t("clearSelection"),
              moreSelected: (count) => t("moreSelected", { count }),
              removeOption: (label) => t("removeOption", { label }),
            }}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="kanban-filter-education" className={LABEL_CLASS}>
            {t("education")}
          </label>
          <select
            id="kanban-filter-education"
            value={filters.educationLevel}
            onChange={(e) =>
              onChange({
                ...filters,
                educationLevel: e.target.value as KanbanEducationLevel | "",
              })
            }
            className={FIELD_CLASS}
          >
            <option value="">{t("anyEducation")}</option>
            {KANBAN_EDUCATION_LEVELS.map((level) => (
              <option key={level} value={level}>
                {t(`educationLevels.${level}`)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          {/* Espaciador con la altura de un label para alinear con los demás campos. */}
          <span className={`${LABEL_CLASS} hidden sm:block`} aria-hidden>
            &nbsp;
          </span>
          <label
            htmlFor="kanban-filter-salary"
            className="flex h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 font-sans text-sm text-foreground"
          >
            <input
              id="kanban-filter-salary"
              type="checkbox"
              checked={filters.salaryNearVacancy}
              onChange={(e) =>
                onChange({ ...filters, salaryNearVacancy: e.target.checked })
              }
              className="h-4 w-4 accent-vo-purple"
            />
            {t("salaryNear")}
          </label>
          {showSalaryWarning && (
            <p className="font-sans text-xs text-amber-700" role="status">
              {t("vacancyWithoutSalary")}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-sans text-xs text-muted-foreground">
          {activeCount > 0 ? t("activeSummary", { count: activeCount }) : t("hint")}
        </p>
        <button
          type="button"
          onClick={onClear}
          disabled={activeCount === 0}
          className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("clear")}
        </button>
      </div>

      {errorMessage && (
        <p className="font-sans text-sm text-destructive" role="alert">
          {errorMessage}
        </p>
      )}
    </section>
  )
}
