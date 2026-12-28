import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"
/**
 * Opciones para selects del formulario de perfil candidato (es-ES).
 */

export interface SelectOption {
  value: string
  label: string
}

/** Orden de regiones (sin mostrar títulos en UI): Norte América → Centro América → Sudamérica → Europa → resto. */
const NORTH_AMERICA_ISO2 = new Set<string>([
  "US",
  "CA",
  "MX",
  "GL",
  "BM",
  "PM",
  "AG",
  "AI",
  "AW",
  "BB",
  "BL",
  "BQ",
  "BS",
  "CU",
  "CW",
  "DM",
  "DO",
  "GD",
  "GP",
  "HT",
  "JM",
  "KN",
  "KY",
  "LC",
  "MF",
  "MQ",
  "MS",
  "PR",
  "SX",
  "TC",
  "TT",
  "VC",
  "VG",
  "VI",
])

const CENTRAL_AMERICA_ISO2 = new Set<string>(["BZ", "GT", "SV", "HN", "NI", "CR", "PA"])

const SOUTH_AMERICA_ISO2 = new Set<string>([
  "AR",
  "BO",
  "BR",
  "CL",
  "CO",
  "EC",
  "FK",
  "GF",
  "GY",
  "PY",
  "PE",
  "SR",
  "UY",
  "VE",
])

const EUROPE_ISO2 = new Set<string>([
  "AD",
  "AL",
  "AT",
  "AX",
  "BA",
  "BE",
  "BG",
  "BY",
  "CH",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FO",
  "FR",
  "GB",
  "GG",
  "GI",
  "GR",
  "HR",
  "HU",
  "IE",
  "IM",
  "IS",
  "IT",
  "JE",
  "LI",
  "LT",
  "LU",
  "LV",
  "MC",
  "MD",
  "ME",
  "MK",
  "MT",
  "NL",
  "NO",
  "PL",
  "PT",
  "RO",
  "RS",
  "RU",
  "SE",
  "SI",
  "SJ",
  "SK",
  "SM",
  "UA",
  "VA",
  "XK",
  "TR",
  "GE",
  "AM",
  "AZ",
])

function getCountryRegionOrder(iso2: string): number {
  const u = iso2.toUpperCase()
  if (NORTH_AMERICA_ISO2.has(u)) return 0
  if (CENTRAL_AMERICA_ISO2.has(u)) return 1
  if (SOUTH_AMERICA_ISO2.has(u)) return 2
  if (EUROPE_ISO2.has(u)) return 3
  return 4
}

function sortOptionsByRegionThenName(
  items: Array<{ sortKey: string; label: string }>,
  locale?: string | null,
): void {
  const collator = collatorLocaleTag(locale)
  items.sort((a, b) => {
    const rg = getCountryRegionOrder(a.sortKey) - getCountryRegionOrder(b.sortKey)
    if (rg !== 0) return rg
    return a.label.localeCompare(b.label, collator)
  })
}

function countryDisplayLocale(locale?: string | null): string {
  return collatorLocaleTag(locale)
}

/** Nombres preferidos en UI (ISO 3166-1 alpha-2 → etiqueta). */
const COUNTRY_LABEL_OVERRIDES: Record<string, string> = {
  QA: "Qatar",
}

/**
 * Etiqueta de país para selects y vistas (Intl es-ES + overrides de producto).
 */
export function resolveCountryDisplayLabel(
  iso2: string,
  intlOrApiLabel?: string | null,
  locale?: string | null,
): string {
  const upper = iso2.trim().toUpperCase()
  const override = COUNTRY_LABEL_OVERRIDES[upper]
  if (override) return override

  if (intlOrApiLabel != null && String(intlOrApiLabel).trim() !== "") {
    return String(intlOrApiLabel).trim()
  }

  const display = new Intl.DisplayNames([countryDisplayLocale(locale)], { type: "region" })
  try {
    return display.of(upper) ?? upper
  } catch {
    return upper
  }
}

