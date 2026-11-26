import { apiClient } from "@/lib/api"
import { buildSafeLogoDataUri } from "@/lib/safe-logo-data-uri"
import { formatCountryCodeLabel } from "@/lib/profile-form-options"
import { formatRequirementKey } from "@/lib/vacancies/format-requirement-key"
import { readVacancyAllowedCountries } from "@/lib/vacancies/allowed-countries"
import { normalizeCountryCode, readVacancyStateCode } from "@/lib/vacancies/vacancy-location"
import {
  isVacancyGuid,
  readPublicSlug,
} from "@/lib/vacancies/vacancy-public-path"
import {
  getVacancyDepartmentSummary,
  getVacancyModalitySummary,
  type VacancyCatalogSummary,
} from "@/lib/vacancy-catalogs"
import {
  readVacancyDataProtectionLaws,
  type VacancyDataProtectionLaw,
} from "@/lib/vacancies/vacancy-data-protection-laws"

export interface OpportunityFilterOption {
  id: string
  code: string
  displayName: string
  count?: number
}

/** Page size for the public opportunities list (`GET /api/vacantes`). */
export const PUBLIC_OPPORTUNITIES_PAGE_SIZE = 10

export interface OpportunityListFilters {
  departmentId?: string
  departmentCode?: string
  modalityId?: string
  modalityCode?: string
  vacanteName?: string
  search?: string
  countryCode?: string
  country?: string
  page?: number
  /** Sent only on the API request; not mirrored to the browser URL. */
  pageSize?: number
  /** Sent only on the API request; not mirrored to the browser URL. */
  filter?: "openVacancies"
}

export interface OpportunityCompanyLogo {
  logoFileId?: string
  contentType: string
  fileName?: string
  sizeBytes?: number
  base64: string
}

export interface OpportunityCompanySummary {
  id: string
  name: string
  hasLogo: boolean
  logo: OpportunityCompanyLogo | null
}

export interface OpportunityVacancySummary {
  id: string
  /** Prefer for public URLs when set; null for legacy vacancies. */
  publicSlug: string | null
  title: string
  company: OpportunityCompanySummary
  countryCode?: string
  stateCode?: string | null
  countryLabel?: string
  /** Informational location only; applying is restricted by the fields below. */
  isOpenToAllCountries: boolean
  allowedCountryCodes: string[]
  department?: VacancyCatalogSummary
  modality?: VacancyCatalogSummary
  locationLabel?: string
  summary?: string
  publishedAt?: string
}

export interface OpportunityVacancyDetail extends OpportunityVacancySummary {
  description?: string
  details?: string
  advantages?: string
  responsibilities?: string[]
  requirements?: string[]
  benefits?: string[]
  /** Present only when the public payload includes a salary field. */
  salary?: string
  /** Embedded when the public payload includes data protection laws. */
  dataProtectionLaws: VacancyDataProtectionLaw[]
}

export interface OpportunityPagination {
  page: number
  pageSize: number
  totalCount: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface OpportunityAvailableFilters {
  departments: OpportunityFilterOption[]
  modalities: OpportunityFilterOption[]
  countries: OpportunityFilterOption[]
}

export interface OpportunityListResponse {
  items: OpportunityVacancySummary[]
  availableFilters: OpportunityAvailableFilters
  pagination: OpportunityPagination
}

function getRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function toOptionalString(value: unknown): string | undefined {
  if (value == null) return undefined
  const normalized = String(value).trim()
  return normalized === "" ? undefined : normalized
}

function toNumber(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === "string") return item.trim()
        if (typeof item === "number") return String(item)
        return ""
      })
      .filter(Boolean)
  }

  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  }

  return []
}

function requirementValueText(value: unknown): string {
  if (value == null) return ""
  if (typeof value === "string") return value.trim()
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) return toStringArray(value).join(", ")

  const record = getRecord(value)
  if (!record) return ""

  return Object.entries(record)
    .map(([key, nested]) => {
      const nestedText = requirementValueText(nested)
      if (!nestedText) return ""
      const label = formatRequirementKey(key)
      return label ? `${label}: ${nestedText}` : nestedText
    })
    .filter(Boolean)
    .join(", ")
}

/**
 * Public vacancies store requirements as a map (`{ Seniority: "3 years" }`),
 * a newline string, or a string array. The public page only renders a list.
 */
function normalizePublicRequirements(value: unknown): string[] {
  if (Array.isArray(value) || typeof value === "string") {
    return toStringArray(value)
  }

  const record = getRecord(value)
  if (!record) return []

  return Object.entries(record)
    .filter(([key]) => {
      const normalized = key.trim()
      return normalized !== "" && !normalized.startsWith("additionalProp")
    })
    .map(([key, entry]) => {
      const label = formatRequirementKey(key)
      const text = requirementValueText(entry)
      if (!label) return text
      if (!text) return label
      return `${label}: ${text}`
    })
    .filter(Boolean)
}

