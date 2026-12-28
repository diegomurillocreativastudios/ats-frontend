import puppeteer from "puppeteer-core"
import { withTechnicalSheetPdfSlot } from "@/lib/technical-sheet/pdf-chromium-concurrency"
import {
  TECHNICAL_SHEET_PDF_MAX_PAGES,
  TECHNICAL_SHEET_PDF_SET_CONTENT_TIMEOUT_MS,
} from "@/lib/technical-sheet/pdf-chromium-limits"
import { buildPdfChromiumLaunchOptions } from "@/lib/technical-sheet/pdf-chromium-launch"
import { applyPdfChromiumNetworkPolicy } from "@/lib/technical-sheet/pdf-chromium-network-policy"
import {
  getTechnicalSheetPdfPageOptions,
  renderHtmlToPdfBuffer,
  resolveChromiumExecutablePathForPdf,
  waitForTechnicalSheetPdfDocumentAssets,
} from "@/lib/technical-sheet/html-to-pdf-chromium"
import {
  TECHNICAL_SHEET_CONTENT_AVAILABLE_HEIGHT_PX,
  TECHNICAL_SHEET_CONTENT_INNER_WIDTH_PX,
} from "@/lib/technical-sheet/technical-sheet-page-constants"
import {
  buildTechnicalSheetPageHtml,
  TECHNICAL_SHEET_MULTI_PAGE_STYLES,
  type TechnicalSheetCompanyBrandHeader,
  type TechnicalSheetPageHeaderFields,
} from "@/lib/technical-sheet/technical-sheet-page-shell"
import { ensureTechnicalSheetPdfDocument } from "@/lib/technical-sheet/wrap-technical-sheet-html-for-pdf"

export interface RenderPaginatedTechnicalSheetPdfOptions {
  companyBrand?: TechnicalSheetCompanyBrandHeader | null
  locale?: string | null
}

/**
 * PDF con hojas Letter reales: mide `<article>` en Chromium, parte en `.technical-sheet-page`
 * y vuelve a renderizar antes de `page.pdf`.
 */
