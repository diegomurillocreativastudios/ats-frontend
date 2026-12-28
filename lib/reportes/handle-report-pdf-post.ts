import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"
import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIES } from "@/lib/auth"
import type { ReportRuntimeRow } from "@/lib/api/recruiter-report-runtime"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"
import { formatGeneratedAtForPdf } from "@/lib/reportes/executive-summary-metrics"
import {
  FetchReportForServerError,
  fetchReportForServer,
} from "@/lib/reportes/fetch-report-for-server"
import { safeParseReportSchema } from "@/lib/reportes/schema/report-schema"
import { supportsSchemaReportPipeline } from "@/lib/reportes/report-template-context-registry"
import {
  buildReportPdfFilename,
  renderReportPdfBuffer,
  ReportPdfError,
} from "@/lib/reportes/render-report-pdf-buffer"
import {
  assertTechnicalSheetPdfRateLimit,
  TechnicalSheetPdfRateLimitError,
} from "@/lib/technical-sheet/pdf-chromium-concurrency"
import { REPORT_PDF_MAX_ROWS } from "@/lib/technical-sheet/pdf-chromium-limits"
import { logServerError } from "@/lib/security/safe-server-log"
import {
  applyPrivateNoStore,
  PRIVATE_NO_STORE_CACHE_CONTROL,
  jsonWithPrivateNoStore,
} from "@/lib/security/cache-headers"
import { fetchTemplatesListForServer } from "@/lib/templates/fetch-templates-for-server"
import { reportPdfMessages } from "@/lib/reportes/report-pdf-messages"
import { resolvePlatformLocale } from "@/lib/resolve-platform-locale"
import {
  findReportDocumentTemplate,
  findReportDocumentTemplateById,
} from "@/lib/templates/technical-sheet-template"

/**
 * Body mínimo del cliente. Filas / summary / extras / HTML se ignoran
 * (FE-SEC-015: datos autoritativos server-side).
 */
export interface ReportPdfRequestBody {
  fileBaseName?: unknown
  templateId?: unknown
  appliedFilters?: unknown
  /** @deprecated Ignorado; el servidor vuelve a pedir las filas al backend. */
  rows?: unknown
  /** @deprecated Ignorado. */
  summary?: unknown
  /** @deprecated Ignorado. */
  metadata?: unknown
  /** @deprecated Ignorado. */
  extras?: unknown
  /** @deprecated Ignorado. */
  totalCount?: unknown
  /** @deprecated Ignorado. */
  clientName?: unknown
  /** @deprecated Ignorado. */
  generatedAt?: unknown
  /** @deprecated Ignorado. */
  reportName?: unknown
  /** @deprecated Ignorado. */
  reportDescription?: unknown
  /** @deprecated Ignorado. */
  previewHtml?: unknown
  /** @deprecated Ignorado. */
  reportType?: unknown
}

function jsonError(
  message: string,
  status: number,
  headers?: HeadersInit
): NextResponse {
  return jsonWithPrivateNoStore({ message }, { status, headers })
}

function coerceString(raw: unknown): string {
  return typeof raw === "string" ? raw : ""
}

function coerceFilters(raw: unknown): Record<string, string> {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value == null) {
      out[key] = ""
      continue
    }
    out[key] = String(value)
  }
  return out
}

function resolvePdfQuotaKey(accessToken: string): string {
  return `token:${accessToken.slice(0, 16)}`
}

/**
 * Etiqueta de cliente desde datos autoritativos (extras o primera fila).
 */
function resolveClientNameFromAuthoritative(
  rows: ReportRuntimeRow[],
  extras: Record<string, unknown> | null,
  locale?: string | null,
): string {
  const fromExtras =
    extras && typeof extras.clientName === "string"
      ? extras.clientName.trim()
      : ""
  if (fromExtras) return fromExtras

  const summary = extras?.summary
  if (summary != null && typeof summary === "object" && !Array.isArray(summary)) {
    const name = (summary as Record<string, unknown>).clientName
    if (typeof name === "string" && name.trim() !== "") return name.trim()
  }

  const first = rows[0]
  if (first) {
    const client =
      typeof first.clientName === "string" ? first.clientName.trim() : ""
    if (client) return client
    const company =
      typeof first.companyName === "string" ? first.companyName.trim() : ""
    if (company) return company
  }

  return pickLocaleCopy(locale, { es: "Todos", en: "All", de: "Alle", fr: "Tous", it: "Tutto" })
}

