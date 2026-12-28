import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  clampQueryPage,
  clampQueryPageSize,
  readPagingMeta,
  unwrapListArray,
} from "@/lib/api/query-paging"
import {
  getAssessmentApiErrorCode,
  normalizeAssessmentTest,
  normalizeAssessmentTestDetail,
  type AssessmentTestDetailView,
  type AssessmentTestView,
} from "@/lib/api/recruiter-assessments-tests"
import { isIpipCatalogTemplate } from "@/lib/pruebas/ipip"
import type { AssessmentKind } from "@/lib/pruebas/types"

const TESTS_PATH = "/api/recruiter/assessments/tests"
const TEMPLATES_PATH = "/api/recruiter/assessments/templates"

export const TEMPLATE_SENIORITIES = ["Junior", "Mid", "Senior"] as const
export type TemplateSeniority = (typeof TEMPLATE_SENIORITIES)[number]

export const TEMPLATE_LANGUAGES = ["es", "en", "de", "fr", "it"] as const
export type TemplateLanguage = (typeof TEMPLATE_LANGUAGES)[number]

export type TemplateOwnerScope = "all" | "company" | "catalog"

export interface TemplateListFilters {
  area?: string
  roleTitle?: string
  seniority?: TemplateSeniority | ""
  type?: AssessmentKind | ""
  language?: TemplateLanguage | ""
  search?: string
  ownerScope?: TemplateOwnerScope
  page?: number
  pageSize?: number
}

export interface TemplateListResult {
  items: AssessmentTestView[]
  page: number
  pageSize: number
  totalCount: number
}

export interface UseTemplateInput {
  ownerCompanyId?: string
  vacancyId?: string
  title?: string
}

export interface SaveAsTemplateInput {
  title: string
  ownerCompanyId?: string
  catalogTemplate?: boolean
  area?: string
  roleTitle?: string
  seniority?: string
  /** Always lowercase; the backend rejects "ES". */
  language?: string
}

export interface UpdateTemplateInput {
  title?: string
  description?: string
  area?: string
  roleTitle?: string
  seniority?: string
  language?: string
}

const OWNER_SCOPE_TO_API: Record<TemplateOwnerScope, string> = {
  all: "All",
  company: "Company",
  catalog: "Catalog",
}

const KIND_TO_API: Record<AssessmentKind, string> = {
  technical: "Technical",
  psychometric: "Psychometric",
}

function templatePath(templateId: string, suffix = ""): string {
  return `${TEMPLATES_PATH}/${encodeURIComponent(templateId)}${suffix}`
}

export function buildTemplatesQuery(filters: TemplateListFilters = {}): string {
  const params = new URLSearchParams()
  const set = (key: string, value: string | undefined) => {
    const trimmed = value?.trim()
    if (trimmed) params.set(key, trimmed)
  }
  set("area", filters.area)
  set("roleTitle", filters.roleTitle)
  set("seniority", filters.seniority)
  if (filters.type) params.set("type", KIND_TO_API[filters.type])
  set("language", filters.language?.toLowerCase())
  set("search", filters.search)
  if (filters.ownerScope && filters.ownerScope !== "all") {
    params.set("ownerScope", OWNER_SCOPE_TO_API[filters.ownerScope])
  }
  params.set("page", String(clampQueryPage(filters.page)))
  params.set("pageSize", String(clampQueryPageSize(filters.pageSize)))
  return `?${params.toString()}`
}

/** Only non-empty trimmed strings are sent; language is forced to lowercase. */
function cleanBody(input: object): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue
    if (typeof value === "string") {
      const trimmed = value.trim()
      if (trimmed === "") continue
      body[key] = key === "language" ? trimmed.toLowerCase() : trimmed
      continue
    }
    body[key] = value
  }
  return body
}

