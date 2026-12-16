import { formatPhoneSvDisplay } from "@/lib/formatPhoneSv"
import { readCandidateHired } from "@/lib/rrhh/candidate-hired"
import {
  getCandidateId,
  isPersonInIdentitySet,
  type VacancyApplicantLike,
} from "@/lib/rrhh/vacancy-pipeline-stats"

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null
  }
  return value as Record<string, unknown>
}

function readTrimmedString(...values: unknown[]): string | null {
  for (const value of values) {
    if (value == null) continue
    const text = String(value).trim()
    if (text !== "") return text
  }
  return null
}

function readExpectedSalaryUsd(
  root: Record<string, unknown>,
  personalInfo: Record<string, unknown> | null
): number | null {
  const raw =
    root.expectedSalaryUsd ??
    root.ExpectedSalaryUsd ??
    personalInfo?.expectedSalaryUsd ??
    personalInfo?.ExpectedSalaryUsd
  if (raw == null || raw === "") return null
  const amount = typeof raw === "number" ? raw : Number(raw)
  if (!Number.isFinite(amount) || amount < 0) return null
  return amount
}

/**
 * Maps a bank candidate from `GET /api/recruiter/candidates/all` into the
 * match-card shape used by vacancy search results. Returns `null` when there
 * is no document id (preliminary analysis cannot run without it).
 */
export function mapBankCandidateToMatchCard(
  item: unknown
): VacancyApplicantLike | null {
  const root = asRecord(item)
  if (!root) return null

  const document = asRecord(root.document)
  const personalInfo = asRecord(root.personalInfo)
  const candidateDocumentId = readTrimmedString(
    document?.id,
    root.documentId,
    root.candidateDocumentId
  )
  if (!candidateDocumentId) return null

  const candidateProfileId = readTrimmedString(
    root.id,
    root.profileId,
    root.candidateProfileId
  )
  const name = readTrimmedString(personalInfo?.name, root.name)
  const email = readTrimmedString(personalInfo?.email, root.email)
  const phoneRaw = readTrimmedString(personalInfo?.phone, root.phone)
  const phone =
    phoneRaw != null ? formatPhoneSvDisplay(phoneRaw) : null
  const uploadedAt = readTrimmedString(
    document?.uploadedAt,
    root.uploadedAt
  )
  const expectedSalaryUsd = readExpectedSalaryUsd(root, personalInfo)

  const mapped: VacancyApplicantLike & { expectedSalaryUsd?: number } = {
    candidateDocumentId,
    candidateProfileId: candidateProfileId ?? null,
    id: candidateProfileId ?? candidateDocumentId,
    name: name ?? null,
    email: email ?? null,
    phone: phone === "—" ? null : phone,
    uploadedAt: uploadedAt ?? null,
    hired: readCandidateHired(root),
  }
  if (expectedSalaryUsd != null) {
    mapped.expectedSalaryUsd = expectedSalaryUsd
  }
  return mapped
}

export type BuildManualSearchResultsInput = {
  pool: readonly VacancyApplicantLike[]
  query: string
  selectedIds: Set<string>
  excludedKeys: Set<string>
}

/**
 * Builds the manual search list: selected candidates first (sticky, in
 * selection order), then the rest of the pool (already filtered by the
 * server when query is non-empty). Empty query returns only the selected
 * sticky set.
 */
export function buildManualSearchResults({
  pool,
  query,
  selectedIds,
  excludedKeys,
}: BuildManualSearchResultsInput): VacancyApplicantLike[] {
  const byId = new Map<string, VacancyApplicantLike>()
  for (let index = 0; index < pool.length; index += 1) {
    const match = pool[index]
    if (isPersonInIdentitySet(match, excludedKeys)) continue
    const id = getCandidateId(match, index)
    if (!byId.has(id)) byId.set(id, match)
  }

  const selected: VacancyApplicantLike[] = []
  const selectedSeen = new Set<string>()
  for (const id of selectedIds) {
    const match = byId.get(id)
    if (!match || selectedSeen.has(id)) continue
    selectedSeen.add(id)
    selected.push(match)
  }

  const q = query.trim()
  if (!q) return selected

  const matches: VacancyApplicantLike[] = []
  for (const [id, match] of byId) {
    if (selectedSeen.has(id)) continue
    matches.push(match)
  }

  return [...selected, ...matches]
}
