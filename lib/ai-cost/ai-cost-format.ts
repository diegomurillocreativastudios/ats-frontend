import type { AiCostFilters } from "@/lib/api/admin-ai-cost"

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export interface AiCostDateRangeInput {
  /** yyyy-MM-dd (día local elegido por el usuario, tratado como día UTC). */
  dateFrom?: string
  /** yyyy-MM-dd, inclusivo en la UI. */
  dateTo?: string
  companyId?: string
}

/** Formatea costos con la moneda de la API y de 2 a 4 decimales. */
export function formatAiCost(
  value: number,
  currency: string,
  locale?: string
): string {
  const safe = Number.isFinite(value) ? value : 0
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency || "USD",
      currencyDisplay: "code",
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(safe)
  } catch {
    return `${safe.toFixed(2)} ${currency}`
  }
}

export function formatAiTokens(value: number, locale?: string): string {
  const safe = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat(locale).format(safe)
}

/** Convierte una fecha UTC de la API a la zona local solo para mostrar. */
export function formatAiUtcDate(
  iso: string | null | undefined,
  locale?: string
): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

/** Mes (primer día UTC) como "noviembre de 2026"; se muestra en UTC para no desplazar el mes. */
export function formatAiMonth(iso: string, locale?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso || "—"
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

function parseDateOnly(value: string | undefined): Date | null {
  const v = (value ?? "").trim()
  if (!DATE_ONLY.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Convierte filtros de UI (yyyy-MM-dd, "hasta" inclusivo) a los de la API
 * (`from` inclusivo, `to` exclusivo, ISO UTC). Sin fechas, el backend usa su default.
 */
export function buildAiCostApiFilters(input: AiCostDateRangeInput): AiCostFilters {
  const from = parseDateOnly(input.dateFrom)
  const to = parseDateOnly(input.dateTo)
  return {
    from: from ? from.toISOString() : undefined,
    to: to ? new Date(to.getTime() + DAY_MS).toISOString() : undefined,
    companyId: input.companyId?.trim() || undefined,
  }
}

/** Filtros del preview de reporte: clientId, dateFrom, dateTo (yyyy-MM-dd). */
export function buildAiCostReportFilters(
  input: AiCostDateRangeInput
): Record<string, string> {
  const filters: Record<string, string> = {}
  if (input.companyId?.trim()) filters.clientId = input.companyId.trim()
  if (parseDateOnly(input.dateFrom)) filters.dateFrom = input.dateFrom!.trim()
  if (parseDateOnly(input.dateTo)) filters.dateTo = input.dateTo!.trim()
  return filters
}

/** Valida el rango antes de llamar al backend (from >= to devuelve 400). */
export function isAiCostRangeInvalid(input: AiCostDateRangeInput): boolean {
  const from = parseDateOnly(input.dateFrom)
  const to = parseDateOnly(input.dateTo)
  return from != null && to != null && from.getTime() > to.getTime()
}
