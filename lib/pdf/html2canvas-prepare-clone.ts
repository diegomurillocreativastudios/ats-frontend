const MODERN_COLOR_FUNCTION_RE =
  /(?:oklab|oklch|color-mix|lab|lch)\((?:[^()]*|\([^()]*\))*\)/gi

const COLOR_RELATED_PROPERTIES = new Set([
  "color",
  "background",
  "background-color",
  "background-image",
  "border",
  "border-color",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "outline-color",
  "text-decoration-color",
  "column-rule-color",
  "caret-color",
  "fill",
  "stroke",
  "box-shadow",
  "text-shadow",
])

let colorProbeCanvas: HTMLCanvasElement | null = null

/**
 * Convierte un color moderno (oklab/oklch/etc.) a un valor que html2canvas entiende (#rrggbb).
 */
export function normalizeColorForHtml2Canvas(color: string): string {
  const trimmed = color.trim()
  if (!trimmed || trimmed === "none" || trimmed === "transparent") return trimmed
  if (!MODERN_COLOR_FUNCTION_RE.test(trimmed)) return trimmed

  MODERN_COLOR_FUNCTION_RE.lastIndex = 0

  if (!colorProbeCanvas && typeof document !== "undefined") {
    colorProbeCanvas = document.createElement("canvas")
  }

  const ctx = colorProbeCanvas?.getContext("2d")
  if (!ctx) return "#000000"

  try {
    ctx.fillStyle = "#000000"
    ctx.fillStyle = trimmed
    return ctx.fillStyle
  } catch {
    return "#000000"
  }
}

/**
 * Reemplaza funciones de color modernas dentro de un valor CSS (p. ej. box-shadow).
 */
export function sanitizeCSSValueForHtml2Canvas(value: string): string {
  if (!value || !MODERN_COLOR_FUNCTION_RE.test(value)) return value

  MODERN_COLOR_FUNCTION_RE.lastIndex = 0
  return value.replace(MODERN_COLOR_FUNCTION_RE, (match) => normalizeColorForHtml2Canvas(match))
}

export function sanitizeCssTextForHtml2Canvas(css: string): string {
  if (!css || !MODERN_COLOR_FUNCTION_RE.test(css)) return css
  MODERN_COLOR_FUNCTION_RE.lastIndex = 0
  return css.replace(MODERN_COLOR_FUNCTION_RE, (match) => normalizeColorForHtml2Canvas(match))
}

function extractFontFaceCss(css: string): string {
  const faces: string[] = []
  const pattern = /@font-face\s*\{[^}]*\}/gi
  let match: RegExpExecArray | null
  while ((match = pattern.exec(css))) {
    if (!MODERN_COLOR_FUNCTION_RE.test(match[0])) faces.push(match[0])
    MODERN_COLOR_FUNCTION_RE.lastIndex = 0
  }
  return faces.join("\n")
}

function stripStylesheetsFromClone(clonedDoc: Document): void {
  const fontFaces: string[] = []
  clonedDoc.querySelectorAll("style").forEach((styleEl) => {
    const css = styleEl.textContent ?? ""
    const faces = extractFontFaceCss(css)
    if (faces) fontFaces.push(faces)
  })
  clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((node) => node.remove())
  clonedDoc.querySelectorAll("style").forEach((styleEl) => {
    if (styleEl.textContent) {
      styleEl.textContent = sanitizeCssTextForHtml2Canvas(styleEl.textContent)
    }
  })
  if (fontFaces.length === 0 || !clonedDoc.head) return
  const fontStyle = clonedDoc.createElement("style")
  fontStyle.setAttribute("data-pdf-font-face", "true")
  fontStyle.textContent = fontFaces.join("\n")
  clonedDoc.head.appendChild(fontStyle)
}

const TEXT_SPACING_RESET: Record<string, string> = {
  "letter-spacing": "0px",
  "word-spacing": "normal",
  "font-feature-settings": "normal",
  "font-kerning": "none",
  "font-variant-ligatures": "none",
}

/**
 * html2canvas drops space glyphs when letter-spacing is not exactly 0.
 * Force a zero letter-spacing and give each word gap a real inline-block width
 * so words cannot render glued together.
 */