export async function handleReportPdfPost(
  reportKey: string,
  request: Request
): Promise<NextResponse> {
  const key = reportKey.trim()
  console.info("[Report PDF] Starting server PDF generation", { reportKey: key })
  const locale = await resolvePlatformLocale()

  if (!supportsSchemaReportPipeline(key)) {
    return jsonError(reportPdfMessages.pipelineMissing(key, locale), 404)
  }

  try {
    const cookieStore = await cookies()
    const accessToken = cookieStore.get(AUTH_COOKIES.access)?.value
    if (!accessToken) {
      return jsonError(reportPdfMessages.unauthorized(locale), 401)
    }

    assertTechnicalSheetPdfRateLimit(resolvePdfQuotaKey(accessToken))

    const body = (await request.json().catch(() => null)) as
      | ReportPdfRequestBody
      | null

    if (body == null || typeof body !== "object") {
      return jsonError(reportPdfMessages.invalidBody(locale), 400)
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return jsonError(
        reportPdfMessages.serviceNotConfigured(locale),
        500
      )
    }

    const appliedFilters = coerceFilters(body.appliedFilters)
    const templateIdRaw = body.templateId
    const templateId =
      typeof templateIdRaw === "string" || typeof templateIdRaw === "number"
        ? String(templateIdRaw).trim()
        : ""
    const fileBaseName = coerceString(body.fileBaseName) || null

    const reportData = await fetchReportForServer(
      baseUrl,
      accessToken,
      key,
      appliedFilters
    )
    const { rows, totalCount, extras } = reportData

    if (rows.length === 0) {
      return jsonError(
        reportPdfMessages.noRows(locale),
        400
      )
    }

    if (rows.length > REPORT_PDF_MAX_ROWS) {
      return jsonError(
        reportPdfMessages.tooManyRows(REPORT_PDF_MAX_ROWS, locale),
        413
      )
    }

    console.info("[Report PDF] authoritative rows", {
      reportKey: key,
      rowsCount: rows.length,
      totalCount,
      engine: "pdfkit-schema",
    })

    const templates = await fetchTemplatesListForServer(baseUrl, accessToken)
    const template = templateId
      ? findReportDocumentTemplateById(templates, templateId)
      : findReportDocumentTemplate(templates)

    if (!template) {
      return jsonError(
        reportPdfMessages.templateMissing(locale),
        404
      )
    }

    const parsedSchema = safeParseReportSchema(template.contentTemplate)
    if (parsedSchema.success === false) {
      return NextResponse.json(
        {
          message: reportPdfMessages.invalidTemplateJson(locale),
          error: parsedSchema.error,
        },
        { status: 400 }
      )
    }

    if (
      parsedSchema.data.reportKey &&
      parsedSchema.data.reportKey.trim() !== key
    ) {
      console.warn("[Report PDF] schema reportKey mismatch", {
        expected: key,
        schema: parsedSchema.data.reportKey,
      })
    }

    const reportName = template.name?.trim() || key
    const clientName = resolveClientNameFromAuthoritative(rows, extras, locale)
    const generatedAt = formatGeneratedAtForPdf(new Date(), locale)

    const { buffer, engine, templateVersion } = await renderReportPdfBuffer({
      reportKey: key,
      reportName,
      rows,
      totalCount,
      appliedFilters,
      clientName,
      generatedAt,
      fileBaseName,
      schema: parsedSchema.data,
      extras,
      locale,
    })

    const filename = buildReportPdfFilename(key, fileBaseName)

    return applyPrivateNoStore(
      new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
          "X-Report-Pdf-Engine": engine,
          "X-Report-Pdf-Template-Version": templateVersion,
          "X-Report-Key": key,
          "X-Report-Rows-Count": String(rows.length),
        },
      })
    )
  } catch (e: unknown) {
    logServerError("report-pdf", e)
    if (e instanceof TechnicalSheetPdfRateLimitError) {
      return jsonError(e.message, 429, {
        "Retry-After": String(e.retryAfterSec),
      })
    }
    if (e instanceof FetchReportForServerError) {
      return jsonError(e.message, e.status)
    }
    if (e instanceof ReportPdfError) {
      return jsonError(e.message, e.status)
    }
    const errWithStatus = e as Error & { status?: number }
    const status =
      typeof errWithStatus.status === "number" &&
      errWithStatus.status >= 400 &&
      errWithStatus.status < 600
        ? errWithStatus.status
        : 500
    const message =
      status !== 500 && errWithStatus.message
        ? errWithStatus.message
        : reportPdfMessages.generateFailed(locale)
    return jsonError(message, status)
  }
}
