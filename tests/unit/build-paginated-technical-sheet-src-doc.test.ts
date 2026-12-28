import { describe, expect, it } from "vitest"
import { buildPaginatedTechnicalSheetSrcDoc } from "@/lib/technical-sheet/build-paginated-technical-sheet-src-doc"

describe("buildPaginatedTechnicalSheetSrcDoc", () => {
  it("uses the environment locale on the html lang attribute", () => {
    const out = buildPaginatedTechnicalSheetSrcDoc(["<p>page</p>"], "en")
    expect(out).toContain('<html lang="en">')
    expect(out).not.toContain('<html lang="es">')
    expect(out).toContain("<p>page</p>")
  })
})