export async function renderPaginatedTechnicalSheetPdfFromInterpolated(
  interpolatedFragment: string,
  header: TechnicalSheetPageHeaderFields,
  logoUrl: string,
  options?: RenderPaginatedTechnicalSheetPdfOptions
): Promise<Buffer> {
  const safeLogo = logoUrl.replace(/"/g, "")
  const companyBrand = options?.companyBrand ?? null
  const locale = options?.locale
  if (
    interpolatedFragment.includes("technical-sheet-page") &&
    interpolatedFragment.includes("technical-sheet-doc")
  ) {
    return renderHtmlToPdfBuffer(ensureTechnicalSheetPdfDocument(interpolatedFragment, locale))
  }

  const measureDoc = ensureTechnicalSheetPdfDocument(
    `${TECHNICAL_SHEET_MULTI_PAGE_STYLES}<div class="technical-sheet-measure-root" style="width:816px;margin:0 auto;background:#fff">${interpolatedFragment}</div>`,
    locale
  )

  return withTechnicalSheetPdfSlot(async () => {
    const executablePath = await resolveChromiumExecutablePathForPdf()
    const launchOptions = buildPdfChromiumLaunchOptions(executablePath)

    let browser: import("puppeteer-core").Browser | undefined
    try {
      browser = await puppeteer.launch(launchOptions)
      const page = await browser.newPage()
      try {
        await applyPdfChromiumNetworkPolicy(page)
        await page.emulateMediaType("screen")
        await page.setContent(measureDoc, {
          waitUntil: "load",
          timeout: TECHNICAL_SHEET_PDF_SET_CONTENT_TIMEOUT_MS,
        })
        await waitForTechnicalSheetPdfDocumentAssets(page)

        const articleBodies = await page.evaluate(
          (dims: { maxContentPx: number; innerW: number }) => {
            const maxContentPx = dims.maxContentPx
            const TECH_SHEET_INNER_W = dims.innerW

            function measureHtmlBlock(doc: Document, html: string): number {
              const ghost = doc.createElement("div")
              ghost.setAttribute(
                "style",
                `position:absolute;left:-99999px;top:0;width:${TECH_SHEET_INNER_W}px;visibility:hidden;pointer-events:none;font-size:13.5px;line-height:1.42;color:#256D35`
              )
              ghost.innerHTML = `<div style="width:${TECH_SHEET_INNER_W}px;box-sizing:border-box"><article class="ts-article" style="display:flow-root;margin:0;padding:0">${html}</article></div>`
              doc.body.appendChild(ghost)
              const articleEl = ghost.querySelector("article.ts-article") as HTMLElement | null
              const h =
                articleEl?.offsetHeight ??
                (ghost.firstElementChild as HTMLElement).scrollHeight
              ghost.remove()
              return h
            }

            function cloneListWithItems(list: Element, items: Element[]): string {
              const clone = list.cloneNode(false) as HTMLElement
              for (const item of items) {
                clone.appendChild(item.cloneNode(true))
              }
              return clone.outerHTML
            }

            function splitOversizedListSection(
              sec: Element,
              doc: Document,
              maxPx: number,
              h0: number
            ): { html: string; h: number }[] | null {
              const children = [...sec.children]
              const h2 = children.find((c) => c.tagName === "H2")
              const rest = children.filter((c) => c.tagName !== "H2")
              if (rest.length !== 1 || rest[0].tagName !== "UL") return null

              const list = rest[0]
              const items = [...list.children].filter((c) => c.tagName === "LI")
              if (items.length < 2) return null

              const blocks: { html: string; h: number }[] = []
              let chunk: Element[] = []
              let isFirst = true

              const flush = () => {
                if (chunk.length === 0) return
                const listHtml = cloneListWithItems(list, chunk)
                const frag = (isFirst && h2 ? h2.outerHTML : "") + listHtml
                isFirst = false
                blocks.push({ html: frag, h: measureHtmlBlock(doc, frag) })
                chunk = []
              }

              for (const item of items) {
                const trial = [...chunk, item]
                const listHtml = cloneListWithItems(list, trial)
                const frag =
                  (isFirst && h2 && chunk.length === 0 ? h2.outerHTML : "") + listHtml
                const h = measureHtmlBlock(doc, frag)
                if (h > maxPx && chunk.length > 0) {
                  flush()
                  chunk = [item]
                  continue
                }
                chunk = trial
              }
              flush()

              if (blocks.length === 0) return null
              if (blocks.length === 1 && blocks[0].h >= h0) return null
              return blocks
            }

            function buildFlatBlocks(article: Element, doc: Document, maxPx: number) {
              const sections = [...article.querySelectorAll(":scope > section")]
              if (sections.length === 0) {
                const inner = article.innerHTML.trim() || "<p></p>"
                const h = measureHtmlBlock(doc, inner)
                return [{ html: inner, h }]
              }

              const blocks: { html: string; h: number }[] = []
              for (const sec of sections) {
                const outer = sec.outerHTML
                const h0 = measureHtmlBlock(doc, outer)
                if (h0 <= maxPx) {
                  blocks.push({ html: outer, h: h0 })
                  continue
                }

                const listSplit = splitOversizedListSection(sec, doc, maxPx, h0)
                if (listSplit) {
                  blocks.push(...listSplit)
                  continue
                }

                const children = [...sec.children]
                const h2 = children.find((c) => c.tagName === "H2")
                const rest = children.filter((c) => c.tagName !== "H2")
                if (rest.length <= 1) {
                  blocks.push({ html: outer, h: h0 })
                  continue
                }

                let isFirst = true
                for (const node of rest) {
                  const frag =
                    (isFirst && h2 ? h2.outerHTML : "") + (node as HTMLElement).outerHTML
                  isFirst = false
                  blocks.push({ html: frag, h: measureHtmlBlock(doc, frag) })
                }
              }
              return blocks
            }

            function packBlocks(
              blocks: { html: string; h: number }[],
              maxPx: number,
              doc: Document
            ): string[][] {
              const pages: string[][] = []
              let cur: string[] = []

              for (const b of blocks) {
                if (b.h > maxPx) {
                  if (cur.length) {
                    pages.push(cur)
                    cur = []
                  }
                  pages.push([b.html])
                  continue
                }

                const trial = [...cur, b.html]
                const trialH = measureHtmlBlock(doc, trial.join(""))
                if (trialH <= maxPx) {
                  cur = trial
                  continue
                }

                if (cur.length) pages.push(cur)
                cur = [b.html]
              }

              if (cur.length) pages.push(cur)
              return pages
            }

            function paginateBodies(article: Element | null, maxPx: number): string[] {
              if (!article) {
                return [`<article class="ts-article"></article>`]
              }
              const doc = article.ownerDocument
              if (!doc?.body) {
                return [`<article class="ts-article">${article.innerHTML}</article>`]
              }
              const flat = buildFlatBlocks(article, doc, maxPx)
              if (flat.length === 0) {
                return [`<article class="ts-article"></article>`]
              }
              const packed = packBlocks(flat, maxPx, doc)
              return packed.map((parts) => `<article class="ts-article">${parts.join("")}</article>`)
            }

            const article =
              document.querySelector("article.ts-article") || document.querySelector("article")
            return paginateBodies(article, maxContentPx)
          },
          {
            maxContentPx: TECHNICAL_SHEET_CONTENT_AVAILABLE_HEIGHT_PX,
            innerW: TECHNICAL_SHEET_CONTENT_INNER_WIDTH_PX,
          }
        )

        const limitedBodies = articleBodies.slice(0, TECHNICAL_SHEET_PDF_MAX_PAGES)
        const pages = limitedBodies.map((body) =>
          buildTechnicalSheetPageHtml({
            bodyHtml: body,
            header,
            logoUrl: safeLogo,
            companyBrand,
          })
        )

        const finalHtml = ensureTechnicalSheetPdfDocument(
          `${TECHNICAL_SHEET_MULTI_PAGE_STYLES}<main class="technical-sheet-doc">${pages.join("")}</main>`,
          locale
        )

        await page.emulateMediaType("print")
        await page.setContent(finalHtml, {
          waitUntil: "load",
          timeout: TECHNICAL_SHEET_PDF_SET_CONTENT_TIMEOUT_MS,
        })
        await waitForTechnicalSheetPdfDocumentAssets(page)
        const buf = await page.pdf(getTechnicalSheetPdfPageOptions())
        return Buffer.from(buf)
      } finally {
        await page.close().catch(() => {})
      }
    } finally {
      await browser?.close().catch(() => {})
    }
  })
}
