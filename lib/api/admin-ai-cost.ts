import { apiClient } from "@/lib/api"

/**
 * Admin AI cost audit API (solo rol Admin; 403 para otros roles).
 * - GET /api/admin/ai-cost/overview?from&to&companyId
 * - GET /api/admin/ai-cost/modules/{module}?from&to&companyId&page&pageSize
 * - GET /api/admin/ai-cost/monthly?from&to&companyId
 *
 * `from` es inclusivo y `to` exclusivo (ISO UTC). Los importes son estimados.
 */

export const AI_COST_PATH = "/api/admin/ai-cost"
export const AI_COST_UNCLASSIFIED_MODULE = "unclassified"
export const AI_COST_REPORT_KEY = "ai-cost-audit"
export const AI_COST_DETAIL_PAGE_SIZE_DEFAULT = 25
export const AI_COST_DETAIL_PAGE_SIZE_MAX = 100

export interface AiCostFilters {
  /** ISO UTC, inclusivo. */
  from?: string
  /** ISO UTC, exclusivo. */
  to?: string
  companyId?: string
}

export interface AiCostModuleSummary {
  module: string
  label: string
  totalCalls: number
  failedCalls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedCost: number
}

export interface AiCostOverview {
  fromUtc: string
  toUtc: string
  companyId: string | null
  currency: string
  totalCalls: number
  totalTokens: number
  totalEstimatedCost: number
  modules: AiCostModuleSummary[]
}

export interface AiCostModuleItem {
  referenceType: string
  referenceId: string | null
  title: string
  companyId: string | null
  companyName: string | null
  actorUserId: string | null
  actorName: string | null
  firstUsedAtUtc: string | null
  lastUsedAtUtc: string | null
  totalCalls: number
  failedCalls: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  estimatedCost: number
}

export interface AiCostModuleDetail {
  module: string
  label: string
  currency: string
  page: number
  pageSize: number
  totalItems: number
  totalEstimatedCost: number
  items: AiCostModuleItem[]
}

export interface AiCostMonthlyItem {
  /** Primer día del mes en UTC. */
  month: string
  companyId: string | null
  companyName: string | null
  totalCalls: number
  totalTokens: number
  estimatedCost: number
}

export interface AiCostMonthly {
  fromUtc: string
  toUtc: string
  currency: string
  items: AiCostMonthlyItem[]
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

export function buildAiCostQuery(
  params: Record<string, string | number | undefined | null>
): string {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue
    const s = String(value).trim()
    if (s === "") continue
    sp.set(key, s)
  }
  const q = sp.toString()
  return q ? `?${q}` : ""
}

function filtersQuery(filters: AiCostFilters) {
  return {
    from: filters.from,
    to: filters.to,
    companyId: filters.companyId,
  }
}

export function mapAiCostModuleSummary(raw: unknown): AiCostModuleSummary {
  const r = rec(raw)
  return {
    module: str(r.module ?? r.Module),
    label: str(r.label ?? r.Label),
    totalCalls: num(r.totalCalls ?? r.TotalCalls),
    failedCalls: num(r.failedCalls ?? r.FailedCalls),
    inputTokens: num(r.inputTokens ?? r.InputTokens),
    outputTokens: num(r.outputTokens ?? r.OutputTokens),
    totalTokens: num(r.totalTokens ?? r.TotalTokens),
    estimatedCost: num(r.estimatedCost ?? r.EstimatedCost),
  }
}

export function mapAiCostOverview(raw: unknown): AiCostOverview {
  const r = rec(raw)
  const modulesRaw = r.modules ?? r.Modules
  return {
    fromUtc: str(r.fromUtc ?? r.FromUtc),
    toUtc: str(r.toUtc ?? r.ToUtc),
    companyId: optStr(r.companyId ?? r.CompanyId),
    currency: str(r.currency ?? r.Currency) || "USD",
    totalCalls: num(r.totalCalls ?? r.TotalCalls),
    totalTokens: num(r.totalTokens ?? r.TotalTokens),
    totalEstimatedCost: num(r.totalEstimatedCost ?? r.TotalEstimatedCost),
    modules: Array.isArray(modulesRaw)
      ? modulesRaw.map(mapAiCostModuleSummary)
      : [],
  }
}

