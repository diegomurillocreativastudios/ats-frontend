import { fetchReportBindingByKey } from "@/lib/api/recruiter-report-bindings"
import {
  generateReportDocumentPreview,
  uploadReportDocumentPdf,
} from "@/lib/api/report-documents"
import { fetchVisibleLogoDataUriClient } from "@/lib/technical-sheet/fetch-visible-logo-data-uri-client"
import { AI_COST_REPORT_KEY } from "@/lib/api/admin-ai-cost"
import { buildAiCostAuditTemplateContext } from "@/lib/reportes/ai-cost-audit-template-context"
import { formatGeneratedAtForPdf } from "@/lib/reportes/executive-summary-metrics"
import { wrapReportPreviewHtml } from "@/lib/reportes/report-preview-html"
import { renderReportSchemaToHtml } from "@/lib/reportes/schema/render-report-schema-to-html"
import { safeParseReportSchema } from "@/lib/reportes/schema/report-schema"
import { fetchTemplateById } from "@/lib/templates/technical-sheet-template"
import { captureElementAsPdfBlob } from "@/lib/pdf/download-element-as-pdf"
import { UPLOAD_MAX_BYTES_20_MB } from "@/lib/upload-constraints"

export type AiCostReportErrorCode =
  | "templateMissing"
  | "templateInvalid"
  | "captureFailed"

export class AiCostReportError extends Error {
  readonly code: AiCostReportErrorCode

  constructor(code: AiCostReportErrorCode, message: string) {
    super(message)
    this.name = "AiCostReportError"
    this.code = code
  }
}

export interface AiCostReportResult {
  /** `true` si el PDF quedó guardado en el historial del servidor. */
  savedToHistory: boolean
  /** Motivo por el que no se guardó (no bloquea la descarga). */
  historyWarning?: string
}

/**
 * Resuelve el `templateId` vinculado a `ai-cost-audit`. `null` si el admin aún
 * no creó/vinculó la plantilla (el botón debe quedar deshabilitado o avisar).
 */
export async function resolveAiCostTemplateId(): Promise<string | null> {
  const binding = await fetchReportBindingByKey(AI_COST_REPORT_KEY)
  const id = binding?.templateId?.trim()
  return id ? id : null
}

/** Ancho de página Letter a 96 dpi (8.5in). */
const CAPTURE_PAGE_WIDTH_PX = 816
const LOGO_RASTER_WIDTH_PX = 696
const LOGO_ASPECT = 348 / 188

/**
 * Estilos solo para la captura a PDF: sin zoom, fondo gris ni sombra de la vista
 * previa, y sin alto mínimo para no generar una segunda página en blanco.
 */
const CAPTURE_CSS = `
  html, body { background:#fff !important; margin:0 !important; padding:0 !important; }
  body { text-rendering: geometricPrecision; }
  .report-preview-doc { padding:0 !important; }
  .report-preview-shell { padding:0 !important; background:#fff !important; }
  .report-page { width:100% !important; min-height:0 !important; margin:0 !important;
    padding:36px 44px !important; box-shadow:none !important; page-break-after:auto !important; }
  .hero-description { text-align:left !important; }
  .report-logo { height:52px !important; width:${Math.round(52 * LOGO_ASPECT)}px !important; }
`

/**
 * Logo de la marca como PNG (data URI). El SVG solo trae viewBox y html2canvas
 * no lo rasteriza de forma fiable; si falla, se omite el logo en el PDF.
 */
async function loadLogoPngDataUri(origin: string): Promise<string> {
  if (!origin) return ""
  try {
    const svgUri = await fetchVisibleLogoDataUriClient(origin)
    if (!svgUri) return ""
    const img = new Image()
    img.decoding = "async"
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error("logo"))
      img.src = svgUri
    })
    const canvas = document.createElement("canvas")
    canvas.width = LOGO_RASTER_WIDTH_PX
    canvas.height = Math.round(LOGO_RASTER_WIDTH_PX / LOGO_ASPECT)
    const ctx = canvas.getContext("2d")
    if (!ctx) return ""
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL("image/png")
  } catch {
    return ""
  }
}

