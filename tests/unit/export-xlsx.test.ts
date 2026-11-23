import { describe, expect, it } from "vitest"
import {
  buildExportQuery,
  parseContentDispositionFileName,
  resolveExport400Message,
} from "@/lib/export/export-xlsx"
import { buildReportExportParams } from "@/lib/export/report-export-config"

const fallbacks = { invalidFilters: "Revisa los filtros" }

describe("parseContentDispositionFileName", () => {
  it("lee filename simple y filename*", () => {
    expect(
      parseContentDispositionFileName('attachment; filename="estatus-20261123-1530.xlsx"')
    ).toBe("estatus-20261123-1530.xlsx")
    expect(
      parseContentDispositionFileName("attachment; filename*=UTF-8''a%20b.xlsx")
    ).toBe("a b.xlsx")
  })
  it("usa nombre por defecto sin header", () => {
    expect(parseContentDispositionFileName(null)).toBe("export.xlsx")
  })
})

describe("resolveExport400Message", () => {
  it("muestra el mensaje del límite de filas", () => {
    const msg =
      "El resultado tiene 60,123 filas y el máximo para exportar es 50,000. Acota los filtros para exportar."
    expect(resolveExport400Message(msg, "text/plain", fallbacks)).toBe(msg)
  })
  it("usa mensaje genérico para otras validaciones y problem+json", () => {
    expect(resolveExport400Message("Invalid dateFrom", "text/plain", fallbacks)).toBe(
      fallbacks.invalidFilters
    )
    expect(
      resolveExport400Message('{"title":"One or more validation errors occurred."}', "application/problem+json", fallbacks)
    ).toBe(fallbacks.invalidFilters)
  })
})

describe("query y filtros", () => {
  it("omite vacíos", () => {
    expect(buildExportQuery({ a: "x", b: "", c: undefined, d: false })).toBe("?a=x&d=false")
  })
  it("solo envía filtros permitidos y mapea companyId", () => {
    expect(
      buildReportExportParams("time-to-hire-kpi", {
        companyId: "9",
        dateFrom: "2026-01-01",
        page: 2,
        includeOpenVacancies: "true",
      })
    ).toEqual({ clientId: "9", dateFrom: "2026-01-01", includeOpenVacancies: "true" })
  })
})
