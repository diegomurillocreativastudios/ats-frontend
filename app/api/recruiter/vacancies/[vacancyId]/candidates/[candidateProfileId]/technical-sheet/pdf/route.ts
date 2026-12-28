/**
 * PDF de ficha técnica: Chromium (mismo HTML que la vista previa).
 * Rollback PDFKit: `?engine=pdfkit` / `TECHNICAL_SHEET_PDF_ENGINE=pdfkit`.
 *
 * Hardening: cuota por usuario, semáforo Chromium (503), timeouts acotados.
 * FE-SEC-015: no acepta HTML del cliente; datos solo del backend.
 */
import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIES } from "@/lib/auth"
import { getApiErrorMessage } from "@/lib/api-error"
import { bffRouteMessage, resolveBffLocale } from "@/lib/bff-route-messages"
import { logServerError } from "@/lib/security/safe-server-log"
import {
  applyPrivateNoStore,
  jsonWithPrivateNoStore,
  PRIVATE_NO_STORE_CACHE_CONTROL,
} from "@/lib/security/cache-headers"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"
import { resolvePlatformLocale } from "@/lib/resolve-platform-locale"
import { authMessage, resolveAuthLocale } from "@/lib/auth/platform-auth-messages"
import {
  buildTechnicalSheetBasePath,
  normalizeTechnicalSheetPayload,
} from "@/lib/api/technical-sheet"
import {
  applyDisplayCopyToVacancySheetPayload,
  applySoftFailDisplayCopyFallback,
  fetchTechnicalSheetDisplayCopyForServer,
} from "@/lib/technical-sheet/fetch-technical-sheet-display-copy-server"
import {
  assertTechnicalSheetPdfRateLimit,
  TechnicalSheetPdfBusyError,
  TechnicalSheetPdfRateLimitError,
} from "@/lib/technical-sheet/pdf-chromium-concurrency"
import {
  buildTechnicalSheetPdfFilename,
  renderTechnicalSheetPdfBuffer,
  TechnicalSheetPdfError,
} from "@/lib/technical-sheet/render-technical-sheet-pdf-response"
import { resolveTechnicalSheetPdfEngine } from "@/lib/technical-sheet/technical-sheet-pdf-engine"
import { fetchTemplatesListForServer } from "@/lib/templates/fetch-templates-for-server"
import { readTechnicalSheetCompanyBrandFromVacancy } from "@/lib/technical-sheet/vacancy-company-brand"
import {
  mergeRecruiterGuideIntoTechnicalSheetPayload,
  pickRecruiterGuideFromVacancyDetail,
} from "@/lib/technical-sheet/merge-recruiter-guide-into-payload"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
/** Alineado al presupuesto Chromium (~45s setContent + margen). */
export const maxDuration = 60

interface PdfRouteContext {
  params: Promise<{ vacancyId: string; candidateProfileId: string }>
}

function readVacancyTitleFallback(request: Request): string | null {
  try {
    const q = new URL(request.url).searchParams.get("vacancyTitle")?.trim()
    return q || null
  } catch {
    return null
  }
}

function resolvePdfQuotaKey(accessToken: string): string {
  return `token:${accessToken.slice(0, 16)}`
}

