/**
 * Global IPIP instrument catalog (admin / recruiter, read-only).
 *
 * BFF note: resolveBffUrl("/api/admin/...") → "/api/bff/api/admin/..."
 * is intentional (bridge prefix + backend path), not a double-prefix bug.
 */

import { apiClient, type ApiClientError } from "@/lib/api"

const INSTRUMENTS_PATH = "/api/admin/ipip/instruments"

export type IpipVersionStatus = "Draft" | "Published" | "Retired"

export interface IpipInstrumentSummary {
  id: string
  code: string
  name: string
  latestPublishedVersionLabel: string | null
  versionCount: number
}

export interface IpipInstrumentVersionSummary {
  id: string
  versionLabel: string
  status: IpipVersionStatus
  itemCount: number
  publishedAtUtc: string | null
  contentHash: string
  assessmentTestId: string | null
}

export interface IpipScale {
  key: string
  displayName: string
  sortOrder: number
  expectedItemCount: number
}

export interface IpipItem {
  itemCode: string
  prompt: string
  sortOrder: number
  scaleKey: string
  reverseScored: boolean
  weight: number
}

export interface IpipInstrumentVersionDetail {
  id: string
  versionLabel: string
  status: IpipVersionStatus
  scaleMin: number
  scaleMax: number
  instructions: string
  scales: IpipScale[]
  items: IpipItem[]
}

export function getIpipHttpStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null) return null
  if (!("status" in error)) return null
  const status = (error as ApiClientError).status
  return typeof status === "number" ? status : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null
}

function asNullableString(value: unknown): string | null {
  if (value == null) return null
  return typeof value === "string" ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function asBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null
}

const VERSION_STATUSES = new Set<IpipVersionStatus>([
  "Draft",
  "Published",
  "Retired",
])

function asVersionStatus(value: unknown): IpipVersionStatus | null {
  if (typeof value !== "string") return null
  return VERSION_STATUSES.has(value as IpipVersionStatus)
    ? (value as IpipVersionStatus)
    : null
}

export function normalizeIpipInstrument(
  raw: unknown,
): IpipInstrumentSummary | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  const code = asString(raw.code)
  const name = asString(raw.name)
  const versionCount = asNumber(raw.versionCount)
  if (!id || !code || !name || versionCount == null) return null
  return {
    id,
    code,
    name,
    latestPublishedVersionLabel: asNullableString(
      raw.latestPublishedVersionLabel,
    ),
    versionCount,
  }
}

export function normalizeIpipInstrumentsList(
  raw: unknown,
): IpipInstrumentSummary[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(normalizeIpipInstrument)
    .filter((row): row is IpipInstrumentSummary => row != null)
}

export function normalizeIpipVersionSummary(
  raw: unknown,
): IpipInstrumentVersionSummary | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  const versionLabel = asString(raw.versionLabel)
  const status = asVersionStatus(raw.status)
  const itemCount = asNumber(raw.itemCount)
  const contentHash = asString(raw.contentHash)
  if (!id || !versionLabel || !status || itemCount == null || contentHash == null) {
    return null
  }
  return {
    id,
    versionLabel,
    status,
    itemCount,
    publishedAtUtc: asNullableString(raw.publishedAtUtc),
    contentHash,
    assessmentTestId: asNullableString(raw.assessmentTestId),
  }
}

export function normalizeIpipVersionsList(
  raw: unknown,
): IpipInstrumentVersionSummary[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(normalizeIpipVersionSummary)
    .filter((row): row is IpipInstrumentVersionSummary => row != null)
}

function normalizeScale(raw: unknown): IpipScale | null {
  if (!isRecord(raw)) return null
  const key = asString(raw.key)
  const displayName = asString(raw.displayName)
  const sortOrder = asNumber(raw.sortOrder)
  const expectedItemCount = asNumber(raw.expectedItemCount)
  if (!key || !displayName || sortOrder == null || expectedItemCount == null) {
    return null
  }
  return { key, displayName, sortOrder, expectedItemCount }
}

