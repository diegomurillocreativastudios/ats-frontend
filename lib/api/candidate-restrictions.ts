import { apiClient } from "@/lib/api"

/**
 * Cliente de restricciones de candidatos ("lista negra").
 * Spec: ats-backend docs/candidate-restrictions.md (CA-29 a CA-47 en el FE).
 */

export type RestrictionEffect = "Hide" | "Label"
export type RestrictionStatusFilter = "Active" | "Expired" | "Revoked"
export type RestrictionMatchStatus = "Pending" | "Confirmed" | "Dismissed"
export type RestrictionMatchField = "Email" | "NationalId" | "Phone"
export type RestrictionEventType = "Created" | "Revoked" | "Expired" | "MatchConfirmed" | "MatchDismissed"

export interface RestrictionReason {
  id: string
  name: string
  effect: RestrictionEffect
  requiresEndDate: boolean
  isActive: boolean
}

export interface CandidateRestriction {
  id: string
  candidateProfileId: string | null
  candidateName: string | null
  email: string | null
  nationalId: string | null
  phone: string | null
  reasonId: string
  reasonName: string
  effect: RestrictionEffect
  note: string | null
  endsOn: string | null
  createdByUserId: string
  createdByName: string | null
  createdAt: string
  isActive: boolean
  revokedAt: string | null
}

/** Resumen que viaja junto al candidato en lista, pipeline, ficha y calendario. */
export interface CandidateRestrictionSummary {
  restrictionId: string
  reasonName: string
  effect: RestrictionEffect
  endsOn: string | null
  createdByUserId: string
  createdAt: string
}

export interface RestrictionEvent {
  type: RestrictionEventType
  actorUserId: string | null
  actorName: string | null
  at: string
}

export interface RestrictionMatch {
  id: string
  restrictionId: string
  candidateProfileId: string
  candidateName: string | null
  restrictionReasonName: string | null
  matchedFields: RestrictionMatchField[]
  strength: "Strong" | "Weak"
  status: RestrictionMatchStatus
}

export interface CreateCandidateRestrictionBody {
  candidateProfileId?: string | null
  email?: string | null
  nationalId?: string | null
  phone?: string | null
  reasonId: string
  note?: string | null
  endsOn?: string | null
}

export interface CreateRestrictionReasonBody {
  name: string
  effect: RestrictionEffect
  requiresEndDate: boolean
}

export interface BulkRestrictionResult {
  succeeded: string[]
  failed: { candidateProfileId: string; code: string | null }[]
}

const BASE = "/api/recruiter/candidate-restrictions"
const ADMIN_REASONS = "/api/admin/restriction-reasons"

const str = (v: unknown): string => (v == null ? "" : String(v))
const optStr = (v: unknown): string | null => {
  const s = str(v).trim()
  return s === "" ? null : s
}
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

function mapReason(raw: unknown): RestrictionReason {
  const r = (raw ?? {}) as Record<string, unknown>
  return {
    id: str(r.id),
    name: str(r.name),
    effect: str(r.effect) === "Label" ? "Label" : "Hide",
    requiresEndDate: r.requiresEndDate === true,
    isActive: r.isActive !== false,
  }
}

function mapRestriction(raw: unknown): CandidateRestriction {
  const r = (raw ?? {}) as Record<string, unknown>
  return {
    id: str(r.id),
    candidateProfileId: optStr(r.candidateProfileId),
    candidateName: optStr(r.candidateName),
    email: optStr(r.email),
    nationalId: optStr(r.nationalId),
    phone: optStr(r.phone),
    reasonId: str(r.reasonId),
    reasonName: str(r.reasonName),
    effect: str(r.effect) === "Label" ? "Label" : "Hide",
    note: optStr(r.note),
    endsOn: optStr(r.endsOn),
    createdByUserId: str(r.createdByUserId),
    createdByName: optStr(r.createdByName),
    createdAt: str(r.createdAt),
    isActive: r.isActive !== false,
    revokedAt: optStr(r.revokedAt),
  }
}

/** Normaliza el resumen que el backend agrega a candidatos (`restriction`). */
export function readCandidateRestrictionSummary(raw: unknown): CandidateRestrictionSummary | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (!r.restrictionId) return null
  return {
    restrictionId: str(r.restrictionId),
    reasonName: str(r.reasonName),
    effect: str(r.effect) === "Label" ? "Label" : "Hide",
    endsOn: optStr(r.endsOn),
    createdByUserId: str(r.createdByUserId),
    createdAt: str(r.createdAt),
  }
}

function mapMatchedFields(raw: unknown): RestrictionMatchField[] {
  const parts = Array.isArray(raw) ? raw.map(String) : str(raw).split(",")
  return parts
    .map((p) => p.trim())
    .filter((p): p is RestrictionMatchField => p === "Email" || p === "NationalId" || p === "Phone")
}

