/** Group id. Ranking uses one group per vacancy so each header repeats on its own rows. */
export type PdfBlockGroup = string | null

export interface PdfBlock {
  id: string
  height: number
  group: PdfBlockGroup
  /** True only for the sticky/repeated header row of a group. */
  repeat: boolean
  /** Do not leave this block as the last item on a page when the next block fits with it. */
  keepWithNext?: boolean
  /** How many following blocks must stay with this one. Defaults to 1 when keepWithNext is set. */
  keepWithNextCount?: number
}

function pairGap(
  previous: PdfBlock | null,
  next: PdfBlock,
  withinGroupPx: number,
  betweenSectionsPx: number,
): number {
  if (!previous) return 0
  if (previous.group && previous.group === next.group) return withinGroupPx
  return betweenSectionsPx
}

function keepCountOf(block: PdfBlock): number {
  if (block.keepWithNextCount && block.keepWithNextCount > 0) {
    return block.keepWithNextCount
  }
  return block.keepWithNext ? 1 : 0
}

function readKeepCount(raw: string | null): number {
  if (!raw) return 0
  if (raw === "true") return 1
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1) return 0
  return parsed
}

export interface PdfPagePlan {
  blockIds: string[]
  /** When set, clone this header block onto the page before the listed blocks. */
  repeatHeaderId: string | null
}

/**
 * Packs measured blocks into pages. Cuts fall between blocks. When a group
 * continues on a later page, `repeatHeaderId` points at that group's header
 * so the caller can clone it. An oversized block occupies a page alone.
 * `gapPx` is the gap inside a group. `sectionGapPx` is the gap when the
 * group changes. A block can ask to stay with the next N blocks.
 */
export function planPdfPages(
  blocks: readonly PdfBlock[],
  pageContentHeightPx: number,
  gapPx = 0,
  sectionGapPx = gapPx,
): PdfPagePlan[] {
  if (blocks.length === 0) return []
  if (pageContentHeightPx <= 0) {
    return blocks.map((block) => ({
      blockIds: [block.id],
      repeatHeaderId: null,
    }))
  }

  const headerByGroup = new Map<string, PdfBlock>()
  for (const block of blocks) {
    if (block.repeat && block.group) {
      headerByGroup.set(block.group, block)
    }
  }

  const pages: PdfPagePlan[] = []
  let currentIds: string[] = []
  let placed: PdfBlock[] = []
  let used = 0
  let pageHasGroupHeader = false
  let pageRepeatHeaderId: string | null = null
  let pageRepeatHeader: PdfBlock | null = null

  const flush = () => {
    if (currentIds.length === 0) return
    pages.push({
      blockIds: currentIds,
      repeatHeaderId: pageRepeatHeaderId,
    })
    currentIds = []
    placed = []
    used = 0
    pageHasGroupHeader = false
    pageRepeatHeaderId = null
    pageRepeatHeader = null
  }

  const previous = () => placed[placed.length - 1] ?? pageRepeatHeader

  const place = (block: PdfBlock) => {
    used += pairGap(previous(), block, gapPx, sectionGapPx) + block.height
    currentIds.push(block.id)
    placed.push(block)
  }

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]!
    const keepCount = keepCountOf(block)
    if (keepCount > 0 && currentIds.length > 0) {
      let chain = block.height
      let cursor = block
      let included = 0
      for (
        let step = 1;
        step <= keepCount && index + step < blocks.length;
        step += 1
      ) {
        const next = blocks[index + step]!
        chain += pairGap(cursor, next, gapPx, sectionGapPx) + next.height
        cursor = next
        included += 1
      }
      if (included > 0 && chain <= pageContentHeightPx) {
        const cost =
          pairGap(previous(), block, gapPx, sectionGapPx) + chain
        if (used + cost > pageContentHeightPx) flush()
      }
    }

    if (block.repeat) {
      const cost = pairGap(previous(), block, gapPx, sectionGapPx) + block.height
      if (currentIds.length > 0 && used + cost > pageContentHeightPx) flush()
      if (
        block.height > pageContentHeightPx &&
        currentIds.length === 0 &&
        !pageRepeatHeaderId
      ) {
        pages.push({ blockIds: [block.id], repeatHeaderId: null })
        continue
      }
      place(block)
      pageHasGroupHeader = true
      // A header that starts the page is the real header. A header that
      // arrives after a continued group must not drop that continuation.
      if (placed.length === 1) {
        pageRepeatHeaderId = null
        pageRepeatHeader = null
      }
      continue
    }

    if (block.height > pageContentHeightPx) {
      flush()
      pages.push({ blockIds: [block.id], repeatHeaderId: null })
      continue
    }

    const group = block.group
    const header = group ? headerByGroup.get(group) : undefined

    if (currentIds.length > 0) {
      const totalCost =
        pairGap(previous(), block, gapPx, sectionGapPx) + block.height
      if (used + totalCost > pageContentHeightPx) {
        flush()
        if (group && header) {
          pageRepeatHeaderId = header.id
          pageRepeatHeader = header
          used =
            header.height +
            pairGap(header, block, gapPx, sectionGapPx) +
            block.height
        } else {
          used = block.height
        }
        currentIds.push(block.id)
        placed.push(block)
        pageHasGroupHeader = false
        continue
      }
    }

    const needsRepeatHeader =
      Boolean(group && header) &&
      currentIds.length === 0 &&
      !pageHasGroupHeader &&
      !pageRepeatHeaderId

    if (needsRepeatHeader && header) {
      pageRepeatHeaderId = header.id
      pageRepeatHeader = header
      used +=
        header.height +
        pairGap(header, block, gapPx, sectionGapPx) +
        block.height
      currentIds.push(block.id)
      placed.push(block)
      continue
    }

    place(block)
  }

  flush()
  return pages
}

