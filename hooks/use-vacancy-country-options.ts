"use client"

import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"

import { useEffect, useState } from "react"
import { useLocale } from "next-intl"
import { fetchAllLocationCountries, getLocationCatalogStatus } from "@/lib/api/locations"
import { getBundledCountryOptions } from "@/lib/locations/bundled-catalog"
import { resolveCountryDisplayLabel } from "@/lib/profile-form-options"

export interface VacancyCountryOption {
  iso2: string
  label: string
}

/** Same country catalog as the vacancy location select (GeoNames API, bundled fallback). */
export function useVacancyCountryOptions(): { options: VacancyCountryOption[]; loading: boolean } {
  const locale = useLocale()
  const [options, setOptions] = useState<VacancyCountryOption[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const collator = collatorLocaleTag(locale)
    const applyBundledCatalog = () => {
      if (!cancelled) setOptions(getBundledCountryOptions(locale))
    }
    const load = async () => {
      try {
        const status = await getLocationCatalogStatus()
        if (status.hasData) {
          const countries = await fetchAllLocationCountries()
          if (cancelled) return
          if (countries.length > 0) {
            setOptions(
              countries
                .map((country) => ({
                  iso2: country.iso2.toUpperCase(),
                  label: resolveCountryDisplayLabel(country.iso2, country.names.display, locale),
                }))
                .sort((a, b) => a.label.localeCompare(b.label, collator))
            )
            return
          }
        }
        applyBundledCatalog()
      } catch {
        applyBundledCatalog()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [locale])

  return { options, loading }
}
