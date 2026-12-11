import { apiClient } from "@/lib/api"

/**
 * Admin operational AI metrics and alerts API (solo rol Admin; 403 para otros roles).
 * - GET /api/admin/ops/usage?from&to
 * - GET /api/admin/ops/alerts
 *
 * `from` es inclusivo y `to` exclusivo (ISO UTC).
 */

export const ADMIN_OPS_PATH = "/api/admin/ops"

export interface AdminOpsUsageFilters {
  /** ISO UTC, inclusivo. */
  from?: string
  /** ISO UTC, exclusivo. */
  to?: string
}

export interface AdminOpsUsageTotals {
  totalCalls: number
  failedCalls: number
  /** Proporción en [0, 1]. */
  failureRate: number
  averageDurationMs: number
  maxDurationMs: number
}

export interface AdminOpsUsageDailyItem {
  /** Día calendario UTC (ISO). */
  day: string
  totalCalls: number
  failedCalls: number
  averageDurationMs: number
}

export interface AdminOpsUsage {
  fromUtc: string
  toUtc: string
  totals: AdminOpsUsageTotals
  series: AdminOpsUsageDailyItem[]
}

export type AdminOpsAlertStatus = "open" | "resolved"

export interface AdminOpsAlert {
  code: string
  status: AdminOpsAlertStatus
  message: string
  observedValue: number
  threshold: number
  openedAtUtc: string
  resolvedAtUtc: string | null
}

function rec(value: unknown): Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function str(value: unknown): string {
  return value == null ? "" : String(value)
}

function optStr(value: unknown): string | null {
  const s = str(value).trim()
  return s === "" ? null : s
}

export function buildAdminOpsQuery(filters: AdminOpsUsageFilters = {}): string {
  const sp = new URLSearchParams()
  const from = (filters.from ?? "").trim()
  const to = (filters.to ?? "").trim()
  if (from !== "") sp.set("from", from)
  if (to !== "") sp.set("to", to)
  const q = sp.toString()
  return q ? `?${q}` : ""
}

export function mapAdminOpsUsageDailyItem(raw: unknown): AdminOpsUsageDailyItem {
  const r = rec(raw)
  return {
    day: str(r.day ?? r.Day),
    totalCalls: num(r.totalCalls ?? r.TotalCalls),
    failedCalls: num(r.failedCalls ?? r.FailedCalls),
    averageDurationMs: num(r.averageDurationMs ?? r.AverageDurationMs),
  }
}

export function mapAdminOpsUsage(raw: unknown): AdminOpsUsage {
  const r = rec(raw)
  const totalsRaw = rec(r.totals ?? r.Totals)
  const seriesRaw = r.series ?? r.Series
  return {
    fromUtc: str(r.fromUtc ?? r.FromUtc),
    toUtc: str(r.toUtc ?? r.ToUtc),
    totals: {
      totalCalls: num(totalsRaw.totalCalls ?? totalsRaw.TotalCalls),
      failedCalls: num(totalsRaw.failedCalls ?? totalsRaw.FailedCalls),
      failureRate: num(totalsRaw.failureRate ?? totalsRaw.FailureRate),
      averageDurationMs: num(
        totalsRaw.averageDurationMs ?? totalsRaw.AverageDurationMs
      ),
      maxDurationMs: num(totalsRaw.maxDurationMs ?? totalsRaw.MaxDurationMs),
    },
    series: Array.isArray(seriesRaw)
      ? seriesRaw.map(mapAdminOpsUsageDailyItem)
      : [],
  }
}

export function mapAdminOpsAlert(raw: unknown): AdminOpsAlert {
  const r = rec(raw)
  const rawStatus = str(r.status ?? r.Status).trim().toLowerCase()
  const status: AdminOpsAlertStatus =
    rawStatus === "resolved" ? "resolved" : "open"
  return {
    code: str(r.code ?? r.Code),
    status,
    message: str(r.message ?? r.Message),
    observedValue: num(r.observedValue ?? r.ObservedValue),
    threshold: num(r.threshold ?? r.Threshold),
    openedAtUtc: str(r.openedAtUtc ?? r.OpenedAtUtc),
    resolvedAtUtc: optStr(r.resolvedAtUtc ?? r.ResolvedAtUtc),
  }
}

export function mapAdminOpsAlerts(raw: unknown): AdminOpsAlert[] {
  return Array.isArray(raw) ? raw.map(mapAdminOpsAlert) : []
}

export async function fetchAdminOpsUsage(
  filters: AdminOpsUsageFilters = {}
): Promise<AdminOpsUsage> {
  const raw = await apiClient.get(
    `${ADMIN_OPS_PATH}/usage${buildAdminOpsQuery(filters)}`
  )
  return mapAdminOpsUsage(raw)
}

export async function fetchAdminOpsAlerts(): Promise<AdminOpsAlert[]> {
  const raw = await apiClient.get(`${ADMIN_OPS_PATH}/alerts`)
  return mapAdminOpsAlerts(raw)
}
