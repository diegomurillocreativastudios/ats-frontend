import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  buildAiCostQuery,
  fetchAiCostModuleDetail,
  fetchAiCostOverview,
  mapAiCostModuleItem,
  mapAiCostOverview,
} from "@/lib/api/admin-ai-cost"
import {
  buildAiCostApiFilters,
  buildAiCostReportFilters,
  formatAiCost,
  isAiCostRangeInvalid,
} from "@/lib/ai-cost/ai-cost-format"
import { buildAiCostAuditTemplateContext } from "@/lib/reportes/ai-cost-audit-template-context"
import { renderReportSchemaToHtml } from "@/lib/reportes/schema/render-report-schema-to-html"
import { safeParseReportSchema } from "@/lib/reportes/schema/report-schema"

const apiGet = vi.fn()

vi.mock("@/lib/api", () => ({
  apiClient: { get: (...args: unknown[]) => apiGet(...args) },
}))

beforeEach(() => {
  apiGet.mockReset()
})

describe("admin-ai-cost api", () => {
  it("omite parámetros vacíos en la query", () => {
    expect(buildAiCostQuery({ from: "", to: undefined, page: 1 })).toBe("?page=1")
  })

  it("pide el overview con filtros", async () => {
    apiGet.mockResolvedValue({ modules: [], currency: "USD" })
    await fetchAiCostOverview({ from: "2026-10-01T00:00:00.000Z", companyId: "c-1" })
    expect(apiGet).toHaveBeenCalledWith(
      "/api/admin/ai-cost/overview?from=2026-10-01T00%3A00%3A00.000Z&companyId=c-1"
    )
  })

  it("limita pageSize a 100 y codifica el módulo", async () => {
    apiGet.mockResolvedValue({ items: [] })
    await fetchAiCostModuleDetail("assessment_generation", {}, { page: 2, pageSize: 500 })
    expect(apiGet).toHaveBeenCalledWith(
      "/api/admin/ai-cost/modules/assessment_generation?page=2&pageSize=100"
    )
  })

  it("mapea overview y nulos de actor/empresa", () => {
    const overview = mapAiCostOverview({
      currency: "USD",
      totalEstimatedCost: 9.5,
      modules: [{ module: "unclassified", label: "Sin clasificar", estimatedCost: 1.25 }],
    })
    expect(overview.modules[0].module).toBe("unclassified")
    expect(overview.totalEstimatedCost).toBe(9.5)

    const item = mapAiCostModuleItem({ title: "Sin referencia", actorName: null, companyName: null })
    expect(item.actorName).toBeNull()
    expect(item.companyName).toBeNull()
  })
})

describe("ai-cost-format", () => {
  it("formatea con la moneda y 2 a 4 decimales", () => {
    expect(formatAiCost(4, "USD", "en-US")).toContain("4.00")
    expect(formatAiCost(0.0123, "USD", "en-US")).toContain("0.0123")
  })

  it("convierte 'hasta' inclusivo a 'to' exclusivo en UTC", () => {
    const filters = buildAiCostApiFilters({ dateFrom: "2026-10-01", dateTo: "2026-10-31" })
    expect(filters.from).toBe("2026-10-01T00:00:00.000Z")
    expect(filters.to).toBe("2026-11-01T00:00:00.000Z")
  })

  it("arma filtros del reporte y detecta rango inválido", () => {
    expect(
      buildAiCostReportFilters({ dateFrom: "2026-10-01", dateTo: "2026-10-31", companyId: "c-1" })
    ).toEqual({ clientId: "c-1", dateFrom: "2026-10-01", dateTo: "2026-10-31" })
    expect(buildAiCostReportFilters({})).toEqual({})
    expect(isAiCostRangeInvalid({ dateFrom: "2026-11-02", dateTo: "2026-11-01" })).toBe(true)
  })
})

describe("ai-cost-audit report", () => {
  const preview = {
    summary: {
      currency: "USD",
      periodFromUtc: "2026-10-28T00:00:00Z",
      periodToUtc: "2026-11-27T00:00:00Z",
      totalEstimatedCost: 9.5,
      totalCalls: 120,
      totalTokens: 480000,
      totalRows: 1,
    },
    rows: [
      {
        module: "assessment_generation",
        label: "Generación de pruebas técnicas IA",
        totalCalls: 12,
        totalTokens: 120000,
        estimatedCost: 4,
        itemsTotal: 103,
        itemsShown: 100,
        itemsTruncated: true,
        items: [
          {
            title: "Prueba para QA",
            companyName: null,
            actorName: null,
            firstUsedAtUtc: "2026-11-01T10:00:00Z",
            totalCalls: 2,
            totalTokens: 4300,
            estimatedCost: 1,
          },
        ],
      },
    ],
  }

  it("construye contexto con 'y N más', Sistema y fallback de empresa", () => {
    const ctx = buildAiCostAuditTemplateContext(preview, {
      generatedAt: "hoy",
      locale: "es",
    }) as { moduleGroups: Array<Record<string, unknown>> }
    const group = ctx.moduleGroups[0] as {
      truncatedNote: string
      items: Array<{ actorName: string; companyName: string }>
    }
    expect(group.truncatedNote).toContain("3")
    expect(group.items[0].actorName).toBe("Sistema")
    expect(group.items[0].companyName).toBe("—")
  })

  it("renderiza la sección groupedTable: módulo con total y su detalle", () => {
    const parsed = safeParseReportSchema({
      version: 1,
      reportKey: "ai-cost-audit",
      sections: [
        {
          type: "groupedTable",
          title: "Detalle",
          groupsBinding: "moduleGroups",
          groupTitle: "{{label}}",
          groupTotal: "{{estimatedCost}}",
          groupFooter: "{{truncatedNote}}",
          rowsBinding: "items",
          columns: [{ header: "Título", binding: "title" }],
        },
      ],
    })
    expect(parsed.success).toBe(true)
    if (!parsed.success) return
    const ctx = buildAiCostAuditTemplateContext(preview, { generatedAt: "hoy", locale: "es" })
    const html = renderReportSchemaToHtml(parsed.data, ctx)
    expect(html).toContain("Generación de pruebas técnicas IA")
    expect(html).toContain("Prueba para QA")
    expect(html).toContain("más")
  })
})