function normalizeFilterOption(raw: unknown): OpportunityFilterOption | null {
  const record = getRecord(raw)
  if (!record) return null

  const displayName = toOptionalString(
    record.displayName ?? record.display_name ?? record.name ?? record.label
  )

  if (!displayName) return null

  const id = toOptionalString(record.id ?? record.uuid) ?? displayName
  const code = toOptionalString(record.code) ?? displayName
  const countValue = toOptionalString(
    record.count ?? record.total ?? record.vacanciesCount ?? record.vacancies_count
  )

  return {
    id,
    code,
    displayName,
    count: countValue != null ? toNumber(countValue, 0) : undefined,
  }
}

function normalizeFilterList(value: unknown): OpportunityFilterOption[] {
  if (!Array.isArray(value)) return []

  return value
    .map((item) => normalizeFilterOption(item))
    .filter((item): item is OpportunityFilterOption => item != null)
}

function normalizeCompanyLogo(raw: unknown): OpportunityCompanyLogo | null {
  const record = getRecord(raw)
  if (!record) return null

  const base64 = toOptionalString(record.base64 ?? record.Base64)
  if (!base64) return null

  const contentType =
    toOptionalString(record.contentType ?? record.content_type ?? record.ContentType) ??
    "image/png"
  const sizeBytesValue = record.sizeBytes ?? record.size_bytes ?? record.SizeBytes
  const sizeBytes =
    sizeBytesValue != null && Number.isFinite(Number(sizeBytesValue))
      ? Number(sizeBytesValue)
      : undefined

  return {
    logoFileId: toOptionalString(record.logoFileId ?? record.logo_file_id ?? record.LogoFileId),
    contentType,
    fileName: toOptionalString(record.fileName ?? record.file_name ?? record.FileName),
    sizeBytes,
    base64,
  }
}

function normalizeCompany(raw: Record<string, unknown>): OpportunityCompanySummary {
  const nestedCompany = getRecord(raw.company)
  const companyName =
    toOptionalString(
      nestedCompany?.displayName ??
        nestedCompany?.name ??
        raw.companyName ??
        raw.company_name ??
        raw.company
    ) ?? "Empresa no especificada"

  const logo = normalizeCompanyLogo(
    nestedCompany?.logo ?? nestedCompany?.Logo ?? raw.logo ?? raw.Logo
  )
  const hasLogoRaw =
    nestedCompany?.hasLogo ??
    nestedCompany?.has_logo ??
    nestedCompany?.HasLogo ??
    raw.hasLogo ??
    raw.has_logo ??
    raw.HasLogo

  return {
    id:
      toOptionalString(nestedCompany?.id ?? nestedCompany?.uuid ?? raw.companyId) ??
      companyName,
    name: companyName,
    hasLogo: hasLogoRaw != null ? Boolean(hasLogoRaw) : logo != null,
    logo,
  }
}

export function buildOpportunityCompanyLogoDataUri(
  logo: OpportunityCompanyLogo | null
): string | null {
  return buildSafeLogoDataUri(logo)
}

function normalizeCountryCodeField(raw: Record<string, unknown>): string | undefined {
  return normalizeCountryCode(raw.countryCode ?? raw.country_code) ?? undefined
}

function normalizeStateCodeField(raw: Record<string, unknown>): string | null {
  return readVacancyStateCode(raw)
}

function normalizeLocationLabel(
  raw: Record<string, unknown>,
  countryCode?: string
): string | undefined {
  const direct =
    toOptionalString(raw.locationLabel ?? raw.location_label ?? raw.location) ??
    toOptionalString(raw.country ?? raw.country_name)

  if (direct) return direct
  if (countryCode) return formatCountryCodeLabel(countryCode)
  return undefined
}

function normalizeOpportunitySummary(raw: unknown): OpportunityVacancySummary | null {
  const record = getRecord(raw)
  if (!record) return null

  const id = toOptionalString(record.id ?? record.uuid)
  const title = toOptionalString(record.title ?? record.name ?? record.position)

  if (!id || !title) return null

  const countryCode = normalizeCountryCodeField(record)
  const stateCode = normalizeStateCodeField(record)
  const allowedCountries = readVacancyAllowedCountries(record)

  return {
    id,
    publicSlug: readPublicSlug(record),
    title,
    company: normalizeCompany(record),
    countryCode,
    stateCode,
    countryLabel: countryCode ? formatCountryCodeLabel(countryCode) : undefined,
    isOpenToAllCountries: allowedCountries.isOpenToAllCountries,
    allowedCountryCodes: allowedCountries.allowedCountryCodes,
    department: getVacancyDepartmentSummary(record) ?? undefined,
    modality: getVacancyModalitySummary(record) ?? undefined,
    locationLabel: normalizeLocationLabel(record, countryCode),
    summary: toOptionalString(record.summary ?? record.shortDescription ?? record.description),
    publishedAt: toOptionalString(
      record.publishedAt ?? record.published_at ?? record.createdAt ?? record.created_at
    ),
  }
}

