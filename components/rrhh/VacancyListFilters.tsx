"use client"

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Search } from "lucide-react"
import { listAdminVacancyCatalog } from "@/lib/api/admin-vacancy-catalogs"
import { listRecruiterCompanies, type RecruiterCompanyOption } from "@/lib/api/recruiter-companies"
import {
  EMPTY_VACANCY_LIST_FILTERS,
  hasActiveVacancyListFilters,
  type VacancyListFilters,
} from "@/lib/vacancies/filter-vacancy-list"
import { getCountryIso2SelectOptions } from "@/lib/profile-form-options"
import { mapActiveCatalogItemsToOptions } from "@/lib/vacancy-catalogs"
import { ResponsiveFilters } from "@/components/ui/responsive-filters"

const controlClassName =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"

const labelClassName = "font-sans text-xs font-medium leading-none text-muted-foreground"

const subscribeNever = () => () => {}

/**
 * Country names come from `Intl.DisplayNames`, whose ICU data differs between
 * Node and the browser (e.g. "Islas Malvinas" vs "Islas Malvinas (Islas
 * Falkland)"). Building them only on the client avoids the hydration mismatch.
 */
function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  )
}

export interface VacancyListFiltersProps {
  value: VacancyListFilters
  onChange: (next: VacancyListFilters) => void
  disabled?: boolean
}

export function VacancyListFilters({
  value,
  onChange,
  disabled = false,
}: VacancyListFiltersProps) {
  const t = useTranslations("RecruiterPortal.vacancies.filters")
  const locale = useLocale()
  const [companyOptions, setCompanyOptions] = useState<RecruiterCompanyOption[]>([])
  const [departmentOptions, setDepartmentOptions] = useState<
    { id: string; displayName: string }[]
  >([])
  const [modalityOptions, setModalityOptions] = useState<
    { id: string; displayName: string }[]
  >([])
  const [typeOptions, setTypeOptions] = useState<{ id: string; displayName: string }[]>(
    []
  )
  const [loadingOptions, setLoadingOptions] = useState(true)

  const isClient = useIsClient()
  const countryOptions = useMemo(
    () => (isClient ? getCountryIso2SelectOptions(locale) : []),
    [isClient, locale]
  )
  const hasActiveFilters = hasActiveVacancyListFilters(value)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      setLoadingOptions(true)
      try {
        const [companies, departments, modalities, vacancyTypes] = await Promise.all([
          listRecruiterCompanies(),
          listAdminVacancyCatalog("departments"),
          listAdminVacancyCatalog("modalities"),
          listAdminVacancyCatalog("vacancyTypes"),
        ])
        if (cancelled) return
        setCompanyOptions(companies)
        setDepartmentOptions(mapActiveCatalogItemsToOptions(departments))
        setModalityOptions(mapActiveCatalogItemsToOptions(modalities))
        setTypeOptions(mapActiveCatalogItemsToOptions(vacancyTypes))
      } catch {
        if (!cancelled) {
          setCompanyOptions([])
          setDepartmentOptions([])
          setModalityOptions([])
          setTypeOptions([])
        }
      } finally {
        if (!cancelled) setLoadingOptions(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const patch = (partial: Partial<VacancyListFilters>) => {
    onChange({ ...value, ...partial })
  }

  const handleClearFilters = () => {
    onChange(EMPTY_VACANCY_LIST_FILTERS)
  }

  return (
    <ResponsiveFilters
      toggleLabel={t("toggle")}
      title={t("toggle")}
      regionLabel={t("regionLabel")}
      hasActiveFilters={hasActiveFilters}
      disabled={disabled}
      desktopClassName="w-full rounded-xl border border-border bg-card p-3 md:p-4"
    >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <FilterField id="vacancy-filter-search" label={t("name")}>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <input
                  id="vacancy-filter-search"
                  type="search"
                  value={value.titleQuery}
                  onChange={(e) => patch({ titleQuery: e.target.value })}
                  placeholder={t("searchPlaceholder")}
                  disabled={disabled}
                  className={`${controlClassName} pl-9 pr-3`}
                />
              </div>
            </FilterField>

            <FilterSelect
              id="vacancy-filter-company"
              label={t("company")}
              ariaLabel={t("filterByAria", { label: t("company") })}
              value={value.companyId}
              onChange={(companyId) => patch({ companyId })}
              disabled={disabled || loadingOptions}
              emptyLabel={t("allFemale")}
              options={companyOptions.map((c) => ({ value: c.id, label: c.name }))}
            />

            <FilterSelect
              id="vacancy-filter-type"
              label={t("vacancyType")}
              ariaLabel={t("filterByAria", { label: t("vacancyType") })}
              value={value.vacancyTypeId}
              onChange={(vacancyTypeId) => patch({ vacancyTypeId })}
              disabled={disabled || loadingOptions}
              emptyLabel={t("allMale")}
              options={typeOptions.map((option) => ({
                value: option.id,
                label: option.displayName,
              }))}
            />

            <FilterSelect
              id="vacancy-filter-modality"
              label={t("modality")}
              ariaLabel={t("filterByAria", { label: t("modality") })}
              value={value.modalityId}
              onChange={(modalityId) => patch({ modalityId })}
              disabled={disabled || loadingOptions}
              emptyLabel={t("allFemale")}
              options={modalityOptions.map((m) => ({
                value: m.id,
                label: m.displayName,
              }))}
            />

            <FilterSelect
              id="vacancy-filter-country"
              label={t("country")}
              ariaLabel={t("filterByAria", { label: t("country") })}
              emptyLabel={t("allMale")}
              value={value.countryCode}
              onChange={(countryCode) => patch({ countryCode })}
              disabled={disabled}
              options={countryOptions.map((c) => ({ value: c.value, label: c.label }))}
            />

            <FilterSelect
              id="vacancy-filter-department"
              label={t("department")}
              ariaLabel={t("filterByAria", { label: t("department") })}
              value={value.departmentId}
              onChange={(departmentId) => patch({ departmentId })}
              disabled={disabled || loadingOptions}
              emptyLabel={t("allFemale")}
              options={departmentOptions.map((d) => ({
                value: d.id,
                label: d.displayName,
              }))}
            />
          </div>

          {hasActiveFilters ? (
            <div className="mt-3 flex justify-end border-t border-border pt-3">
              <button
                type="button"
                onClick={handleClearFilters}
                disabled={disabled}
                className="font-sans text-sm font-medium text-vo-purple underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:opacity-50"
              >
                {t("clearFilters")}
              </button>
            </div>
          ) : null}
    </ResponsiveFilters>
  )
}

function FilterField({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      {children}
    </div>
  )
}

interface FilterSelectProps {
  id: string
  label: string
  ariaLabel: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  emptyLabel: string
  options: { value: string; label: string }[]
}

function FilterSelect({
  id,
  label,
  ariaLabel,
  value,
  onChange,
  disabled,
  emptyLabel,
  options,
}: FilterSelectProps) {
  return (
    <FilterField id={id} label={label}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`${controlClassName} px-3`}
        aria-label={ariaLabel}
      >
        <option value="">{emptyLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FilterField>
  )
}