async function waitForIframeReady(iframe: HTMLIFrameElement): Promise<HTMLElement> {
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new AiCostReportError("captureFailed", "iframe timeout")),
      10_000
    )
    iframe.addEventListener(
      "load",
      () => {
        window.clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })

  const doc = iframe.contentDocument
  if (!doc) throw new AiCostReportError("captureFailed", "iframe sin documento")
  if (doc.fonts?.ready) await doc.fonts.ready
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })

  // No usar `instanceof HTMLElement`: el nodo vive en el realm del iframe.
  const element = (doc.querySelector("main.report-preview-doc") ??
    doc.querySelector("main") ??
    doc.body) as HTMLElement | null
  if (!element || element.nodeType !== 1) {
    throw new AiCostReportError("captureFailed", "sin elemento")
  }
  return element
}

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = fileName
    anchor.rel = "noopener"
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function buildAiCostReportFileName(now: Date = new Date()): string {
  const stamp = now.toISOString().slice(0, 10)
  return `auditoria-costos-ia-${stamp}.pdf`
}

/**
 * Flujo del reporte (mismo que los demás reportes):
 * 1. preview `{ templateId, filters }` → contexto
 * 2. genera el HTML de la plantilla (iframe aislado)
 * 3. genera el PDF, lo descarga y lo sube al historial
 */
export async function generateAiCostReport(input: {
  templateId: string
  filters: Record<string, string>
  locale?: string
}): Promise<AiCostReportResult> {
  const template = await fetchTemplateById(input.templateId)
  const rawTemplate = template?.contentTemplate?.trim() ?? ""
  if (!template || !rawTemplate) {
    throw new AiCostReportError(
      "templateMissing",
      "La plantilla vinculada está vacía o no existe."
    )
  }

  const parsed = safeParseReportSchema(rawTemplate)
  if (parsed.success === false) {
    throw new AiCostReportError("templateInvalid", parsed.error)
  }

  const preview = await generateReportDocumentPreview({
    templateId: input.templateId,
    filters: input.filters,
  })

  const origin = typeof window !== "undefined" ? window.location.origin : ""
  const context = buildAiCostAuditTemplateContext(preview.context ?? {}, {
    generatedAt: formatGeneratedAtForPdf(),
    logoUrl: await loadLogoPngDataUri(origin),
    locale: input.locale,
  })

  const html = wrapReportPreviewHtml(renderReportSchemaToHtml(parsed.data, context), {
    locale: input.locale,
  }).replace(
    "</head>",
    `<style>${CAPTURE_CSS}</style></head>`
  )

  const host = document.createElement("div")
  host.setAttribute("aria-hidden", "true")
  host.style.cssText =
    `position:fixed;left:-10000px;top:0;width:${CAPTURE_PAGE_WIDTH_PX}px;height:800px;overflow:hidden;pointer-events:none;`
  const iframe = document.createElement("iframe")
  iframe.setAttribute("sandbox", "allow-same-origin")
  iframe.title = "ai-cost-report-capture"
  iframe.style.cssText = `width:${CAPTURE_PAGE_WIDTH_PX}px;height:800px;border:0;`
  iframe.srcdoc = html
  host.appendChild(iframe)
  document.body.appendChild(host)

  let blob: Blob
  try {
    const element = await waitForIframeReady(iframe)
    iframe.style.height = `${Math.max(800, element.scrollHeight + 48)}px`
    blob = await captureElementAsPdfBlob({
      element,
      orientation: "portrait",
      format: "letter",
      scale: 2,
      marginMm: 0,
    })
  } finally {
    host.remove()
  }

  const fileName = buildAiCostReportFileName()
  triggerDownload(blob, fileName)

  if (!preview.historyId) {
    return { savedToHistory: false, historyWarning: "noHistoryId" }
  }
  if (blob.size > UPLOAD_MAX_BYTES_20_MB) {
    return { savedToHistory: false, historyWarning: "tooLarge" }
  }
  try {
    await uploadReportDocumentPdf({
      historyId: preview.historyId,
      file: blob,
      fileName,
    })
    return { savedToHistory: true }
  } catch {
    return { savedToHistory: false, historyWarning: "uploadFailed" }
  }
}
