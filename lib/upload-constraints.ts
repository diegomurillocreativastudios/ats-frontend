import { getApiErrorMessage } from "@/lib/api-error"
import { pickLocaleCopy } from "@/lib/platform-locale-format"

/** CV / documents / ingest — aligned with BE-SEC-016 (35 MiB per file). */
export const UPLOAD_MAX_BYTES_35_MB = 35 * 1024 * 1024

/** Multipart overhead so a file at the cap still fits the request body. */
export const CV_MULTIPART_SLACK_BYTES = 2 * 1024 * 1024

/** Whole-body ceiling for one CV (file cap plus slack). */
export const UPLOAD_MAX_SINGLE_CV_BODY_BYTES =
  UPLOAD_MAX_BYTES_35_MB + CV_MULTIPART_SLACK_BYTES

/** Whole-body ceiling for ingest (CV plus identity document, plus slack). */
export const UPLOAD_MAX_INGEST_BODY_BYTES =
  UPLOAD_MAX_BYTES_35_MB * 2 + CV_MULTIPART_SLACK_BYTES

/**
 * Megabytes for the CV size sentence: one decimal, trailing .0 omitted.
 * Matches DocumentContentProbe.FormatCvTooLargeMessage.
 */
export function formatCvSizeMegabytes(sizeBytes: number): string {
  const tenths = Math.round((sizeBytes / (1024 * 1024)) * 10)
  const safe = tenths < 0 ? 0 : tenths
  const whole = Math.trunc(safe / 10)
  const fraction = Math.abs(safe % 10)
  return fraction === 0 ? String(whole) : `${whole}.${fraction}`
}

/** CV size rejection, same wording as the API. */
export function formatCvTooLargeMessage(
  sizeBytes: number,
  locale?: string | null
): string {
  const size = formatCvSizeMegabytes(sizeBytes)
  return pickLocaleCopy(locale, {
    es: `Limite para CVs de Candidatos 35 Mb, este archivo tiene ${size} Mb`,
    en: `Limit for candidate CVs 35 Mb, this file is ${size} Mb`,
    de: `Limit für Kandidaten-Lebensläufe 35 MB, diese Datei hat ${size} MB`,
    fr: `Limite pour les CV des candidats 35 Mo, ce fichier fait ${size} Mo`,
    it: `Limite per i CV dei candidati 35 Mb, questo file è di ${size} Mb`,
  })
}

/** Vacancy tailoring multipart file — ~10 MB. */
export const UPLOAD_MAX_BYTES_10_MB = 10 * 1024 * 1024

/** Company logo multipart — 5 MB. */
export const UPLOAD_MAX_BYTES_5_MB = 5 * 1024 * 1024

/** Report PDF history upload — 20 MB. */
export const UPLOAD_MAX_BYTES_20_MB = 20 * 1024 * 1024

export const MIME_PDF = "application/pdf"
export const MIME_DOCX =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
export const MIME_TXT = "text/plain"
export const MIME_MARKDOWN = "text/markdown"
export const MIME_PNG = "image/png"
export const MIME_JPEG = "image/jpeg"
export const MIME_WEBP = "image/webp"
export const MIME_GIF = "image/gif"

export const PDF_DOCX_TYPES = [MIME_PDF, MIME_DOCX] as const
export const PDF_DOCX_EXTENSIONS = [".pdf", ".docx"] as const

export const PDF_DOCX_TXT_TYPES = [MIME_PDF, MIME_DOCX, MIME_TXT] as const
export const PDF_DOCX_TXT_EXTENSIONS = [".pdf", ".docx", ".txt"] as const

export const PDF_ONLY_TYPES = [MIME_PDF] as const
export const PDF_ONLY_EXTENSIONS = [".pdf"] as const

export const VACANCY_FILE_TYPES = [
  MIME_PDF,
  MIME_DOCX,
  MIME_MARKDOWN,
] as const
export const VACANCY_FILE_EXTENSIONS = [".pdf", ".docx", ".md"] as const

