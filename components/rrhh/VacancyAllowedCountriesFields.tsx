"use client"

import { useMemo } from "react"
import { X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useVacancyCountryOptions } from "@/hooks/use-vacancy-country-options"
import {
  normalizeAllowedCountryCodes,
  type VacancyAllowedCountriesSelection,
} from "@/lib/vacancies/allowed-countries"
import { formatCountryCodeLabel } from "@/lib/profile-form-options"

const selectClassName =
  "h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"

export interface VacancyAllowedCountriesFieldsProps {
  value: VacancyAllowedCountriesSelection
  onChange: (next: VacancyAllowedCountriesSelection) => void
  disabled?: boolean
  error?: string | null
  idPrefix?: string
}

export function VacancyAllowedCountriesFields({
  value,
  onChange,
  disabled = false,
  error,
  idPrefix = "vacancy-allowed-countries",
}: VacancyAllowedCountriesFieldsProps) {
  const t = useTranslations("RecruiterPortal.vacancies.allowedCountries")
  const { options, loading } = useVacancyCountryOptions()
  const { isOpenToAllCountries, allowedCountryCodes } = value

  const selected = useMemo(
    () => normalizeAllowedCountryCodes(allowedCountryCodes),
    [allowedCountryCodes]
  )
  const available = useMemo(
    () => options.filter((option) => !selected.includes(option.iso2)),
    [options, selected]
  )
  const labelFor = (code: string) =>
    options.find((option) => option.iso2 === code)?.label ?? formatCountryCodeLabel(code)

  const switchId = `${idPrefix}-open`
  const selectId = `${idPrefix}-select`
  const errorId = `${idPrefix}-error`

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={switchId} className="flex cursor-pointer items-center gap-3">
        <input
          id={switchId}
          type="checkbox"
          role="switch"
          checked={isOpenToAllCountries}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              isOpenToAllCountries: event.target.checked,
              allowedCountryCodes: event.target.checked ? [] : selected,
            })
          }
          className="h-4 w-4 accent-[var(--vo-purple,currentColor)]"
        />
        <span className="font-sans text-sm font-medium text-foreground">{t("openToAll")}</span>
      </label>

      <div className="flex flex-col gap-2">
        <label htmlFor={selectId} className="font-sans text-sm font-medium text-foreground">
          {t("label")}
        </label>
        <select
          id={selectId}
          value=""
          disabled={disabled || isOpenToAllCountries || loading}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            const code = event.target.value
            if (!code) return
            onChange({
              isOpenToAllCountries: false,
              allowedCountryCodes: [...selected, code],
            })
          }}
          className={selectClassName}
        >
          <option value="">{t("placeholder")}</option>
          {available.map((option) => (
            <option key={option.iso2} value={option.iso2}>
              {option.label}
            </option>
          ))}
        </select>

        {selected.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={t("selectedLabel")}>
            {selected.map((code) => (
              <li
                key={code}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs text-foreground"
              >
                {labelFor(code)}
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={t("remove", { country: labelFor(code) })}
                  onClick={() =>
                    onChange({
                      isOpenToAllCountries: false,
                      allowedCountryCodes: selected.filter((item) => item !== code),
                    })
                  }
                  className="rounded-full p-0.5 hover:bg-background disabled:opacity-50"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <p className="font-sans text-xs text-muted-foreground">{t("helper")}</p>
        {error ? (
          <p id={errorId} className="font-sans text-sm text-vo-pink" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  )
}