export function preserveWordGapsForHtml2Canvas(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]
  for (const element of elements) {
    const isHeading = /^H[1-3]$/.test(element.tagName)
    for (const [property, value] of Object.entries(TEXT_SPACING_RESET)) {
      if (property === "word-spacing" && isHeading) {
        element.style.setProperty(property, "0.1em")
        continue
      }
      element.style.setProperty(property, value)
    }
    element.style.setProperty("text-rendering", "geometricPrecision")
  }

  const textNodes: Text[] = []
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let current = walker.nextNode()
  while (current) {
    if (current.nodeType === Node.TEXT_NODE && current.textContent?.includes(" ")) {
      textNodes.push(current as Text)
    }
    current = walker.nextNode()
  }

  for (const textNode of textNodes) {
    const parent = textNode.parentNode
    if (!parent) continue
    const parts = textNode.data.split(" ")
    const fragment = parent.ownerDocument.createDocumentFragment()
    parts.forEach((part, index) => {
      if (part) fragment.appendChild(parent.ownerDocument.createTextNode(part))
      if (index >= parts.length - 1) return
      const spacer = parent.ownerDocument.createElement("span")
      spacer.setAttribute("data-pdf-word-gap", "true")
      spacer.textContent = "\u00A0"
      spacer.style.display = "inline-block"
      spacer.style.width = "0.28em"
      spacer.style.minWidth = "4px"
      spacer.style.whiteSpace = "pre"
      spacer.style.letterSpacing = "0px"
      spacer.style.fontKerning = "none"
      fragment.appendChild(spacer)
    })
    parent.replaceChild(fragment, textNode)
  }

  separatePercentSigns(root)
}

const PERCENT_MARK_MARGIN = "0.06em"

/** Puts "%" in its own span with one fixed gap. No negative letter-spacing. */
function separatePercentSigns(root: HTMLElement): void {
  const textNodes: Text[] = []
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let current = walker.nextNode()
  while (current) {
    const data = current.textContent ?? ""
    if (data.includes("%")) textNodes.push(current as Text)
    current = walker.nextNode()
  }

  for (const textNode of textNodes) {
    const parent = textNode.parentNode
    if (!parent || (parent instanceof Element && parent.getAttribute("data-pdf-percent") === "true")) {
      continue
    }
    const pieces = textNode.data.split("%")
    if (pieces.length < 2) continue
    const fragment = parent.ownerDocument.createDocumentFragment()
    pieces.forEach((piece, index) => {
      if (piece) fragment.appendChild(parent.ownerDocument.createTextNode(piece))
      if (index >= pieces.length - 1) return
      const mark = parent.ownerDocument.createElement("span")
      mark.setAttribute("data-pdf-percent", "true")
      mark.textContent = "%"
      fragment.appendChild(mark)
    })
    parent.replaceChild(fragment, textNode)
  }

  root.querySelectorAll<HTMLElement>("[data-pdf-percent]").forEach((mark) => {
    mark.style.marginLeft = PERCENT_MARK_MARGIN
    mark.style.letterSpacing = "0px"
    mark.style.fontKerning = "normal"
    mark.style.position = "static"
    mark.style.left = "auto"
    const host = mark.parentElement
    if (!host) return
    host.style.fontKerning = "normal"
    host.style.fontVariantNumeric = "proportional-nums"
    host.style.letterSpacing = "0px"
    host.style.textRendering = "auto"
  })
}

function walkElementsInParallel(
  source: Element,
  clone: Element,
  visit: (source: Element, clone: Element) => void
): void {
  visit(source, clone)
  const sourceChildren = source.children
  const cloneChildren = clone.children
  const len = Math.min(sourceChildren.length, cloneChildren.length)
  for (let i = 0; i < len; i += 1) {
    walkElementsInParallel(sourceChildren[i], cloneChildren[i], visit)
  }
}

function inlineComputedStylesForHtml2Canvas(
  sourceRoot: HTMLElement,
  cloneRoot: HTMLElement,
  sourceView: Window
): void {
  walkElementsInParallel(sourceRoot, cloneRoot, (source, clone) => {
    if (!(source instanceof HTMLElement) || !(clone instanceof HTMLElement)) return

    const computed = sourceView.getComputedStyle(source)
    const declarations: string[] = []

    for (let i = 0; i < computed.length; i += 1) {
      const prop = computed[i]
      let value = computed.getPropertyValue(prop)
      if (!value || value === "initial") continue

      if (COLOR_RELATED_PROPERTIES.has(prop) || MODERN_COLOR_FUNCTION_RE.test(value)) {
        value = sanitizeCSSValueForHtml2Canvas(value)
      }

      declarations.push(`${prop}:${value}`)
    }

    if (declarations.length > 0) {
      clone.style.cssText = `${declarations.join(";")};${clone.style.cssText}`
    }

    const inlineStyle = clone.getAttribute("style")
    if (inlineStyle && MODERN_COLOR_FUNCTION_RE.test(inlineStyle)) {
      clone.setAttribute("style", sanitizeCssTextForHtml2Canvas(inlineStyle))
    }
  })
}

/**
 * Prepara el documento clonado para html2canvas (Tailwind v4 / oklab).
 * Quita hojas externas que html2canvas no puede parsear e inlinea estilos calculados en RGB.
 */
export function prepareHtml2CanvasClone(
  clonedDoc: Document,
  sourceRoot: HTMLElement,
  cloneRoot: HTMLElement
): void {
  stripStylesheetsFromClone(clonedDoc)

  const sourceView = sourceRoot.ownerDocument?.defaultView
  if (!sourceView) return

  inlineComputedStylesForHtml2Canvas(sourceRoot, cloneRoot, sourceView)
  preserveWordGapsForHtml2Canvas(cloneRoot)
}