export const LOGO_TYPES = [MIME_PNG, MIME_JPEG, MIME_WEBP, MIME_GIF] as const
export const LOGO_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
] as const

export const PDF_DOCX_ACCEPT =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"

export const PDF_DOCX_TXT_ACCEPT =
  ".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"

export const PDF_ONLY_ACCEPT = "application/pdf,.pdf"

export const VACANCY_FILE_ACCEPT =
  ".pdf,.docx,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown"

export const LOGO_ACCEPT =
  "image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"

export interface UploadFileAllowlist {
  types: readonly string[]
  extensions: readonly string[]
  maxBytes: number
}

export interface UploadFileValidationResult {
  valid: boolean
  reason?: "type" | "size" | "empty"
}

/**
 * Client-side size + extension/MIME check (no magic bytes).
 * Extension OR MIME match is enough when either is present.
 */
export function validateUploadFile(
  file: File | Blob & { name?: string; type?: string },
  allowlist: UploadFileAllowlist
): UploadFileValidationResult {
  const size = file.size
  if (!Number.isFinite(size) || size <= 0) {
    return { valid: false, reason: "empty" }
  }
  if (size > allowlist.maxBytes) {
    return { valid: false, reason: "size" }
  }

  const name =
    "name" in file && typeof file.name === "string"
      ? file.name.toLowerCase()
      : ""
  const mime = (file.type ?? "").toLowerCase()
  const extension = name.includes(".")
    ? `.${name.split(".").pop() ?? ""}`
    : ""

  const extensionOk =
    extension !== "" &&
    allowlist.extensions.some((ext) => ext.toLowerCase() === extension)
  const mimeOk =
    mime !== "" &&
    allowlist.types.some((type) => type.toLowerCase() === mime)

  if (!extensionOk && !mimeOk) {
    return { valid: false, reason: "type" }
  }
  return { valid: true }
}

export function getFileExtension(fileName: string): string {
  const lower = (fileName || "").toLowerCase()
  const idx = lower.lastIndexOf(".")
  if (idx < 0) return ""
  return lower.slice(idx)
}

const DEFAULT_UPLOAD_TOO_LARGE =
  "El archivo es demasiado grande. Reduce el tamaño e intenta de nuevo."
const DEFAULT_UPLOAD_TYPE_MISMATCH =
  "El archivo no coincide con el tipo declarado o el contenido no está permitido."
const DEFAULT_UPLOAD_UNSUPPORTED =
  "Formato de archivo no soportado. Revisa el archivo e intenta de nuevo."

function getStatusFromError(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined
  if (!("status" in err)) return undefined
  const status = (err as { status?: unknown }).status
  return typeof status === "number" ? status : undefined
}

/**
 * Maps upload API failures to user-facing copy.
 * Prefers server `message` when present; never exposes stack traces.
 */
export function getUploadApiErrorMessage(
  err: unknown,
  fallbacks?: {
    tooLarge?: string
    typeMismatch?: string
    unsupported?: string
    generic?: string
  }
): string {
  const status = getStatusFromError(err)
  const serverMessage = getApiErrorMessage(err)
  const hasUsefulServerMessage =
    serverMessage !== "" &&
    serverMessage !== "Error desconocido" &&
    !/^Solicitud fallida \(\d+\)$/.test(serverMessage)

  if (status === 413) {
    return hasUsefulServerMessage
      ? serverMessage
      : (fallbacks?.tooLarge ?? DEFAULT_UPLOAD_TOO_LARGE)
  }
  if (status === 415) {
    return hasUsefulServerMessage
      ? serverMessage
      : (fallbacks?.typeMismatch ?? DEFAULT_UPLOAD_TYPE_MISMATCH)
  }
  if (status === 400) {
    return hasUsefulServerMessage
      ? serverMessage
      : (fallbacks?.unsupported ?? DEFAULT_UPLOAD_UNSUPPORTED)
  }
  if (hasUsefulServerMessage) return serverMessage
  return fallbacks?.generic ?? serverMessage
}
