import { dateLocaleTag } from "@/lib/platform-locale-format"
import { readCompanyIsActiveForVacancy } from "@/lib/vacancies/read-company-is-active"
import { isVacancyClosedForAi } from "@/lib/vacancies/is-vacancy-closed-for-ai"
import { readVacancyIsActive } from "@/lib/vacancies/read-vacancy-is-active"
import { readVacancyIsPublished } from "@/lib/vacancies/read-vacancy-is-published"
import { formatVacancyCountryLabel } from "@/lib/vacancies/vacancy-location-display"
import { normalizeCountryCode, readVacancyStateCode } from "@/lib/vacancies/vacancy-location"
import { buildSafeLogoDataUri } from "@/lib/safe-logo-data-uri"
import {
  getVacancyDepartmentId,
  getVacancyDepartmentLabel,
  getVacancyModalityId,
  getVacancyModalityLabel,
  getVacancyPresentationDueAtUtc,
  getVacancyTypeId,
  getVacancyTypeLabel,
} from "@/lib/vacancy-catalogs"
import {
  formatPresentationDueAtLabel,
  isPresentationDueOverdue,
} from "@/lib/vacancies/presentation-due-at"
import { readPublicSlug } from "@/lib/vacancies/vacancy-public-path"

export type VacancyListStatusKey = "activa" | "cerrada" | "pausada" | "borrador"

export interface VacancyListItem {
  id: string
  /** Prefer for detail URLs when set; null for legacy vacancies. */
  publicSlug: string | null
  title: string
  description: string
  company: string
  companyId: string | null
  jobCategory: string
  department: string
  departmentId: string
  modality: string
  modalityId: string
  vacancyType: string
  vacancyTypeId: string
  presentationDueAtUtc: string | null
  presentationDueAtLabel: string | null
  isPresentationOverdue: boolean
  location: string
  requirementsSummary: string
  requirementsRaw: unknown
  candidates: number
  interviews: number | null
  status: VacancyListStatusKey
  statusRaw: string
  iconKey: "palette" | "code" | "briefcase"
  needsRematch: boolean
  isClosedForAi?: boolean
  createdAt: string | null
  createdAtLabel: string | null
  countryCode: string | null
  countryLabel: string
  stateCode: string | null
  isActive: boolean
  isPublished: boolean
  /** Backend `isPendingActivation`: new draft waiting for the Activate action. */
  isPendingActivation: boolean
  logoSrc: string | null
}

const resolveLogoSrc = (item: Record<string, unknown>): string | null => {
  const hasLogo = Boolean(item?.hasLogo ?? item?.has_logo)
  if (!hasLogo) return null
  const logo = item?.logo
  if (logo == null || typeof logo !== "object" || Array.isArray(logo)) return null
  const logoRecord = logo as Record<string, unknown>
  return buildSafeLogoDataUri({
    base64: String(logoRecord.base64 ?? "").trim() || null,
    contentType:
      String(logoRecord.contentType ?? logoRecord.content_type ?? "").trim() ||
      null,
  })
}

export const formatRequirementsSummary = (req: unknown): string => {
  if (req == null) return ""
  if (typeof req === "string") return req.trim()
  if (typeof req === "object" && !Array.isArray(req)) {
    return Object.entries(req as Record<string, unknown>)
      .filter(([, v]) => v != null && String(v).trim() !== "")
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · ")
  }
  return ""
}

export const mapStatusKey = (item: Record<string, unknown>): VacancyListStatusKey => {
  const raw = String(item?.status ?? item?.state ?? "open").toLowerCase().trim()
  if (raw === "open" || raw === "active" || raw === "activa" || raw.includes("abierta")) {
    return "activa"
  }
  if (raw === "closed" || raw === "cerrada" || raw.includes("cerrad")) {
    return "cerrada"
  }
  if (raw === "draft" || raw === "borrador") {
    return "borrador"
  }
  if (raw === "paused" || raw === "pausada" || raw.includes("paus")) {
    return "pausada"
  }
  return "activa"
}

export const formatCreatedAtLabel = (iso: unknown, locale?: string | null): string | null => {
  if (iso == null || typeof iso !== "string") return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const tag = dateLocaleTag(locale, "es")
  return new Intl.DateTimeFormat(tag, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d)
}