/** Extras fuera de las regiones ya tipadas (Asia / Oceanía / África / Oriente Medio). */
const EXTRA_ISO2_FALLBACK = [
  "AU",
  "NZ",
  "JP",
  "CN",
  "IN",
  "KR",
  "TW",
  "HK",
  "SG",
  "TH",
  "VN",
  "PH",
  "ID",
  "MY",
  "PK",
  "BD",
  "AE",
  "SA",
  "QA",
  "IL",
  "EG",
  "ZA",
  "NG",
  "KE",
  "MA",
] as const

/**
 * ISO 3166-1 alpha-2 disponibles. En Node actual `Intl.supportedValuesOf("region")`
 * falla; usamos las regiones del producto + extras (incluye RU, BR, US, etc.).
 */
function getIso2RegionCodes(): string[] {
  try {
    const intl = Intl as typeof Intl & {
      supportedValuesOf?: (type: string) => string[]
    }
    if (typeof intl.supportedValuesOf === "function") {
      const codes = intl.supportedValuesOf("region").filter(
        (r): r is string => typeof r === "string" && r.length === 2 && /^[A-Z]{2}$/i.test(r)
      )
      if (codes.length > 0) return codes.map((c) => c.toUpperCase())
    }
  } catch {
    // Node / runtimes without region support.
  }

  return Array.from(
    new Set([
      ...NORTH_AMERICA_ISO2,
      ...CENTRAL_AMERICA_ISO2,
      ...SOUTH_AMERICA_ISO2,
      ...EUROPE_ISO2,
      ...EXTRA_ISO2_FALLBACK,
    ])
  )
}

const countryOptionsCache = new Map<string, SelectOption[]>()

/**
 * Países y territorios ISO 3166-1 alpha-2 con nombre en el idioma del ambiente (sin banderas).
 * Orden: Norte América, Centro América, América del Sur, Europa, resto (alfabético en cada grupo).
 */
export function getCountrySelectOptions(locale?: string | null): SelectOption[] {
  const cacheKey = countryDisplayLocale(locale)
  const cached = countryOptionsCache.get(cacheKey)
  if (cached) return cached

  const codes = getIso2RegionCodes()
  const display = new Intl.DisplayNames([cacheKey], { type: "region" })
  const seen = new Set<string>()
  const rows: Array<{ sortKey: string; label: string; value: string }> = []

  for (const code of codes) {
    const upper = code.toUpperCase()
    let name: string
    try {
      name = display.of(upper) ?? upper
    } catch {
      name = upper
    }
    name = resolveCountryDisplayLabel(upper, name, locale)
    if (!name || name === upper || seen.has(name)) continue
    seen.add(name)
    rows.push({ sortKey: upper, value: name, label: name })
  }

  sortOptionsByRegionThenName(rows, locale)

  const out: SelectOption[] = rows.map((r) => ({ value: r.value, label: r.label }))

  countryOptionsCache.set(cacheKey, out)
  return out
}

const countryIso2OptionsCache = new Map<string, SelectOption[]>()

/**
 * Misma lista que `getCountrySelectOptions`, pero `value` es ISO 3166-1 alpha-2 (p. ej. `SV`, `MX`) para APIs que exigen código.
 * Sin banderas; mismo orden regional.
 */
export function getCountryIso2SelectOptions(locale?: string | null): SelectOption[] {
  const cacheKey = countryDisplayLocale(locale)
  const cached = countryIso2OptionsCache.get(cacheKey)
  if (cached) return cached

  const codes = getIso2RegionCodes()
  const display = new Intl.DisplayNames([cacheKey], { type: "region" })
  const seen = new Set<string>()
  const rows: Array<{ sortKey: string; label: string; value: string }> = []

  for (const code of codes) {
    const upper = code.toUpperCase()
    if (seen.has(upper)) continue
    seen.add(upper)
    let name: string
    try {
      name = display.of(upper) ?? upper
    } catch {
      name = upper
    }
    name = resolveCountryDisplayLabel(upper, name, locale)
    rows.push({ sortKey: upper, value: upper, label: name })
  }

  sortOptionsByRegionThenName(rows, locale)

  const out: SelectOption[] = rows.map((r) => ({ value: r.value, label: r.label }))

  countryIso2OptionsCache.set(cacheKey, out)
  return out
}

/**
 * Texto para mostrar un `countryCode` ISO alpha-2 devuelto por el API (`null` = sin especificar).
 */