function normalizeItem(raw: unknown): IpipItem | null {
  if (!isRecord(raw)) return null
  const itemCode = asString(raw.itemCode)
  const prompt = asString(raw.prompt)
  const sortOrder = asNumber(raw.sortOrder)
  const scaleKey = asString(raw.scaleKey)
  const reverseScored = asBoolean(raw.reverseScored)
  const weight = asNumber(raw.weight)
  if (
    !itemCode ||
    !prompt ||
    sortOrder == null ||
    !scaleKey ||
    reverseScored == null ||
    weight == null
  ) {
    return null
  }
  return { itemCode, prompt, sortOrder, scaleKey, reverseScored, weight }
}

export function normalizeIpipVersionDetail(
  raw: unknown,
): IpipInstrumentVersionDetail | null {
  if (!isRecord(raw)) return null
  const id = asString(raw.id)
  const versionLabel = asString(raw.versionLabel)
  const status = asVersionStatus(raw.status)
  const scaleMin = asNumber(raw.scaleMin)
  const scaleMax = asNumber(raw.scaleMax)
  const instructions = asString(raw.instructions)
  if (
    !id ||
    !versionLabel ||
    !status ||
    scaleMin == null ||
    scaleMax == null ||
    instructions == null
  ) {
    return null
  }
  const scales = Array.isArray(raw.scales)
    ? raw.scales
        .map(normalizeScale)
        .filter((row): row is IpipScale => row != null)
    : []
  const items = Array.isArray(raw.items)
    ? raw.items.map(normalizeItem).filter((row): row is IpipItem => row != null)
    : []
  return {
    id,
    versionLabel,
    status,
    scaleMin,
    scaleMax,
    instructions,
    scales,
    items,
  }
}

export async function listIpipInstruments(): Promise<IpipInstrumentSummary[]> {
  const raw = await apiClient.get(INSTRUMENTS_PATH)
  return normalizeIpipInstrumentsList(raw)
}

export async function listIpipInstrumentVersions(
  instrumentId: string,
): Promise<IpipInstrumentVersionSummary[]> {
  const raw = await apiClient.get(
    `${INSTRUMENTS_PATH}/${encodeURIComponent(instrumentId)}/versions`,
  )
  return normalizeIpipVersionsList(raw)
}

export async function getIpipInstrumentVersion(
  instrumentId: string,
  versionId: string,
): Promise<IpipInstrumentVersionDetail> {
  const raw = await apiClient.get(
    `${INSTRUMENTS_PATH}/${encodeURIComponent(instrumentId)}/versions/${encodeURIComponent(versionId)}`,
  )
  const detail = normalizeIpipVersionDetail(raw)
  if (!detail) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { message: "not_found" }
    throw err
  }
  return detail
}

export function truncateContentHash(
  hash: string,
  visibleChars = 12,
): string {
  if (hash.length <= visibleChars) return hash
  return hash.slice(0, visibleChars)
}

export interface IpipScaleGroup {
  scale: IpipScale | null
  key: string
  displayName: string
  items: IpipItem[]
}

/**
 * Groups items by scale key. Known scales keep sortOrder. Unknown scaleKey
 * items land in a trailing "ungrouped" bucket.
 */
export function groupIpipItemsByScale(
  scales: IpipScale[],
  items: IpipItem[],
  ungroupedLabel: string,
): IpipScaleGroup[] {
  const sortedScales = [...scales].sort((a, b) => a.sortOrder - b.sortOrder)
  const knownKeys = new Set(sortedScales.map((scale) => scale.key))
  const byKey = new Map<string, IpipItem[]>()

  for (const scale of sortedScales) {
    byKey.set(scale.key, [])
  }

  const ungrouped: IpipItem[] = []
  for (const item of items) {
    if (knownKeys.has(item.scaleKey)) {
      byKey.get(item.scaleKey)?.push(item)
    } else {
      ungrouped.push(item)
    }
  }

  const groups: IpipScaleGroup[] = sortedScales.map((scale) => ({
    scale,
    key: scale.key,
    displayName: scale.displayName,
    items: [...(byKey.get(scale.key) ?? [])].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    ),
  }))

  if (ungrouped.length > 0) {
    groups.push({
      scale: null,
      key: "__ungrouped__",
      displayName: ungroupedLabel,
      items: [...ungrouped].sort((a, b) => a.sortOrder - b.sortOrder),
    })
  }

  return groups
}
