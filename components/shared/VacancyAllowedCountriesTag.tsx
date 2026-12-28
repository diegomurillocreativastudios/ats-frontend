"use client"

import { Globe2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  ALLOWED_COUNTRIES_TAG_VISIBLE,
  allowedCountryNames,
} from "@/lib/vacancies/allowed-countries"

interface VacancyAllowedCountriesTagProps {
  isOpenToAllCountries?: boolean
  allowedCountryCodes?: string[]
  className?: string
  /** Hide the built-in icon when the parent renders its own (e.g. a facts grid). */
  hideIcon?: boolean
}

/** Public "available in" tag: first 3 country names + "+N", full list on hover/focus. */
export function VacancyAllowedCountriesTag({
  isOpenToAllCountries,
  allowedCountryCodes = [],
  className,
  hideIcon = false,
}: VacancyAllowedCountriesTagProps) {
  const t = useTranslations("PublicOpportunities.allowedCountries")
  const locale = useLocale()
  const open = isOpenToAllCountries === true
  if (!open && allowedCountryCodes.length === 0) return null

  const names = open ? [] : allowedCountryNames(allowedCountryCodes, locale)
  const visible = names.slice(0, ALLOWED_COUNTRIES_TAG_VISIBLE).join(", ")
  const extra = names.length - ALLOWED_COUNTRIES_TAG_VISIBLE
  const text = open
    ? t("worldwide")
    : extra > 0
      ? t("availableInMore", { countries: visible, count: extra })
      : t("availableIn", { countries: visible })
  const fullTitle = open ? undefined : t("availableIn", { countries: names.join(", ") })

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-2 text-sm text-muted-foreground ${className ?? ""}`}
      title={fullTitle}
      tabIndex={fullTitle ? 0 : undefined}
      aria-label={fullTitle}
    >
      {hideIcon ? null : (
        <Globe2 className="h-3.5 w-3.5 shrink-0 text-ats-terracotta" aria-hidden />
      )}
      <span className="min-w-0">{text}</span>
    </span>
  )
}
