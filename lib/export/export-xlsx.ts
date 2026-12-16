import { resolveBffUrl } from "@/lib/api"
import { extractStructuredApiErrorMessage } from "@/lib/api-error"
import { csrfHeaders } from "@/lib/auth/csrf-client"

export type ExportXlsxParams = Record<
  string,
  string | number | boolean | null | undefined
>

export interface ExportXlsxError extends Error {
  status: number
}

const DEFAULT_FILE_NAME = "export.xlsx"
const MAX_ROWS_MESSAGE = /50[ ,.]?000/

export function buildExportQuery(params: ExportXlsxParams): string {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue
    const s = String(value).trim()
    if (s === "") continue
    sp.set(key, s)
  }
  const q = sp.toString()
  return q ? `?${q}` : ""
}

export function parseContentDispositionFileName(
  disposition: string | null | undefined
): string {
  const match = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(
    disposition ?? ""
  )
  const raw = match?.[1] ?? match?.[2]
  if (!raw) return DEFAULT_FILE_NAME
  try {
    return decodeURIComponent(raw).trim() || DEFAULT_FILE_NAME
  } catch {
    return raw.trim() || DEFAULT_FILE_NAME
  }
}

/**
 * Mensaje para un 400: el texto del límite de filas (español) se muestra tal
 * cual; el resto de validaciones llegan en inglés y se reemplazan por uno genérico.
 */
export function resolveExport400Message(
  text: string,
  contentType: string,
  fallbacks: { invalidFilters: string }
): string {
  const trimmed = text.trim()
  if (contentType.includes("json")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown
      const msg = extractStructuredApiErrorMessage(
        parsed && typeof parsed === "object"
          ? (parsed as Record<string, unknown>)
          : {}
      )
      if (msg && MAX_ROWS_MESSAGE.test(msg)) return msg
    } catch {
      /* cae al mensaje genérico */
    }
    return fallbacks.invalidFilters
  }
  if (trimmed && MAX_ROWS_MESSAGE.test(trimmed)) return trimmed
  return fallbacks.invalidFilters
}

export interface ExportXlsxOptions {
  /** Mensajes localizados del front. */
  messages: {
    invalidFilters: string
    notFound?: string
    generic: string
  }
}

function triggerDownload(blob: Blob, fileName: string): void {
  const href = URL.createObjectURL(blob)
  try {
    const a = document.createElement("a")
    a.href = href
    a.download = fileName
    a.rel = "noopener"
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    // Revocar en el siguiente ciclo evita cancelar la descarga en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(href), 0)
  }
}

async function requestBlob(url: string): Promise<Response> {
  return fetch(url, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  })
}

/**
 * Descarga un .xlsx desde el backend (vía BFF, que añade el Authorization).
 * Lee el cuerpo como binario sin pasar por `apiClient` (que decodifica texto/JSON).
 */
export async function exportXlsx(
  endpoint: string,
  params: ExportXlsxParams,
  options: ExportXlsxOptions
): Promise<string> {
  if (typeof window === "undefined") {
    throw new Error("exportXlsx solo puede ejecutarse en el cliente.")
  }
  const url = `${resolveBffUrl(endpoint)}${buildExportQuery(params)}`

  let res = await requestBlob(url)
  if (res.status === 401) {
    const refreshed = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: await csrfHeaders(),
    })
      .then((r) => r.ok)
      .catch(() => false)
    if (refreshed) {
      res = await requestBlob(url)
    } else {
      window.location.href = "/auth/iniciar-sesion"
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "")
    const contentType = res.headers.get("content-type")?.toLowerCase() ?? ""
    let message: string
    if (res.status === 400) {
      message = resolveExport400Message(text, contentType, options.messages)
    } else if (res.status === 404 && options.messages.notFound) {
      message = options.messages.notFound
    } else {
      message = options.messages.generic
    }
    const err = new Error(message) as ExportXlsxError
    err.status = res.status
    throw err
  }

  const fileName = parseContentDispositionFileName(
    res.headers.get("content-disposition")
  )
  triggerDownload(await res.blob(), fileName)
  return fileName
}
