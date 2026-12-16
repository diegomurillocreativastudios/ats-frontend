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
  /**
   * File used for size, header, hash, and upload. May be a PDF extracted from
   * a one-level multipart envelope; otherwise the original input.
   */
  file: File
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
const PDF_EOF_MARKER = new TextEncoder().encode("%%EOF")
const MAX_PDF_HEADER_OFFSET = 1024
const PLAIN_TEXT_PROBE_BYTES = 4096
const MULTIPART_MAX_PARTS = 32
const MULTIPART_MAX_HEADERS_BYTES = 8 * 1024
const MIME_PDF = "application/pdf"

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

function indexOfBytes(
  haystack: Uint8Array,
  needle: Uint8Array,
  fromIndex = 0
): number {
  if (needle.length === 0) return fromIndex
  if (fromIndex < 0) fromIndex = 0
  const lastStart = haystack.length - needle.length
  for (let i = fromIndex; i <= lastStart; i++) {
    let matched = true
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        matched = false
        break
      }
    }
    if (matched) return i
  }
  return -1
}

function lastIndexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  if (needle.length === 0) return haystack.length
  const lastStart = haystack.length - needle.length
  for (let i = lastStart; i >= 0; i--) {
    let matched = true
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) {
        matched = false
        break
      }
    }
    if (matched) return i
  }
  return -1
}

function decodeAsciiLine(bytes: Uint8Array, start: number, end: number): string {
  let out = ""
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!)
  }
  return out
}

function findLineEnd(bytes: Uint8Array, fromIndex: number): {
  end: number
  next: number
} | null {
  for (let i = fromIndex; i < bytes.length; i++) {
    if (bytes[i] === 0x0a) {
      return { end: i, next: i + 1 }
    }
    if (bytes[i] === 0x0d) {
      if (i + 1 < bytes.length && bytes[i + 1] === 0x0a) {
        return { end: i, next: i + 2 }
      }
      return { end: i, next: i + 1 }
    }
  }
  return null
}

function trimTrailingCrLf(body: Uint8Array): Uint8Array {
  let end = body.length
  if (end >= 2 && body[end - 2] === 0x0d && body[end - 1] === 0x0a) {
    end -= 2
  } else if (end >= 1 && (body[end - 1] === 0x0a || body[end - 1] === 0x0d)) {
    end -= 1
  }
  return end === body.length ? body : body.subarray(0, end)
}

function truncateAtLastPdfEof(body: Uint8Array): Uint8Array {
  const eofAt = lastIndexOfBytes(body, PDF_EOF_MARKER)
  if (eofAt < 0) return body
  return body.subarray(0, eofAt + PDF_EOF_MARKER.length)
}

