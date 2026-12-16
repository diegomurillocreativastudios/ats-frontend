import { PDF_CHART_ATTR } from "@/lib/pdf/pdf-page-breaks"

/**
 * After styles are inlined for html2canvas, unlock scroll clamps and sticky
 * positioning so text is not clipped. Chart boxes keep a fixed height.
 */
export function releaseFixedLayoutForPdf(cloneRoot: HTMLElement): void {
  const chartSelector = `[${PDF_CHART_ATTR}]`
  const chartNodes = new Set<HTMLElement>()
  cloneRoot.querySelectorAll<HTMLElement>(chartSelector).forEach((el) => {
    chartNodes.add(el)
    el.querySelectorAll<HTMLElement>("*").forEach((child) => chartNodes.add(child))
  })

  const walk = (el: HTMLElement) => {
    el.style.boxShadow = "none"
    const locked =
      el.getAttribute("data-pdf-gap") === "true" ||
      el.getAttribute("data-pdf-clip") === "true"
    if (locked) return

    const isChart = chartNodes.has(el)
    if (!isChart) {
      el.style.maxHeight = "none"
      el.style.overflow = "visible"
      el.style.overflowX = "visible"
      el.style.overflowY = "visible"
      if (el.style.position === "sticky" || el.style.position === "fixed") {
        el.style.position = "static"
      }
      el.style.height = "auto"
    }

    for (const child of Array.from(el.children)) {
      if (child instanceof HTMLElement) walk(child)
    }
  }

  walk(cloneRoot)
}
