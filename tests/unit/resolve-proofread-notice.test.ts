import { describe, expect, it } from "vitest"
import {
  isAbortError,
  resolveProofreadNotice,
} from "@/lib/technical-sheet/resolve-proofread-notice"

describe("resolveProofreadNotice", () => {
  it("returns the translated string when t succeeds", () => {
    const t = (key: string) =>
      key === "proofread.quota" ? "Cupo agotado (traducido)" : key
    expect(resolveProofreadNotice(t, "quota")).toBe("Cupo agotado (traducido)")
  })

  it("falls back when t throws MISSING_MESSAGE", () => {
    const t = () => {
      throw new Error("MISSING_MESSAGE")
    }
    expect(resolveProofreadNotice(t, "quota")).toMatch(/cupo diario/i)
    expect(resolveProofreadNotice(t, "unavailable")).toMatch(/corrección automática/i)
    expect(resolveProofreadNotice(t, "partial")).toMatch(/no se pudieron corregir/i)
  })

  it("falls back when t returns a raw message path", () => {
    const t = () => "RecruiterPortal.technicalSheet.proofread.quota"
    expect(resolveProofreadNotice(t, "quota")).toMatch(/cupo diario/i)
  })
})

describe("isAbortError", () => {
  it("detects AbortError by name", () => {
    expect(isAbortError(Object.assign(new Error("aborted"), { name: "AbortError" }))).toBe(
      true
    )
    expect(isAbortError(new Error("other"))).toBe(false)
  })
})