async function handleTechnicalSheetPdf(
  request: Request,
  context: PdfRouteContext
) {
  const locale = await resolveBffLocale()
  const { vacancyId, candidateProfileId } = await context.params
  const vid = String(vacancyId ?? "").trim()
  const cid = String(candidateProfileId ?? "").trim()
  if (!vid || !cid) {
    return jsonWithPrivateNoStore(
      { message: bffRouteMessage("invalidParams", locale) },
      { status: 400 }
    )
  }

  const cookieStore = await cookies()
  const accessToken = cookieStore.get(AUTH_COOKIES.access)?.value
  if (!accessToken) {
    return jsonWithPrivateNoStore(
      { message: authMessage("unauthorized", await resolveAuthLocale()) },
      { status: 401 },
    )
  }

  assertTechnicalSheetPdfRateLimit(resolvePdfQuotaKey(accessToken))

  const baseUrl = getServerBackendBaseUrl()
  if (!baseUrl) {
    return jsonWithPrivateNoStore(
      { message: bffRouteMessage("serviceNotConfigured", locale) },
      { status: 500 }
    )
  }

  const path = buildTechnicalSheetBasePath(vid, cid)
  const engine = resolveTechnicalSheetPdfEngine(request)

  const displayCopyOutcome = await fetchTechnicalSheetDisplayCopyForServer({
    baseUrl,
    candidateProfileId: cid,
    accessToken,
  })
  if (displayCopyOutcome.kind === "hard_fail") {
    return jsonWithPrivateNoStore(
      { message: displayCopyOutcome.message },
      { status: displayCopyOutcome.status }
    )
  }

  const [backendResponse, templates, vacancyResponse] = await Promise.all([
    fetch(`${baseUrl}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }),
    fetchTemplatesListForServer(baseUrl, accessToken),
    fetch(`${baseUrl}/api/recruiter/vacancies/${encodeURIComponent(vid)}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }).catch(() => null),
  ])

  const raw = await backendResponse.json().catch(() => null)

  if (!backendResponse.ok) {
    const message =
      getApiErrorMessage(raw) ||
      getApiErrorMessage(backendResponse.statusText) ||
      bffRouteMessage("technicalSheetFailed", locale)
    return jsonWithPrivateNoStore({ message }, { status: backendResponse.status })
  }

  let payload = normalizeTechnicalSheetPayload(raw)
  if (displayCopyOutcome.kind === "ok") {
    payload = applyDisplayCopyToVacancySheetPayload(payload, displayCopyOutcome.copy)
  } else if (displayCopyOutcome.kind === "soft_fail") {
    payload = applySoftFailDisplayCopyFallback(payload)
  }
  const filenameAscii = buildTechnicalSheetPdfFilename(cid)

  let companyBrand = null
  let sheetPayload = payload
  if (vacancyResponse?.ok) {
    const vacancyRaw = await vacancyResponse.json().catch(() => null)
    companyBrand = readTechnicalSheetCompanyBrandFromVacancy(vacancyRaw)
    sheetPayload = mergeRecruiterGuideIntoTechnicalSheetPayload(
      payload,
      pickRecruiterGuideFromVacancyDetail(vacancyRaw, cid)
    )
  }

  const { buffer, engine: engineUsed, fallbackFrom } = await renderTechnicalSheetPdfBuffer({
    payload: sheetPayload,
    templates,
    candidateProfileId: cid,
    vacancyTitleFallback: readVacancyTitleFallback(request),
    companyBrand,
    engine,
    locale: await resolvePlatformLocale(),
  })

  const headers: Record<string, string> = {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filenameAscii}"`,
    "Cache-Control": PRIVATE_NO_STORE_CACHE_CONTROL,
    "X-Technical-Sheet-Pdf-Engine": engineUsed,
  }
  if (fallbackFrom) {
    headers["X-Technical-Sheet-Pdf-Fallback-From"] = fallbackFrom
  }

  return applyPrivateNoStore(
    new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers,
    })
  )
}

async function pdfErrorResponse(e: unknown) {
  logServerError("technical-sheet-pdf", e)
  const locale = await resolveBffLocale()
  if (e instanceof TechnicalSheetPdfRateLimitError) {
    return jsonWithPrivateNoStore(
      { message: e.message },
      {
        status: 429,
        headers: { "Retry-After": String(e.retryAfterSec) },
      }
    )
  }
  if (e instanceof TechnicalSheetPdfBusyError) {
    return jsonWithPrivateNoStore(
      { message: e.message },
      {
        status: 503,
        headers: { "Retry-After": "5" },
      }
    )
  }
  if (e instanceof TechnicalSheetPdfError) {
    return jsonWithPrivateNoStore({ message: e.message }, { status: e.status })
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
      : bffRouteMessage("pdfGenerateFailed", locale)
  return jsonWithPrivateNoStore({ message }, { status })
}

export async function GET(request: Request, context: PdfRouteContext) {
  try {
    return await handleTechnicalSheetPdf(request, context)
  } catch (e: unknown) {
    return await pdfErrorResponse(e)
  }
}

/** Alias del GET: no lee body ni HTML del cliente (FE-SEC-015). */
export async function POST(request: Request, context: PdfRouteContext) {
  try {
    return await handleTechnicalSheetPdf(request, context)
  } catch (e: unknown) {
    return await pdfErrorResponse(e)
  }
}
