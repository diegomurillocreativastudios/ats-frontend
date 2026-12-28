"use client"

import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"

import { useEffect, useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  fetchAllLocationCountries,
  fetchAllLocationDivisions,
  getLocationCatalogStatus,
} from "@/lib/api/locations"
import {
  getBundledCountryOptions,
  getBundledStatesOfCountry,
  type BundledState,
} from "@/lib/locations/bundled-catalog"
import type { VacancyLocationSelection } from "@/lib/vacancies/vacancy-location"
import { normalizeCountryCode, normalizeStateCode } from "@/lib/vacancies/vacancy-location"
import { resolveCountryDisplayLabel } from "@/lib/profile-form-options"
import {
  formatVacancyCountryLabel,
  formatVacancyStateLabel,
} from "@/lib/vacancies/vacancy-location-display"

const selectClassName =
  "h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"

interface CountryOption {
  iso2: string
  label: string
}

interface StateOption {
  code: string
  label: string
}

export interface VacancyLocationFieldsProps {
  countryCode: string
  stateCode: string
  onChange: (selection: VacancyLocationSelection) => void
  disabled?: boolean
  countrySelectId?: string
  stateSelectId?: string
  countryLabel?: string
  stateLabel?: string
  helperText?: string
  unspecifiedLabel?: string
  loadCountriesErrorLabel?: string
  loadStatesErrorLabel?: string
}

