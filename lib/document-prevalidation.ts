import {
  getFileExtension,
  validateUploadFile,
  type UploadFileAllowlist,
} from "@/lib/upload-constraints"

/** Review-phase statuses before a definitive upload. */
export type DocumentReviewStatus =
  | "pending"
  | "validating"
  | "valid"
  | "invalid"

/** Post-confirm upload outcome for a single file in a batch. */
export type DocumentProcessStatus = "processing" | "processed" | "error"

export type DocumentPrevalidationReason =
  | "empty"
  | "size"
  | "type"
  | "extension"
  | "content"
  | "duplicate"

export interface DocumentPrevalidationResult {
  valid: boolean
  reason?: DocumentPrevalidationReason
  /** Lowercase extension including the leading dot, when present. */
  extension: string
  /** Hex SHA-256 of the full file when hashing was requested and succeeded. */
  contentSha256?: string
}

export interface DocumentBatchItem {
  id: string
  file: File
  role: "cv" | "identity"
  reviewStatus: DocumentReviewStatus
  processStatus?: DocumentProcessStatus
  reason?: DocumentPrevalidationReason
  message?: string
  contentSha256?: string
}

const PDF_HEADER = new Uint8Array([0x25, 0x50, 0x44, 0x46]) // %PDF
const DOCX_HEADER = new Uint8Array([0x50, 0x4b, 0x03, 0x04]) // PK\x03\x04
const MZ_HEADER = new Uint8Array([0x4d, 0x5a]) // MZ
const UTF8_BOM = new Uint8Array([0xef, 0xbb, 0xbf])
const MAX_PDF_HEADER_OFFSET = 1024
const PLAIN_TEXT_PROBE_BYTES = 4096

function isAsciiWhitespace(byte: number): boolean {
  return byte === 0x20 || byte === 0x09 || byte === 0x0d || byte === 0x0a
}

function startsWithBytes(
  content: Uint8Array,
  offset: number,
  signature: Uint8Array
): boolean {
  if (offset + signature.length > content.length) return false
  for (let i = 0; i < signature.length; i++) {
    if (content[offset + i] !== signature[i]) return false
  }
  return true
}

/** Direct PDF payload: optional UTF-8 BOM, ASCII whitespace, then %PDF within 1024 bytes. */
export function looksLikePdfHeader(content: Uint8Array): boolean {
  if (content.length < 4) return false

  let offset = 0
  if (startsWithBytes(content, 0, UTF8_BOM)) {
    offset = 3
  }

  while (offset < content.length && isAsciiWhitespace(content[offset]!)) {
    offset++
  }

  if (offset > MAX_PDF_HEADER_OFFSET) return false
  return startsWithBytes(content, offset, PDF_HEADER)
}

/** DOCX ZIP local file header at the start of the file. */
export function looksLikeDocxZipHeader(content: Uint8Array): boolean {
  return startsWithBytes(content, 0, DOCX_HEADER)
}

export function looksLikeMzExecutable(content: Uint8Array): boolean {
  return startsWithBytes(content, 0, MZ_HEADER)
}

/**
 * Plain text for ingest TXT: not PDF/ZIP/MZ, no NUL bytes in the probed header.
 */
export function looksLikePlainTextHeader(content: Uint8Array): boolean {
  if (content.length === 0) return false
  if (
    looksLikePdfHeader(content) ||
    looksLikeDocxZipHeader(content) ||
    looksLikeMzExecutable(content)
  ) {
    return false
  }

  const probeLength = Math.min(content.length, PLAIN_TEXT_PROBE_BYTES)
  for (let i = 0; i < probeLength; i++) {
    if (content[i] === 0) return false
  }
  return true
}

async function readFileHeader(
  file: Blob,
  maxBytes: number
): Promise<Uint8Array> {
  const slice = file.slice(0, maxBytes)
  const buffer = await slice.arrayBuffer()
  return new Uint8Array(buffer)
}

function bytesToHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes)
  let hex = ""
  for (let i = 0; i < view.length; i++) {
    hex += view[i]!.toString(16).padStart(2, "0")
  }
  return hex
}

