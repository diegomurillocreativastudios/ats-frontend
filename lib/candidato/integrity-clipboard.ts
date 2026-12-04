/**
 * T2799 fase 2: clasifica de dónde sale / a dónde va un copiar, cortar o pegar.
 * Las zonas se marcan en el DOM con `data-integrity-zone="question|answer"`.
 * Del texto copiado o cortado solo se mide la longitud; del pegado dentro de la respuesta
 * se envía un extracto recortado (el back lo depura y guarda 500 caracteres).
 */
export type ClipboardSource = "question" | "answer" | "other"
export type PasteTarget = "answer" | "other"

/** El back guarda 500; se acepta hasta 1000 para no superar el tope de `keepalive` (~64 KB). */
export const INTEGRITY_PASTE_TEXT_MAX = 1000

export function zoneOf(node: Node | null | undefined): ClipboardSource {
  const element = node instanceof Element ? node : (node?.parentElement ?? null)
  const zone = element?.closest("[data-integrity-zone]")?.getAttribute("data-integrity-zone")
  return zone === "question" || zone === "answer" ? zone : "other"
}

function isTextControl(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
}

/** Origen y longitud de lo seleccionado (copy/cut). Nunca lee el contenido de los campos. */
export function describeSelection(doc: Document): { source: ClipboardSource; chars: number } {
  const active = doc.activeElement
  if (isTextControl(active)) {
    const start = active.selectionStart ?? 0
    const end = active.selectionEnd ?? 0
    if (end > start) return { source: zoneOf(active), chars: end - start }
  }
  const selection = doc.getSelection()
  return { source: zoneOf(selection?.anchorNode), chars: selection?.toString().length ?? 0 }
}

/** Pegado: `answer` solo si cae dentro del campo de respuesta; `text` solo en ese caso. */
export function describePaste(event: ClipboardEvent): {
  target: PasteTarget
  chars: number
  text?: string
} {
  const raw = event.clipboardData?.getData("text") ?? ""
  const target: PasteTarget = zoneOf(event.target as Node | null) === "answer" ? "answer" : "other"
  return target === "answer"
    ? { target, chars: raw.length, text: raw.slice(0, INTEGRITY_PASTE_TEXT_MAX) }
    : { target, chars: raw.length }
}
