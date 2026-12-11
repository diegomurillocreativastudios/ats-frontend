import type { AdminOpsUsageFilters } from "@/lib/api/admin-ops"

const DAY_MS = 24 * 60 * 60 * 1000
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export interface OpsDateRangeInput {
  /** yyyy-MM-dd (día UTC inclusivo). */
  dateFrom?: string
  /** yyyy-MM-dd (día UTC inclusivo en la UI). */
  dateTo?: string
}

function parseDateOnly(value: string | undefined): Date | null {
  const v = (value ?? "").trim()
  if (!DATE_ONLY.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Convierte filtros de UI (`yyyy-MM-dd`, "hasta" inclusivo) al contrato de la API
 * (`from` inclusivo, `to` exclusivo al día siguiente, ISO UTC). Sin fechas, el backend usa 30 días.
 */
export function buildOpsApiFilters(input: OpsDateRangeInput): AdminOpsUsageFilters {
  const from = parseDateOnly(input.dateFrom)
  const to = parseDateOnly(input.dateTo)
  return {
    from: from ? from.toISOString() : undefined,
    to: to ? new Date(to.getTime() + DAY_MS).toISOString() : undefined,
  }
}

export function isOpsRangeInvalid(input: OpsDateRangeInput): boolean {
  const from = parseDateOnly(input.dateFrom)
  const to = parseDateOnly(input.dateTo)
  if (!from || !to) return false
  return from.getTime() > to.getTime()
}

export function formatOpsCount(value: number, locale?: string): string {
  const safe = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat(locale).format(safe)
}

/** Tasa en [0, 1] formateada como porcentaje con 1 decimal. */
export function formatOpsFailureRate(value: number, locale?: string): string {
  const safe = Number.isFinite(value) ? value : 0
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(safe)
}

/** Duración en milisegundos formateada en segundos con 1 decimal. */
export function formatOpsDurationSeconds(ms: number, locale?: string): string {
  const safe = Number.isFinite(ms) ? ms / 1000 : 0
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(safe)
  return `${formatted} s`
}

/** Día calendario UTC para ejes y tooltips; usa timeZone: "UTC" para no desplazar el día en UTC-6. */
export function formatOpsUtcDay(iso: string, locale?: string): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(date)
}

/** Timestamp UTC formateado en zona local para fechas de apertura/resolución de avisos. */
export function formatOpsUtcTimestamp(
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