/** Full-file SHA-256 as lowercase hex. */
export async function computeFileSha256Hex(file: Blob): Promise<string> {
  const buffer = await file.arrayBuffer()
  const digest = await crypto.subtle.digest("SHA-256", buffer)
  return bytesToHex(digest)
}

function headerMatchesExtension(
  extension: string,
  header: Uint8Array
): boolean {
  if (extension === ".pdf") return looksLikePdfHeader(header)
  if (extension === ".docx") return looksLikeDocxZipHeader(header)
  if (extension === ".txt") return looksLikePlainTextHeader(header)
  return false
}

/**
 * Client prevalidation: allowlist size/type, required extension, and magic-byte
 * header aligned with DocumentContentProbe (direct file only).
 */
export async function prevalidateDocumentFile(
  file: File,
  allowlist: UploadFileAllowlist,
  options?: { computeHash?: boolean }
): Promise<DocumentPrevalidationResult> {
  const extension = getFileExtension(file.name)
  const basic = validateUploadFile(file, allowlist)

  if (!basic.valid) {
    return {
      valid: false,
      reason: basic.reason ?? "type",
      extension,
    }
  }

  const extensionAllowed =
    extension !== "" &&
    allowlist.extensions.some((ext) => ext.toLowerCase() === extension)

  if (!extensionAllowed) {
    return { valid: false, reason: "extension", extension }
  }

  const headerBytes =
    extension === ".txt" ? PLAIN_TEXT_PROBE_BYTES : MAX_PDF_HEADER_OFFSET + 16
  const header = await readFileHeader(file, headerBytes)

  if (!headerMatchesExtension(extension, header)) {
    return { valid: false, reason: "content", extension }
  }

  let contentSha256: string | undefined
  if (options?.computeHash) {
    contentSha256 = await computeFileSha256Hex(file)
  }

  return { valid: true, extension, contentSha256 }
}

export interface DocumentBatchPrevalidationOptions {
  allowlist: UploadFileAllowlist
  /** When true, mark later files with the same SHA-256 as invalid duplicates. */
  detectDuplicates?: boolean
  createId?: () => string
  role?: "cv" | "identity"
}

function defaultItemId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `doc-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

/**
 * Prevalidate a list of files. With detectDuplicates, only the first of each
 * SHA-256 stays valid; later copies are marked invalid with reason "duplicate".
 */
export async function prevalidateDocumentBatch(
  files: File[],
  options: DocumentBatchPrevalidationOptions
): Promise<DocumentBatchItem[]> {
  const seenHashes = new Map<string, string>()
  const role = options.role ?? "cv"
  const createId = options.createId ?? defaultItemId
  const items: DocumentBatchItem[] = []

  for (const file of files) {
    const id = createId()
    const result = await prevalidateDocumentFile(file, options.allowlist, {
      computeHash: options.detectDuplicates === true,
    })

    if (
      result.valid &&
      options.detectDuplicates &&
      result.contentSha256
    ) {
      const firstId = seenHashes.get(result.contentSha256)
      if (firstId) {
        items.push({
          id,
          file,
          role,
          reviewStatus: "invalid",
          reason: "duplicate",
          contentSha256: result.contentSha256,
        })
        continue
      }
      seenHashes.set(result.contentSha256, id)
    }

    items.push({
      id,
      file,
      role,
      reviewStatus: result.valid ? "valid" : "invalid",
      reason: result.reason,
      contentSha256: result.contentSha256,
    })
  }

  return items
}

/** Stable key so a replaced file must be re-validated. */
export function getDocumentFileIdentityKey(file: File): string {
  return `${file.name}\0${file.size}\0${file.lastModified}`
}

export function countValidReviewItems(items: DocumentBatchItem[]): number {
  return items.filter((item) => item.reviewStatus === "valid").length
}

export function hasBlockingReviewState(items: DocumentBatchItem[]): boolean {
  return items.some(
    (item) =>
      item.reviewStatus === "pending" || item.reviewStatus === "validating"
  )
}

export function formatDocumentFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function documentFormatLabel(extension: string): string {
  const ext = extension.startsWith(".") ? extension.slice(1) : extension
  return ext.toUpperCase() || "—"
}