export async function listAssessmentTemplates(
  filters: TemplateListFilters = {},
): Promise<TemplateListResult> {
  const page = clampQueryPage(filters.page)
  const pageSize = clampQueryPageSize(filters.pageSize)
  const { data, headers } = await apiClient.getWithHeaders(
    `${TEMPLATES_PATH}${buildTemplatesQuery({ ...filters, page, pageSize })}`,
  )
  const items = unwrapListArray(data)
    .map((item) => normalizeAssessmentTest(item))
    .filter((item): item is AssessmentTestView => item != null)
  const meta = readPagingMeta(headers, data, {
    page,
    pageSize,
    itemCount: items.length,
  })
  return {
    items,
    page: meta.page,
    pageSize: meta.pageSize,
    totalCount: meta.totalCount,
  }
}

export async function getAssessmentTemplateDetail(
  templateId: string,
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.get(templatePath(templateId))
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { code: "not_found", message: "not_found" }
    throw err
  }
  return detail
}

/** POST templates/{id}/use → 201 with the editable copy (draft, origin Template). */
export async function applyAssessmentTemplate(
  templateId: string,
  input: UseTemplateInput = {},
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.post(
    templatePath(templateId, "/use"),
    cleanBody(input),
  )
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) throw new Error("Respuesta de uso de plantilla inválida")
  return detail
}

export async function updateAssessmentTemplate(
  templateId: string,
  input: UpdateTemplateInput,
): Promise<AssessmentTestView> {
  const raw = await apiClient.patch(templatePath(templateId), cleanBody(input))
  const test = normalizeAssessmentTest(raw)
  if (test) return test
  return (await getAssessmentTemplateDetail(templateId)).test
}

export async function deleteAssessmentTemplate(
  templateId: string,
): Promise<void> {
  await apiClient.delete(templatePath(templateId))
}

/**
 * Save a published test as a template.
 * NOTE: the route was missing from the spec paste; assumed
 * `POST tests/{id}/save-as-template` — verify against docs/ats-biblioteca-plantillas.md.
 */
export async function saveAssessmentAsTemplate(
  testId: string,
  input: SaveAsTemplateInput,
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.post(
    `${TESTS_PATH}/${encodeURIComponent(testId)}/save-as-template`,
    cleanBody(input),
  )
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) throw new Error("Respuesta de guardado de plantilla inválida")
  return detail
}

export function isCatalogTemplate(
  template: Pick<AssessmentTestView, "ownerCompanyId">,
): boolean {
  return template.ownerCompanyId == null
}

/**
 * Catalog templates are only managed by Admin; company ones by their owners.
 * IPIP forms are never editable, not even by Admin (409 ipip_locked).
 */
export function canManageTemplate(
  template: Pick<AssessmentTestView, "ownerCompanyId" | "catalogFormCode">,
  isAdmin: boolean,
): boolean {
  if (isIpipCatalogTemplate(template)) return false
  return !isCatalogTemplate(template) || isAdmin
}

function readStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return null
  }
  const status = (error as { status?: unknown }).status
  return typeof status === "number" ? status : null
}

/** Maps backend errors to `PruebasPortal.library.errors.*` copy. */
export function resolveTemplateErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getAssessmentApiErrorCode(error)
  if (code === "template_source_not_published") {
    return t("errors.template_source_not_published")
  }
  if (code === "assessment_is_template") {
    return t("errors.assessment_is_template")
  }
  if (code === "ipip_locked") return t("errors.ipip_locked")
  if (code === "ipip_already_linked") return t("errors.ipip_already_linked")
  const status = readStatus(error)
  if (status === 403) return t("errors.forbidden")
  if (status === 404) return t("errors.not_found")
  if (status === 409) return t("errors.conflict")
  if (status === 400) {
    const body = (error as ApiClientError).body as
      | { errors?: Array<{ field?: string; message?: string }> }
      | undefined
    const hasOwnerError = body?.errors?.some(
      (item) => /^owner/i.test(item.field ?? ""),
    )
    if (hasOwnerError) return t("errors.owner_required")
  }
  return getApiErrorMessage(error)
}