function mapMatch(raw: unknown): RestrictionMatch {
  const m = (raw ?? {}) as Record<string, unknown>
  return {
    id: str(m.id),
    restrictionId: str(m.restrictionId),
    candidateProfileId: str(m.candidateProfileId),
    candidateName: optStr(m.candidateName),
    restrictionReasonName: optStr(m.restrictionReasonName),
    matchedFields: mapMatchedFields(m.matchedFields),
    strength: str(m.strength) === "Strong" ? "Strong" : "Weak",
    status: (str(m.status) || "Pending") as RestrictionMatchStatus,
  }
}

function mapEvent(raw: unknown): RestrictionEvent {
  const e = (raw ?? {}) as Record<string, unknown>
  return {
    type: str(e.type) as RestrictionEventType,
    actorUserId: optStr(e.actorUserId),
    actorName: optStr(e.actorName),
    at: str(e.at),
  }
}

/** Quita claves vacías para no mandar `""` al backend. */
function compact<T extends object>(body: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(body).filter(([, v]) => v != null && !(typeof v === "string" && v.trim() === "")),
  ) as Partial<T>
}

export async function listCandidateRestrictions(filter: {
  status: RestrictionStatusFilter
  reasonId?: string | null
}): Promise<CandidateRestriction[]> {
  const params = new URLSearchParams({ status: filter.status })
  if (filter.reasonId) params.set("reasonId", filter.reasonId)
  const data = await apiClient.get(`${BASE}?${params.toString()}`)
  return asArray(data).map(mapRestriction)
}

export async function listActiveRestrictionReasons(): Promise<RestrictionReason[]> {
  return asArray(await apiClient.get(`${BASE}/reasons`)).map(mapReason)
}

export async function createCandidateRestriction(body: CreateCandidateRestrictionBody): Promise<CandidateRestriction> {
  return mapRestriction(await apiClient.post(BASE, compact(body)))
}

export async function revokeCandidateRestriction(id: string, note?: string | null): Promise<CandidateRestriction> {
  return mapRestriction(await apiClient.post(`${BASE}/${encodeURIComponent(id)}/revoke`, compact({ note })))
}

export async function getCandidateRestrictionHistory(id: string): Promise<RestrictionEvent[]> {
  return asArray(await apiClient.get(`${BASE}/${encodeURIComponent(id)}/history`)).map(mapEvent)
}

export async function listRestrictionMatches(status: RestrictionMatchStatus): Promise<RestrictionMatch[]> {
  return asArray(await apiClient.get(`${BASE}/matches?status=${status}`)).map(mapMatch)
}

export async function confirmRestrictionMatch(id: string): Promise<void> {
  await apiClient.post(`${BASE}/matches/${encodeURIComponent(id)}/confirm`, {})
}

export async function dismissRestrictionMatch(id: string): Promise<void> {
  await apiClient.post(`${BASE}/matches/${encodeURIComponent(id)}/dismiss`, {})
}

export async function listAdminRestrictionReasons(): Promise<RestrictionReason[]> {
  return asArray(await apiClient.get(ADMIN_REASONS)).map(mapReason)
}

export async function createRestrictionReason(body: CreateRestrictionReasonBody): Promise<RestrictionReason> {
  return mapReason(await apiClient.post(ADMIN_REASONS, body))
}

export async function setRestrictionReasonActive(id: string, isActive: boolean): Promise<RestrictionReason> {
  return mapReason(await apiClient.patch(`${ADMIN_REASONS}/${encodeURIComponent(id)}/active`, { isActive }))
}

/** Código del contrato (`restriction_*`) de un error de la API, o `null`. */
export function readRestrictionErrorCode(err: unknown): string | null {
  if (!err || typeof err !== "object") return null
  const body = (err as { body?: unknown }).body
  if (!body || typeof body !== "object") return null
  const code = (body as { code?: unknown }).code
  return typeof code === "string" && code.trim() ? code.trim() : null
}

/** CA-39: el backend no tiene alta en lote; una alta por candidato, en orden. */
export async function restrictCandidatesBulk(
  candidateProfileIds: string[],
  body: Omit<CreateCandidateRestrictionBody, "candidateProfileId" | "email" | "nationalId" | "phone">,
): Promise<BulkRestrictionResult> {
  const result: BulkRestrictionResult = { succeeded: [], failed: [] }
  for (const candidateProfileId of candidateProfileIds) {
    try {
      await apiClient.post(BASE, compact({ candidateProfileId, ...body }))
      result.succeeded.push(candidateProfileId)
    } catch (err) {
      result.failed.push({ candidateProfileId, code: readRestrictionErrorCode(err) })
    }
  }
  return result
}
