import { prepareHtml2CanvasClone } from "@/lib/pdf/html2canvas-prepare-clone"
import { releaseFixedLayoutForPdf } from "@/lib/pdf/release-fixed-layout-for-pdf"
import { resolveHtml2CanvasScale } from "@/lib/pdf/resolve-html2canvas-scale"

export interface DownloadPdfPagesOptions {
  pages: HTMLElement[]
  fileName?: string
  orientation?: "portrait" | "landscape"
  format?: "a4" | "letter"
  scale?: number
  marginMm?: number
  /** Unlock max-height / sticky clamps in the html2canvas clone. */
  releaseFixedLayout?: boolean
}

async function captureElementToCanvas(
  element: HTMLElement,
  scale: number,
  releaseFixedLayout: boolean,
) {
  const html2canvas = (await import("html2canvas-pro")).default
  const scrollWidth = Math.max(1, element.scrollWidth)
  const scrollHeight = Math.max(1, element.scrollHeight)
  const safeScale = resolveHtml2CanvasScale(scrollWidth, scrollHeight, scale)

  return html2canvas(element, {
    scale: safeScale,
    useCORS: true,
    allowTaint: false,
    logging: false,
    backgroundColor: "#FFFFFF",
    windowWidth: scrollWidth,
    windowHeight: scrollHeight,
    // Axis bars are SVG images. The default cache of 100 drops later bars.
    maxCacheSize: 4000,
    onclone: (clonedDoc, clonedElement) => {
      if (!(clonedElement instanceof HTMLElement)) return
      prepareHtml2CanvasClone(clonedDoc, element, clonedElement)
      if (releaseFixedLayout) {
        releaseFixedLayoutForPdf(clonedElement)
      }
    },
  })
}

function drawCanvasOntoPdf(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  pdf: any,
  canvas: HTMLCanvasElement,
  marginMm: number,
  format: "a4" | "letter",
  orientation: "portrait" | "landscape",
  startNewPage: boolean,
) {
  const pageWidthMm = pdf.internal.pageSize.getWidth()
  const pageHeightMm = pdf.internal.pageSize.getHeight()
  const contentWidthMm = pageWidthMm - marginMm * 2
  const contentHeightMm = pageHeightMm - marginMm * 2
  const pxPerMm = canvas.width / contentWidthMm
  if (!Number.isFinite(pxPerMm) || pxPerMm <= 0) {
    throw new Error("No se pudo calcular la escala del PDF.")
  }

  let pageHeightPx = Math.floor(contentHeightMm * pxPerMm)
  if (pageHeightPx <= 0) pageHeightPx = canvas.height

  // A few overflow pixels (badge border, shadow) used to become their own
  // blank page. Fit anything under 25% extra onto this page instead.
  if (canvas.height <= pageHeightPx * 1.25) {
    if (startNewPage) pdf.addPage(format, orientation)
    const fit = Math.min(1, pageHeightPx / canvas.height)
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      marginMm,
      marginMm,
      contentWidthMm * fit,
      (canvas.height / pxPerMm) * fit,
    )
    return
  }

  let renderedHeightPx = 0
  let sliceIndex = 0

  while (renderedHeightPx < canvas.height) {
    const remaining = canvas.height - renderedHeightPx
    if (sliceIndex > 0 && remaining <= 8) break
    const sliceHeightPx = Math.max(1, Math.min(pageHeightPx, remaining))

    const pageCanvas = document.createElement("canvas")
    pageCanvas.width = canvas.width
    pageCanvas.height = sliceHeightPx
    const ctx = pageCanvas.getContext("2d")
    if (!ctx) {
      throw new Error("No se pudo crear el contexto del canvas para el PDF.")
    }

    ctx.drawImage(
      canvas,
      0,
      renderedHeightPx,
      canvas.width,
      sliceHeightPx,
      0,
      0,
      canvas.width,
      sliceHeightPx,
    )

    const imgData = pageCanvas.toDataURL("image/png")
    const imgHeightMm = sliceHeightPx / pxPerMm

    if (startNewPage || sliceIndex > 0) {
      pdf.addPage(format, orientation)
    }

    pdf.addImage(imgData, "PNG", marginMm, marginMm, contentWidthMm, imgHeightMm)

    renderedHeightPx += sliceHeightPx
    sliceIndex += 1
  }
}

/**
 * Captures each page element into one landscape/portrait jsPDF.
 * Oversized single pages fall back to height slicing within that page only.
 */
export async function downloadPdfPages({
  pages,
  fileName = `documento-${new Date().toISOString().slice(0, 10)}.pdf`,
  orientation = "landscape",
  format = "a4",
  scale = 2,
  marginMm = 6,
  releaseFixedLayout = true,
}: DownloadPdfPagesOptions): Promise<void> {
  if (typeof window === "undefined") {
    throw new Error("downloadPdfPages solo puede ejecutarse en el cliente.")
  }
  if (pages.length === 0) {
    throw new Error("No hay páginas para exportar.")
  }

  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const { jsPDF } = await import("jspdf")
  const pdf = new jsPDF({
    orientation,
    unit: "mm",
    format,
    compress: true,
  })

  const host = document.createElement("div")
  host.style.position = "fixed"
  host.style.left = "-12000px"
  host.style.top = "0"
  host.style.pointerEvents = "none"
  host.setAttribute("aria-hidden", "true")
  document.body.appendChild(host)

  try {
    for (let index = 0; index < pages.length; index += 1) {
      const page = pages[index]!
      host.appendChild(page)
      // Allow layout/paint before capture.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })

      const canvas = await captureElementToCanvas(
        page,
        scale,
        releaseFixedLayout,
      )
      drawCanvasOntoPdf(
        pdf,
        canvas,
        marginMm,
        format,
        orientation,
        index > 0,
      )
      host.removeChild(page)
    }
  } finally {
    host.remove()
  }

  pdf.save(fileName)
}