export const PDF_BLOCK_ATTR = "data-pdf-block"
export const PDF_BLOCK_ID_ATTR = "data-pdf-block-id"
export const PDF_GROUP_ATTR = "data-pdf-group"
export const PDF_REPEAT_ATTR = "data-pdf-repeat"
export const PDF_KEEP_WITH_NEXT_ATTR = "data-pdf-keep-with-next"
export const PDF_CHART_ATTR = "data-pdf-chart"

/** Reads `[data-pdf-block]` nodes in document order and assigns stable ids. */
export function measurePdfBlocks(root: HTMLElement): PdfBlock[] {
  const nodes = Array.from(
    root.querySelectorAll<HTMLElement>(`[${PDF_BLOCK_ATTR}]`),
  )
  return nodes.map((el, index) => {
    const id = el.getAttribute(PDF_BLOCK_ID_ATTR) || `pdf-block-${index}`
    el.setAttribute(PDF_BLOCK_ID_ATTR, id)
    const groupRaw = el.getAttribute(PDF_GROUP_ATTR)?.trim() ?? ""
    const group: PdfBlockGroup = groupRaw ? groupRaw : null
    const repeat = el.getAttribute(PDF_REPEAT_ATTR) === "true"
    const keepWithNextCount = readKeepCount(
      el.getAttribute(PDF_KEEP_WITH_NEXT_ATTR),
    )
    const keepWithNext = keepWithNextCount > 0
    const height = Math.ceil(el.getBoundingClientRect().height)
    return {
      id,
      height: Math.max(1, height),
      group,
      repeat,
      keepWithNext,
      keepWithNextCount,
    }
  })
}

/**
 * Builds one off-DOM container per planned page by deep-cloning blocks.
 * Repeated headers are cloned; chart nodes are never used as repeat headers.
 */
function elementGap(
  current: HTMLElement,
  next: HTMLElement,
  withinGroupPx: number,
  betweenSectionsPx: number,
): number {
  const left = current.getAttribute(PDF_GROUP_ATTR)?.trim() ?? ""
  const right = next.getAttribute(PDF_GROUP_ATTR)?.trim() ?? ""
  if (left && left === right) return withinGroupPx
  return betweenSectionsPx
}

function revealContinuationMarker(node: HTMLElement): void {
  node.querySelectorAll<HTMLElement>("[data-pdf-continuation]").forEach((el) => {
    el.style.display = "inline"
  })
}

export function buildPdfPageContainers(
  root: HTMLElement,
  pages: readonly PdfPagePlan[],
  widthPx: number,
  gapPx = 20,
  sectionGapPx = gapPx,
): HTMLElement[] {
  const byId = new Map<string, HTMLElement>()
  root.querySelectorAll<HTMLElement>(`[${PDF_BLOCK_ATTR}]`).forEach((el) => {
    const id = el.getAttribute(PDF_BLOCK_ID_ATTR)
    if (id) byId.set(id, el)
  })

  return pages.map((page) => {
    const container = document.createElement("div")
    container.style.width = `${widthPx}px`
    container.style.display = "block"
    container.style.background = "#FFFFFF"
    container.style.boxSizing = "border-box"
    container.style.padding = "0"
    container.style.letterSpacing = "0px"
    container.style.wordSpacing = "normal"
    container.style.fontFeatureSettings = "normal"
    container.style.fontKerning = "none"

    const nodes: HTMLElement[] = []
    if (page.repeatHeaderId) {
      const header = byId.get(page.repeatHeaderId)
      if (header) {
        const clone = header.cloneNode(true) as HTMLElement
        revealContinuationMarker(clone)
        nodes.push(clone)
      }
    }
    for (const id of page.blockIds) {
      const el = byId.get(id)
      if (el) nodes.push(el.cloneNode(true) as HTMLElement)
    }
    nodes.forEach((node, index) => {
      node.style.letterSpacing = "0px"
      node.style.wordSpacing = "normal"
      node.style.fontFeatureSettings = "normal"
      container.appendChild(node)
      const next = nodes[index + 1]
      if (!next) return
      const gap = elementGap(node, next, gapPx, sectionGapPx)
      if (gap <= 0) return
      const spacer = document.createElement("div")
      spacer.setAttribute("data-pdf-gap", "true")
      spacer.style.display = "block"
      spacer.style.height = `${gap}px`
      spacer.style.width = "100%"
      spacer.style.overflow = "hidden"
      container.appendChild(spacer)
    })
    return container
  })
}

/** Content height in CSS pixels for an A4 page at a fixed content width. */
export function pdfPageContentHeightPx(
  widthPx: number,
  orientation: "portrait" | "landscape" = "landscape",
  marginMm = 6,
  format: "a4" | "letter" = "a4",
): number {
  const sizes = {
    a4: { short: 210, long: 297 },
    letter: { short: 215.9, long: 279.4 },
  } as const
  const { short, long } = sizes[format]
  const pageWidthMm = orientation === "landscape" ? long : short
  const pageHeightMm = orientation === "landscape" ? short : long
  const contentWidthMm = pageWidthMm - marginMm * 2
  const contentHeightMm = pageHeightMm - marginMm * 2
  if (contentWidthMm <= 0) return 1
  return Math.floor(widthPx * (contentHeightMm / contentWidthMm))
}