export function mapAiCostModuleItem(raw: unknown): AiCostModuleItem {
  const r = rec(raw)
  return {
    referenceType: str(r.referenceType ?? r.ReferenceType),
    referenceId: optStr(r.referenceId ?? r.ReferenceId),
    title: str(r.title ?? r.Title),
    companyId: optStr(r.companyId ?? r.CompanyId),
    companyName: optStr(r.companyName ?? r.CompanyName),
    actorUserId: optStr(r.actorUserId ?? r.ActorUserId),
    actorName: optStr(r.actorName ?? r.ActorName),
    firstUsedAtUtc: optStr(r.firstUsedAtUtc ?? r.FirstUsedAtUtc),
    lastUsedAtUtc: optStr(r.lastUsedAtUtc ?? r.LastUsedAtUtc),
    totalCalls: num(r.totalCalls ?? r.TotalCalls),
    failedCalls: num(r.failedCalls ?? r.FailedCalls),
    inputTokens: num(r.inputTokens ?? r.InputTokens),
    outputTokens: num(r.outputTokens ?? r.OutputTokens),
    totalTokens: num(r.totalTokens ?? r.TotalTokens),
    estimatedCost: num(r.estimatedCost ?? r.EstimatedCost),
  }
}

export function mapAiCostModuleDetail(raw: unknown): AiCostModuleDetail {
  const r = rec(raw)
  const itemsRaw = r.items ?? r.Items
  return {
    module: str(r.module ?? r.Module),
    label: str(r.label ?? r.Label),
    currency: str(r.currency ?? r.Currency) || "USD",
    page: num(r.page ?? r.Page) || 1,
    pageSize: num(r.pageSize ?? r.PageSize) || AI_COST_DETAIL_PAGE_SIZE_DEFAULT,
    totalItems: num(r.totalItems ?? r.TotalItems),
    totalEstimatedCost: num(r.totalEstimatedCost ?? r.TotalEstimatedCost),
    items: Array.isArray(itemsRaw) ? itemsRaw.map(mapAiCostModuleItem) : [],
  }
}

export function mapAiCostMonthly(raw: unknown): AiCostMonthly {
  const r = rec(raw)
  const itemsRaw = r.items ?? r.Items
  return {
    fromUtc: str(r.fromUtc ?? r.FromUtc),
    toUtc: str(r.toUtc ?? r.ToUtc),
    currency: str(r.currency ?? r.Currency) || "USD",
    items: Array.isArray(itemsRaw)
      ? itemsRaw.map((item) => {
          const i = rec(item)
          return {
            month: str(i.month ?? i.Month),
            companyId: optStr(i.companyId ?? i.CompanyId),
            companyName: optStr(i.companyName ?? i.CompanyName),
            totalCalls: num(i.totalCalls ?? i.TotalCalls),
            totalTokens: num(i.totalTokens ?? i.TotalTokens),
            estimatedCost: num(i.estimatedCost ?? i.EstimatedCost),
          }
        })
      : [],
  }
}

export async function fetchAiCostOverview(
  filters: AiCostFilters = {}
): Promise<AiCostOverview> {
  const raw = await apiClient.get(
    `${AI_COST_PATH}/overview${buildAiCostQuery(filtersQuery(filters))}`
  )
  return mapAiCostOverview(raw)
}

export async function fetchAiCostModuleDetail(
  module: string,
  filters: AiCostFilters = {},
  paging: { page?: number; pageSize?: number } = {}
): Promise<AiCostModuleDetail> {
  const pageSize = Math.min(
    Math.max(1, Math.floor(paging.pageSize ?? AI_COST_DETAIL_PAGE_SIZE_DEFAULT)),
    AI_COST_DETAIL_PAGE_SIZE_MAX
  )
  const query = buildAiCostQuery({
    ...filtersQuery(filters),
    page: Math.max(1, Math.floor(paging.page ?? 1)),
    pageSize,
  })
  const raw = await apiClient.get(
    `${AI_COST_PATH}/modules/${encodeURIComponent(module)}${query}`
  )
  return mapAiCostModuleDetail(raw)
}

export async function fetchAiCostMonthly(
  filters: AiCostFilters = {}
): Promise<AiCostMonthly> {
  const raw = await apiClient.get(
    `${AI_COST_PATH}/monthly${buildAiCostQuery(filtersQuery(filters))}`
  )
  return mapAiCostMonthly(raw)
}
