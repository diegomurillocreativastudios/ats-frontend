import { TECHNICAL_SHEET_MULTI_PAGE_STYLES } from "@/lib/technical-sheet/technical-sheet-page-shell"

function htmlLang(locale?: string | null): string {
  return locale?.toLowerCase().startsWith("en") ? "en" : "es"
}

/** Documento HTML multipágina listo para iframe de vista previa o `page.pdf`. */
export function buildPaginatedTechnicalSheetSrcDoc(
  pagesHtml: readonly string[],
  locale?: string | null,
): string {
  const lang = htmlLang(locale)
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"/>${TECHNICAL_SHEET_MULTI_PAGE_STYLES}</head><body><main class="technical-sheet-doc">${pagesHtml.join("")}</main></body></html>`
}