const resolveIconKey = (
  department: string,
  title: string
): VacancyListItem["iconKey"] => {
  const deptLower = department.toLowerCase()
  if (
    deptLower.includes("diseño") ||
    deptLower.includes("design") ||
    title.toLowerCase().includes("design") ||
    title.toLowerCase().includes("ux")
  ) {
    return "palette"
  }
  if (
    deptLower.includes("tecnolog") ||
    deptLower.includes("tech") ||
    deptLower.includes("technology")
  ) {
    return "code"
  }
  return "briefcase"
}

export const mapVacancyFromApi = (
  item: Record<string, unknown>,
  index = 0,
  locale?: string | null,
): VacancyListItem => {
  const id = String(item?.id ?? item?.uuid ?? index)
  const title = String(item?.title ?? item?.name ?? "")
  const companyRaw = item?.company ?? item?.companyName ?? ""
  const companyTrim = String(companyRaw).trim()
  const company = companyTrim === "" ? "—" : companyTrim
  const companyIdRaw = item?.companyId ?? item?.company_id
  const companyId =
    companyIdRaw != null && String(companyIdRaw).trim() !== ""
      ? String(companyIdRaw).trim()
      : null
  const jobCategory = String(item?.jobCategory ?? item?.job_category ?? "").trim() || "—"
  const department = getVacancyDepartmentLabel(item)
  const departmentId = getVacancyDepartmentId(item)
  const modality = getVacancyModalityLabel(item)
  const modalityId = getVacancyModalityId(item)
  const vacancyType = getVacancyTypeLabel(item)
  const vacancyTypeId = getVacancyTypeId(item)
  const presentationDueAtUtc = getVacancyPresentationDueAtUtc(item)
  const presentationDueAtLabel = formatPresentationDueAtLabel(
    presentationDueAtUtc,
    locale ?? "es",
  )
  const isPresentationOverdue = isPresentationDueOverdue(presentationDueAtUtc)
  const location = String(
    item?.location ?? item?.work_arrangement ?? companyRaw ?? "—"
  )
  const description = String(item?.description ?? "").trim()
  const requirementsRaw = item?.requirements
  const requirementsSummary = formatRequirementsSummary(requirementsRaw)
  const candidatesRaw =
    item?.candidatesAmount ??
    item?.candidates ??
    item?.candidates_count ??
    item?.applicants_count ??
    0
  const candidates =
    typeof candidatesRaw === "number" && !Number.isNaN(candidatesRaw)
      ? candidatesRaw
      : Number.parseInt(String(candidatesRaw ?? "0"), 10) || 0
  const interviewsRaw = item?.interviews ?? item?.interviews_count
  const interviews =
    interviewsRaw != null && !Number.isNaN(Number(interviewsRaw))
      ? Number(interviewsRaw)
      : null
  const status = mapStatusKey(item)
  const statusRaw = String(item?.status ?? item?.state ?? "—")
  const countryCode = normalizeCountryCode(item?.countryCode ?? item?.country_code)
  const countryLabel = formatVacancyCountryLabel(countryCode) || "—"
  const stateCode = readVacancyStateCode(item)
  const createdAtRaw = item?.createdAt ?? item?.created_at
  const createdAt =
    createdAtRaw != null && String(createdAtRaw).trim() !== ""
      ? String(createdAtRaw)
      : null

  return {
    id,
    publicSlug: readPublicSlug(item),
    title,
    description,
    company,
    companyId,
    jobCategory,
    department,
    departmentId,
    modality,
    modalityId,
    vacancyType,
    vacancyTypeId,
    presentationDueAtUtc,
    presentationDueAtLabel,
    isPresentationOverdue,
    location,
    requirementsSummary,
    requirementsRaw,
    candidates,
    interviews,
    status,
    statusRaw,
    iconKey: resolveIconKey(department, title),
    needsRematch: Boolean(item?.needsRematch ?? item?.needs_rematch),
    isClosedForAi: isVacancyClosedForAi(item),
    createdAt,
    createdAtLabel: formatCreatedAtLabel(createdAt, locale),
    countryCode,
    countryLabel,
    stateCode,
    isActive:
      readVacancyIsActive(item) && readCompanyIsActiveForVacancy(item),
    isPublished: readVacancyIsPublished(item),
    isPendingActivation: item?.isPendingActivation === true,
    logoSrc: resolveLogoSrc(item),
  }
}