export function formatCountryCodeLabel(
  code: string | null | undefined,
  locale?: string | null,
): string {
  if (code == null || String(code).trim() === "") return "—"
  const upper = String(code).trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper)) return upper
  return resolveCountryDisplayLabel(upper, undefined, locale)
}

const stripDiacritics = (value: string): string =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")

/** Clave estable para buscar país (sin acentos, minúsculas, espacios colapsados). */
export function normalizeCountryLookupKey(value: string): string {
  return stripDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** Gentilicios / alias → ISO2 (misma lista que el canonicalizador del backend + alias US/SV). */
const GENTILIC_OR_ALIAS_TO_ISO2: Record<string, string> = {
  salvadoreño: "SV",
  salvadoreña: "SV",
  salvadoreno: "SV",
  salvadorena: "SV",
  salvadoran: "SV",
  salvadorian: "SV",
  elsalvador: "SV",
  guatemalteco: "GT",
  guatemalteca: "GT",
  guatemalan: "GT",
  hondureño: "HN",
  hondureña: "HN",
  hondureno: "HN",
  hondurena: "HN",
  honduran: "HN",
  nicaragüense: "NI",
  nicaraguense: "NI",
  nicaraguan: "NI",
  costarricense: "CR",
  costaricense: "CR",
  "costa rican": "CR",
  panameño: "PA",
  panameña: "PA",
  panameno: "PA",
  panamena: "PA",
  panamanian: "PA",
  mexicano: "MX",
  mexicana: "MX",
  mexican: "MX",
  estadounidense: "US",
  american: "US",
  usa: "US",
  "u s a": "US",
  "united states of america": "US",
  español: "ES",
  española: "ES",
  espanol: "ES",
  espanola: "ES",
  spanish: "ES",
  colombiano: "CO",
  colombiana: "CO",
  colombian: "CO",
}

let countrySelectLookupCache: Map<string, string> | null = null

function buildCountrySelectLookup(): Map<string, string> {
  const map = new Map<string, string>()
  const options = getCountrySelectOptions()
  const iso2Options = getCountryIso2SelectOptions()
  const displayEn = new Intl.DisplayNames(["en"], { type: "region" })

  const put = (rawKey: string, spanishLabel: string) => {
    const key = normalizeCountryLookupKey(rawKey)
    if (!key || map.has(key)) return
    map.set(key, spanishLabel)
  }

  for (const option of options) {
    put(option.value, option.value)
  }

  for (const option of iso2Options) {
    const iso2 = option.value
    const spanishLabel = option.label
    put(iso2, spanishLabel)
    put(spanishLabel, spanishLabel)
    try {
      const english = displayEn.of(iso2)
      if (english) put(english, spanishLabel)
    } catch {
      // Ignore invalid region codes.
    }
  }

  for (const [alias, iso2] of Object.entries(GENTILIC_OR_ALIAS_TO_ISO2)) {
    const spanishLabel =
      iso2Options.find((o) => o.value === iso2)?.label ??
      resolveCountryDisplayLabel(iso2)
    put(alias, spanishLabel)
  }

  return map
}

function getCountrySelectLookup(): Map<string, string> {
  if (!countrySelectLookupCache) {
    countrySelectLookupCache = buildCountrySelectLookup()
  }
  return countrySelectLookupCache
}

/**
 * Resuelve un valor libre del API/CV (inglés, ISO2, español o gentilicio) al
 * `value` del selector de perfil (nombre en español). Cadena vacía si no es un país.
 */
export function resolveCountrySelectValue(
  countryValue: string | null | undefined
): string {
  if (countryValue == null) return ""
  const raw = String(countryValue).trim()
  if (!raw) return ""

  const lookup = getCountrySelectLookup()
  const exact = lookup.get(normalizeCountryLookupKey(raw))
  if (exact) return exact

  // "San Salvador, El Salvador" → último segmento reconocible
  const segments = raw.split(/[,;|]/).map((s) => s.trim()).filter(Boolean)
  for (let i = segments.length - 1; i >= 0; i--) {
    const hit = lookup.get(normalizeCountryLookupKey(segments[i]))
    if (hit) return hit
  }

  return ""
}

/** Estado civil (valores en español para persistir en API). */
export const MARITAL_STATUS_OPTIONS: SelectOption[] = [
  { value: "Soltero/a", label: "Soltero/a" },
  { value: "Casado/a", label: "Casado/a" },
  { value: "Unión libre", label: "Unión libre" },
  { value: "Divorciado/a", label: "Divorciado/a" },
  { value: "Viudo/a", label: "Viudo/a" },
  { value: "Separado/a", label: "Separado/a" },
]

/** Género */
export const GENDER_OPTIONS: SelectOption[] = [
  { value: "Masculino", label: "Masculino" },
  { value: "Femenino", label: "Femenino" },
]

/**
 * Disponibilidad laboral (perfil y preferencias).
 */
export const AVAILABILITY_OPTIONS: SelectOption[] = [
  { value: "Inmediata", label: "Inmediata" },
  { value: "En 15 días o menos", label: "En 15 días o menos" },
  { value: "En 1 mes", label: "En 1 mes" },
  { value: "En 2 meses o más", label: "En 2 meses o más" },
  { value: "A convenir", label: "A convenir" },
  { value: "Según propuesta", label: "Según propuesta" },
]

/**
 * Traductor acotado para labels de opciones del formulario de perfil.
 *
 * Etapa 5D (i18n): solo se traduce el LABEL visible. El `value` canónico en
 * español (el que persiste el backend) NO cambia, por lo que el payload y las
 * validaciones de negocio quedan intactos.
 */
export type ProfileOptionTranslator = (key: string) => string

/** Estado civil con label traducible; `value` canónico (es) preservado. */
export function getMaritalStatusOptions(t: ProfileOptionTranslator): SelectOption[] {
  return [
    { value: "Soltero/a", label: t("options.maritalStatus.single") },
    { value: "Casado/a", label: t("options.maritalStatus.married") },
    { value: "Unión libre", label: t("options.maritalStatus.freeUnion") },
    { value: "Divorciado/a", label: t("options.maritalStatus.divorced") },
    { value: "Viudo/a", label: t("options.maritalStatus.widowed") },
    { value: "Separado/a", label: t("options.maritalStatus.separated") },
  ]
}

/** Género con label traducible; `value` canónico (es) preservado. */
export function getGenderOptions(t: ProfileOptionTranslator): SelectOption[] {
  return [
    { value: "Masculino", label: t("options.gender.male") },
    { value: "Femenino", label: t("options.gender.female") },
  ]
}

/** Disponibilidad con label traducible; `value` canónico (es) preservado. */
export function getAvailabilityOptions(t: ProfileOptionTranslator): SelectOption[] {
  return [
    { value: "Inmediata", label: t("options.availability.immediate") },
    { value: "En 15 días o menos", label: t("options.availability.within15Days") },
    { value: "En 1 mes", label: t("options.availability.within1Month") },
    { value: "En 2 meses o más", label: t("options.availability.within2MonthsOrMore") },
    { value: "A convenir", label: t("options.availability.toBeAgreed") },
    { value: "Según propuesta", label: t("options.availability.perProposal") },
  ]
}

/**
 * Formatea el label visible de una opción legacy a partir de su valor crudo.
 * Etapa 5E (i18n): permite traducir el sufijo «(valor actual)» con `t()` sin
 * tocar el `value` canónico. Por defecto mantiene el texto en español para
 * consumers no migrados.
 */
export type LegacyOptionLabelFormatter = (value: string) => string

const defaultLegacyOptionLabel: LegacyOptionLabelFormatter = (value) =>
  `${value} (valor actual)`

/**
 * Si el valor guardado no coincide con ninguna opción (texto libre previo), mostrarlo como opción extra.
 * El `value` permanece intacto (canónico); solo el `label` es traducible vía `formatLegacyLabel`.
 */
export function mergeLegacySelectOption(
  options: SelectOption[],
  currentValue: string,
  formatLegacyLabel: LegacyOptionLabelFormatter = defaultLegacyOptionLabel
): SelectOption[] {
  const t = currentValue.trim()
  if (!t) return options
  if (options.some((o) => o.value === t)) return options
  return [{ value: t, label: formatLegacyLabel(t) }, ...options]
}
