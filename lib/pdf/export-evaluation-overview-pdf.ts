import { downloadPdfPages } from "@/lib/pdf/download-pdf-pages"
import {
  EVALUATION_PDF_GAP_PX,
  EVALUATION_PDF_PAGE_SLACK_PX,
  EVALUATION_PDF_SECTION_GAP_PX,
  EVALUATION_PDF_WIDTH_PX,
} from "@/lib/pdf/evaluation-overview-pdf-constants"
import {
  buildPdfPageContainers,
  measurePdfBlocks,
  pdfPageContentHeightPx,
  planPdfPages,
} from "@/lib/pdf/pdf-page-breaks"

export async function exportEvaluationOverviewPdfFromRoot(
  root: HTMLElement,
  fileName: string,
): Promise<void> {
  // Let Recharts / layout settle after mount.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
  if (document.fonts?.ready) {
    await document.fonts.ready
  }

  const blocks = measurePdfBlocks(root)
  if (blocks.length === 0) {
    throw new Error("El documento PDF no tiene bloques medibles.")
  }

  const pageHeightPx = Math.max(
    1,
    pdfPageContentHeightPx(EVALUATION_PDF_WIDTH_PX, "landscape", 6, "a4") -
      EVALUATION_PDF_PAGE_SLACK_PX,
  )
  const plans = planPdfPages(
    blocks,
    pageHeightPx,
    EVALUATION_PDF_GAP_PX,
    EVALUATION_PDF_SECTION_GAP_PX,
  )
  const pages = buildPdfPageContainers(
    root,
    plans,
    EVALUATION_PDF_WIDTH_PX,
    EVALUATION_PDF_GAP_PX,
    EVALUATION_PDF_SECTION_GAP_PX,
  )

  await downloadPdfPages({
    pages,
    fileName,
    orientation: "landscape",
    format: "a4",
    marginMm: 6,
    releaseFixedLayout: true,
  })
}