export function VacancyLocationFields({
  countryCode,
  stateCode,
  onChange,
  disabled = false,
  countrySelectId = "vacancy-location-country",
  stateSelectId = "vacancy-location-state",
  countryLabel,
  stateLabel,
  helperText,
  unspecifiedLabel,
  loadCountriesErrorLabel,
  loadStatesErrorLabel,
}: VacancyLocationFieldsProps) {
  const tLocation = useTranslations("RecruiterPortal.vacancies.location")
  const locale = useLocale()
  const resolvedCountryLabel = countryLabel ?? tLocation("countryLabel")
  const resolvedStateLabel = stateLabel ?? tLocation("stateLabel")
  const resolvedHelperText = helperText ?? tLocation("helperText")
  const resolvedUnspecifiedLabel = unspecifiedLabel ?? tLocation("unspecified")
  const resolvedLoadCountriesError =
    loadCountriesErrorLabel ?? tLocation("loadCountriesError")
  const resolvedLoadStatesError = loadStatesErrorLabel ?? tLocation("loadStatesError")
  const [useGeoNamesApi, setUseGeoNamesApi] = useState(false)
  const [countryOptions, setCountryOptions] = useState<CountryOption[]>([])
  const [stateOptions, setStateOptions] = useState<StateOption[]>([])
  const [legacyStates, setLegacyStates] = useState<BundledState[]>([])
  const [loadingCountries, setLoadingCountries] = useState(true)
  const [loadingStates, setLoadingStates] = useState(false)
  const [loadError, setLoadError] = useState<"countries" | "states" | null>(null)

  const normalizedCountryCode = useMemo(() => normalizeCountryCode(countryCode) ?? "", [countryCode])
  const normalizedStateCode = useMemo(() => normalizeStateCode(stateCode) ?? "", [stateCode])

  useEffect(() => {
    let cancelled = false

    const loadCountries = async () => {
      setLoadingCountries(true)
      setLoadError(null)
      try {
        const status = await getLocationCatalogStatus()
        if (cancelled) return

        if (status.hasData) {
          const countries = await fetchAllLocationCountries()
          if (cancelled) return
          if (countries.length > 0) {
            setUseGeoNamesApi(true)
            const mapped = countries.map((country) => ({
              iso2: country.iso2.toUpperCase(),
              label: resolveCountryDisplayLabel(country.iso2, country.names.display, locale),
            }))
            setCountryOptions(mapped.sort((a, b) => a.label.localeCompare(b.label, collatorLocaleTag(locale))))
            return
          }
        }

        setUseGeoNamesApi(false)
        const mapped = getBundledCountryOptions(locale)
        if (mapped.length === 0) {
          setCountryOptions([])
          setLoadError("countries")
          return
        }
        setCountryOptions(mapped)
      } catch {
        if (cancelled) return
        setUseGeoNamesApi(false)
        const mapped = getBundledCountryOptions(locale)
        if (mapped.length === 0) {
          setCountryOptions([])
          setLoadError("countries")
          return
        }
        setCountryOptions(mapped)
      } finally {
        if (!cancelled) setLoadingCountries(false)
      }
    }

    void loadCountries()

    return () => {
      cancelled = true
    }
  }, [locale])

  useEffect(() => {
    if (!normalizedCountryCode) {
      setStateOptions([])
      setLegacyStates([])
      setLoadingStates(false)
      return
    }

    let cancelled = false

    const applyBundledStates = async () => {
      const nextStates = await getBundledStatesOfCountry(normalizedCountryCode)
      if (cancelled) return false
      const mapped = nextStates
        .map((state) => ({
          code: state.iso2.toUpperCase(),
          label: formatVacancyStateLabel(state, normalizedCountryCode),
        }))
        .filter((state) => state.code && state.label)
        .sort((a, b) => a.label.localeCompare(b.label, "es"))
      setLegacyStates(nextStates)
      setStateOptions(mapped)
      return mapped.length > 0
    }

    const loadStates = async () => {
      setLoadingStates(true)
      setLoadError(null)
      try {
        if (useGeoNamesApi) {
          try {
            const divisions = await fetchAllLocationDivisions({
              countryIso2: normalizedCountryCode,
              level: 1,
            })
            if (cancelled) return
            const mapped = divisions
              .map((division) => ({
                code: (division.shortCode || division.adminCode).toUpperCase(),
                label: (division.names?.display ?? "").trim(),
              }))
              .filter((state) => state.code && state.label)
              .sort((a, b) => a.label.localeCompare(b.label, "es"))
            if (mapped.length > 0) {
              setStateOptions(mapped)
              setLegacyStates([])
              return
            }
          } catch {
            // GeoNames empty or offline: use the packaged catalog (same-origin).
          }
        }

        const loadedBundled = await applyBundledStates()
        if (cancelled) return
        if (!loadedBundled) setLoadError("states")
      } catch {
        if (cancelled) return
        setStateOptions([])
        setLegacyStates([])
        setLoadError("states")
      } finally {
        if (!cancelled) setLoadingStates(false)
      }
    }

    void loadStates()

    return () => {
      cancelled = true
    }
  }, [normalizedCountryCode, useGeoNamesApi])

  const handleCountryChange = (nextCountryCode: string) => {
    onChange({
      countryCode: nextCountryCode,
      stateCode: "",
    })
  }

  const handleStateChange = (nextStateCode: string) => {
    onChange({
      countryCode: normalizedCountryCode,
      stateCode: nextStateCode,
    })
  }

  const countryOptionsWithSelection = useMemo(() => {
    if (
      normalizedCountryCode &&
      !countryOptions.some((country) => country.iso2 === normalizedCountryCode)
    ) {
      return [
        {
          iso2: normalizedCountryCode,
          label: formatVacancyCountryLabel(normalizedCountryCode) || normalizedCountryCode,
        },
        ...countryOptions,
      ]
    }
    return countryOptions
  }, [countryOptions, normalizedCountryCode])

  const stateOptionsWithSelection = useMemo(() => {
    if (
      normalizedStateCode &&
      !stateOptions.some((state) => state.code === normalizedStateCode)
    ) {
      const legacyState = legacyStates.find(
        (state) => state.iso2.toUpperCase() === normalizedStateCode
      )
      return [
        {
          code: normalizedStateCode,
          label: legacyState
            ? formatVacancyStateLabel(legacyState, normalizedCountryCode)
            : normalizedStateCode,
        },
        ...stateOptions,
      ]
    }
    return stateOptions
  }, [stateOptions, legacyStates, normalizedCountryCode, normalizedStateCode])

  const loadErrorLabel =
    loadError === "countries"
      ? resolvedLoadCountriesError
      : loadError === "states"
        ? resolvedLoadStatesError
        : null

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor={countrySelectId} className="font-sans text-sm font-medium text-foreground">
            {resolvedCountryLabel}
          </label>
          <select
            id={countrySelectId}
            value={normalizedCountryCode}
            onChange={(event) => handleCountryChange(event.target.value)}
            className={selectClassName}
            aria-label={resolvedCountryLabel}
            disabled={disabled || loadingCountries}
          >
            <option value="">{resolvedUnspecifiedLabel}</option>
            {countryOptionsWithSelection.map((country) => (
              <option key={country.iso2} value={country.iso2}>
                {country.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={stateSelectId} className="font-sans text-sm font-medium text-foreground">
            {resolvedStateLabel}
          </label>
          <select
            id={stateSelectId}
            value={normalizedStateCode}
            onChange={(event) => handleStateChange(event.target.value)}
            className={selectClassName}
            aria-label={resolvedStateLabel}
            aria-busy={loadingStates}
            disabled={disabled || !normalizedCountryCode}
          >
            <option value="">{resolvedUnspecifiedLabel}</option>
            {stateOptionsWithSelection.map((state) => (
              <option key={state.code} value={state.code}>
                {state.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {resolvedHelperText ? (
        <p className="font-sans text-xs text-muted-foreground">{resolvedHelperText}</p>
      ) : null}

      {loadErrorLabel ? (
        <p className="font-sans text-xs text-amber-700" role="status">
          {loadErrorLabel}
        </p>
      ) : null}
    </div>
  )
}