function extractPdfFromMultipartBytes(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || bytes[0] !== 0x2d || bytes[1] !== 0x2d) {
    return null
  }

  const firstLine = findLineEnd(bytes, 0)
  if (!firstLine || firstLine.end < 2) return null

  const boundaryToken = decodeAsciiLine(bytes, 0, firstLine.end).trimEnd()
  if (!boundaryToken.startsWith("--") || boundaryToken.length < 3) return null

  const boundaryBytes = new TextEncoder().encode(`\n${boundaryToken}`)
  const boundaryBytesCrLf = new TextEncoder().encode(`\r\n${boundaryToken}`)

  let cursor = firstLine.next
  let partCount = 0

  while (cursor < bytes.length && partCount < MULTIPART_MAX_PARTS) {
    partCount++

    let headerEnd = -1
    let bodyStart = -1
    const headerBudgetEnd = Math.min(
      bytes.length,
      cursor + MULTIPART_MAX_HEADERS_BYTES
    )

    for (let i = cursor; i + 1 < headerBudgetEnd; i++) {
      if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) {
        if (
          i + 3 < bytes.length &&
          bytes[i + 2] === 0x0d &&
          bytes[i + 3] === 0x0a
        ) {
          headerEnd = i
          bodyStart = i + 4
          break
        }
      } else if (bytes[i] === 0x0a && bytes[i + 1] === 0x0a) {
        headerEnd = i
        bodyStart = i + 2
        break
      }
    }

    if (headerEnd < 0 || bodyStart < 0) return null

    let nextBoundary = indexOfBytes(bytes, boundaryBytesCrLf, bodyStart)
    let boundaryLen = boundaryBytesCrLf.length
    if (nextBoundary < 0) {
      nextBoundary = indexOfBytes(bytes, boundaryBytes, bodyStart)
      boundaryLen = boundaryBytes.length
    }

    // Closing boundary may appear as --token-- without a leading match from body.
    // Also accept end-of-file when this is the last part.
    let bodyEnd = nextBoundary
    if (bodyEnd < 0) {
      const closeToken = new TextEncoder().encode(`\r\n${boundaryToken}--`)
      const closeAt = indexOfBytes(bytes, closeToken, bodyStart)
      if (closeAt >= 0) {
        bodyEnd = closeAt
      } else {
        const closeLf = new TextEncoder().encode(`\n${boundaryToken}--`)
        const closeLfAt = indexOfBytes(bytes, closeLf, bodyStart)
        bodyEnd = closeLfAt >= 0 ? closeLfAt : bytes.length
      }
    }

    const rawBody = trimTrailingCrLf(bytes.subarray(bodyStart, bodyEnd))
    if (looksLikePdfHeader(rawBody)) {
      return truncateAtLastPdfEof(rawBody)
    }

    if (nextBoundary < 0) break
    cursor = nextBoundary + boundaryLen
    // Skip optional trailing "--" after a non-closing middle boundary match.
    if (cursor + 1 < bytes.length && bytes[cursor] === 0x2d && bytes[cursor + 1] === 0x2d) {
      break
    }
    const afterBoundary = findLineEnd(bytes, cursor)
    if (!afterBoundary) break
    cursor = afterBoundary.next
  }

  if (partCount >= MULTIPART_MAX_PARTS) return null
  return null
}

/**
 * If the file is a one-level multipart envelope containing a PDF part, return
 * that PDF as a new File (same name/lastModified). Otherwise return the input.
 */
export async function prepareMultipartPdfFile(file: File): Promise<File> {
  const probe = await readFileHeader(file, 2)
  if (probe.length < 2 || probe[0] !== 0x2d || probe[1] !== 0x2d) {
    return file
  }

  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const pdfBytes = extractPdfFromMultipartBytes(bytes)
  if (!pdfBytes || pdfBytes.length === 0) {
    return file
  }

  const copy = new Uint8Array(pdfBytes.byteLength)
  copy.set(pdfBytes)
  return new File([copy], file.name, {
    type: MIME_PDF,
    lastModified: file.lastModified,
  })
}

/**
 * Client prevalidation: allowlist size/type, required extension, and magic-byte
 * header. Multipart envelopes are reduced to the first PDF part when present.
 */
export async function prevalidateDocumentFile(
  file: File,
  allowlist: UploadFileAllowlist,
  options?: { computeHash?: boolean }
): Promise<DocumentPrevalidationResult> {
  const prepared = await prepareMultipartPdfFile(file)
  const extension = getFileExtension(prepared.name)
  const basic = validateUploadFile(prepared, allowlist)

  if (!basic.valid) {
    return {
      valid: false,
      reason: basic.reason ?? "type",
      extension,
      file: prepared,
    }
  }

  const extensionAllowed =
    extension !== "" &&
    allowlist.extensions.some((ext) => ext.toLowerCase() === extension)

  if (!extensionAllowed) {
    return { valid: false, reason: "extension", extension, file: prepared }
  }

  const headerBytes =
    extension === ".txt" ? PLAIN_TEXT_PROBE_BYTES : MAX_PDF_HEADER_OFFSET + 16
  const header = await readFileHeader(prepared, headerBytes)

  if (!headerMatchesExtension(extension, header)) {
    return { valid: false, reason: "content", extension, file: prepared }
  }

  let contentSha256: string | undefined
  if (options?.computeHash) {
    contentSha256 = await computeFileSha256Hex(prepared)
  }

  return { valid: true, extension, file: prepared, contentSha256 }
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
    const resolvedFile = result.file

    if (
      result.valid &&
      options.detectDuplicates &&
      result.contentSha256
    ) {
      const firstId = seenHashes.get(result.contentSha256)
      if (firstId) {
        items.push({
          id,
          file: resolvedFile,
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
      file: resolvedFile,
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