export function normalizeOpportunityListResponse(payload: unknown): OpportunityListResponse {
  const record = getRecord(payload)

  const itemsSource =
    record?.items ?? record?.data ?? record?.results ?? record?.vacancies ?? payload

  const items = Array.isArray(itemsSource)
    ? itemsSource
        .map((item) => normalizeOpportunitySummary(item))
        .filter((item): item is OpportunityVacancySummary => item != null)
    : []

  const availableFiltersRecord = getRecord(record?.availableFilters ?? record?.available_filters)
  const departments = normalizeFilterList(
    availableFiltersRecord?.departments ?? availableFiltersRecord?.departmentOptions
  )
  const modalities = normalizeFilterList(
    availableFiltersRecord?.modalities ?? availableFiltersRecord?.modalityOptions
  )
  const countries = normalizeFilterList(
    availableFiltersRecord?.countries ?? availableFiltersRecord?.countryOptions
  )

  const page = Math.max(
    1,
    toNumber(record?.page ?? record?.pageNumber ?? record?.currentPage, 1)
  )
  const pageSize = Math.max(
    items.length || 1,
    toNumber(record?.pageSize ?? record?.page_size ?? record?.limit, items.length || 1)
  )
  const totalCount = Math.max(
    items.length,
    toNumber(record?.totalCount ?? record?.total_count ?? record?.total, items.length)
  )
  const totalPages = Math.max(
    1,
    toNumber(
      record?.totalPages ?? record?.total_pages,
      pageSize > 0 ? Math.ceil(totalCount / pageSize) : 1
    )
  )

  return {
    items,
    availableFilters: {
      departments,
      modalities,
      countries,
    },
    pagination: {
      page,
      pageSize,
      totalCount,
      totalPages,
      hasNextPage:
        Boolean(record?.hasNextPage ?? record?.has_next_page) || page < totalPages,
      hasPreviousPage:
        Boolean(record?.hasPreviousPage ?? record?.has_previous_page) || page > 1,
    },
  }
}

export function normalizeOpportunityDetail(payload: unknown): OpportunityVacancyDetail | null {
  const summary = normalizeOpportunitySummary(payload)
  const record = getRecord(payload)

  if (!summary || !record) return null

  return {
    ...summary,
    description: toOptionalString(
      record.description ?? record.jobDescription ?? record.job_description ?? record.summary
    ),
    details: toOptionalString(record.details ?? record.additionalDetails ?? record.additional_details),
    advantages: toOptionalString(record.advantages ?? record.perks ?? record.benefitsText),
    responsibilities: toStringArray(
      record.responsibilities ?? record.duties ?? record.tasks
    ),
    requirements: normalizePublicRequirements(record.requirements ?? record.skills),
    benefits: toStringArray(record.benefits),
    salary: toOptionalString(
      record.salary ?? record.salaryRange ?? record.salary_range
    ),
    dataProtectionLaws: readVacancyDataProtectionLaws(record),
  }
}

export function buildPublicVacanciesQuery(filters: OpportunityListFilters): string {
  const params = new URLSearchParams()
  const normalizedVacanteName = filters.vacanteName ?? filters.search
  const normalizedFilters: OpportunityListFilters = {
    ...filters,
    search: normalizedVacanteName,
    vacanteName: normalizedVacanteName,
  }

  const entries = Object.entries(normalizedFilters).filter(([, value]) => {
    if (typeof value === "number") return Number.isFinite(value) && value > 0
    return value != null && String(value).trim() !== ""
  })

  for (const [key, value] of entries) {
    params.set(key, String(value))
  }

  const query = params.toString()
  return query ? `?${query}` : ""
}

export async function listPublicVacancies(
  filters: OpportunityListFilters
): Promise<OpportunityListResponse> {
  const data = await apiClient.get(`/api/vacantes${buildPublicVacanciesQuery(filters)}`)
  return normalizeOpportunityListResponse(data)
}

/**
 * Unpublished and missing vacancies both answer 404; only that status means "not found".
 */
async function getPublicVacancyOrNull(path: string): Promise<OpportunityVacancyDetail | null> {
  try {
    const data = await apiClient.get(path)
    return normalizeOpportunityDetail(data)
  } catch (error) {
    if (
      error != null &&
      typeof error === "object" &&
      (error as { status?: unknown }).status === 404
    ) {
      return null
    }
    throw error
  }
}

export async function getPublicVacancyDetail(
  vacancyId: string
): Promise<OpportunityVacancyDetail | null> {
  return getPublicVacancyOrNull(`/api/vacantes/${encodeURIComponent(vacancyId)}`)
}

/**
 * Loads a public vacancy from a URL segment that may be a Guid or a publicSlug.
 */
export async function getPublicVacancyByPathSegment(
  pathSegment: string
): Promise<OpportunityVacancyDetail | null> {
  const segment = String(pathSegment ?? "").trim()
  if (!segment) return null

  if (isVacancyGuid(segment)) {
    return getPublicVacancyDetail(segment)
  }

  return getPublicVacancyOrNull(
    `/api/vacantes/by-public-slug/${encodeURIComponent(segment)}`
  )
}
