import { describe, expect, it } from "vitest"
import {
  countValidReviewItems,
  getDocumentFileIdentityKey,
  hasBlockingReviewState,
  looksLikeDocxZipHeader,
  looksLikeMzExecutable,
  looksLikePdfHeader,
  looksLikePlainTextHeader,
  prevalidateDocumentBatch,
  prevalidateDocumentFile,
} from "@/lib/document-prevalidation"
import {
  PDF_DOCX_TXT_EXTENSIONS,
  PDF_DOCX_TXT_TYPES,
  PDF_ONLY_EXTENSIONS,
  PDF_ONLY_TYPES,
  UPLOAD_MAX_BYTES_35_MB,
} from "@/lib/upload-constraints"

const pdfAllowlist = {
  types: PDF_ONLY_TYPES,
  extensions: PDF_ONLY_EXTENSIONS,
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
}

const cvAllowlist = {
  types: PDF_DOCX_TXT_TYPES,
  extensions: PDF_DOCX_TXT_EXTENSIONS,
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
}

function pdfFile(name: string, body = "%PDF-1.7\nhello"): File {
  return new File([body], name, { type: "application/pdf" })
}

describe("document header probes", () => {
  it("accepts PDF with BOM and whitespace before %PDF", () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x20, 0x0a, 0x25, 0x50, 0x44, 0x46])
    expect(looksLikePdfHeader(bom)).toBe(true)
  })

  it("rejects non-PDF bytes as PDF", () => {
    expect(looksLikePdfHeader(new TextEncoder().encode("not a pdf"))).toBe(
      false
    )
  })

  it("accepts DOCX ZIP local header", () => {
    expect(looksLikeDocxZipHeader(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(
      true
    )
  })

  it("rejects MZ as plain text", () => {
    const mz = new Uint8Array([0x4d, 0x5a, 0x90, 0x00])
    expect(looksLikeMzExecutable(mz)).toBe(true)
    expect(looksLikePlainTextHeader(mz)).toBe(false)
  })

  it("rejects NUL bytes in TXT probe", () => {
    const withNul = new Uint8Array([0x61, 0x00, 0x62])
    expect(looksLikePlainTextHeader(withNul)).toBe(false)
  })
})

describe("prevalidateDocumentFile", () => {
  it("requires a matching extension even when MIME is allowed", async () => {
    const file = new File(["%PDF-1.7"], "cv.bin", { type: "application/pdf" })
    const result = await prevalidateDocumentFile(file, pdfAllowlist)
    expect(result).toMatchObject({ valid: false, reason: "extension" })
  })

  it("rejects PDF extension with non-PDF content", async () => {
    const file = new File(["hello"], "cv.pdf", { type: "application/pdf" })
    const result = await prevalidateDocumentFile(file, pdfAllowlist)
    expect(result).toMatchObject({ valid: false, reason: "content" })
  })

  it("accepts a valid PDF", async () => {
    const result = await prevalidateDocumentFile(pdfFile("cv.pdf"), pdfAllowlist)
    expect(result.valid).toBe(true)
    expect(result.extension).toBe(".pdf")
  })

  it("accepts DOCX and TXT with matching headers", async () => {
    const docx = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2])], "cv.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })
    const txt = new File(["Experiencia profesional"], "cv.txt", {
      type: "text/plain",
    })
    expect((await prevalidateDocumentFile(docx, cvAllowlist)).valid).toBe(true)
    expect((await prevalidateDocumentFile(txt, cvAllowlist)).valid).toBe(true)
  })
})

describe("prevalidateDocumentBatch duplicates", () => {
  it("marks later identical SHA-256 copies as duplicate", async () => {
    const a = pdfFile("a.pdf", "%PDF-1.7\nsame")
    const b = pdfFile("b.pdf", "%PDF-1.7\nsame")
    const c = pdfFile("c.pdf", "%PDF-1.7\nother")
    const items = await prevalidateDocumentBatch([a, b, c], {
      allowlist: pdfAllowlist,
      detectDuplicates: true,
    })
    expect(items).toHaveLength(3)
    expect(items[0]?.reviewStatus).toBe("valid")
    expect(items[1]).toMatchObject({
      reviewStatus: "invalid",
      reason: "duplicate",
    })
    expect(items[2]?.reviewStatus).toBe("valid")
    expect(countValidReviewItems(items)).toBe(2)
    expect(hasBlockingReviewState(items)).toBe(false)
  })
})

describe("getDocumentFileIdentityKey", () => {
  it("changes when lastModified changes", () => {
    const first = new File(["%PDF"], "cv.pdf", {
      type: "application/pdf",
      lastModified: 1,
    })
    const second = new File(["%PDF"], "cv.pdf", {
      type: "application/pdf",
      lastModified: 2,
    })
    expect(getDocumentFileIdentityKey(first)).not.toBe(
      getDocumentFileIdentityKey(second)
    )
  })
})
