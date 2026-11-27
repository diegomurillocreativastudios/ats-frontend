import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import AdminAiCostContent from "@/components/portal-admin/ai-cost/AdminAiCostContent"
import esMessages from "@/messages/es.json"

const fetchAiCostOverview = vi.fn()
const fetchAiCostModuleDetail = vi.fn()
const fetchAiCostMonthly = vi.fn()
const resolveAiCostTemplateId = vi.fn()

vi.mock("@/lib/api/admin-ai-cost", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/admin-ai-cost")>(
    "@/lib/api/admin-ai-cost"
  )
  return {
    ...actual,
    fetchAiCostOverview: (...a: unknown[]) => fetchAiCostOverview(...a),
    fetchAiCostModuleDetail: (...a: unknown[]) => fetchAiCostModuleDetail(...a),
    fetchAiCostMonthly: (...a: unknown[]) => fetchAiCostMonthly(...a),
  }
})

vi.mock("@/lib/api/admin-companies", () => ({
  fetchAdminCompaniesList: vi.fn().mockResolvedValue({ items: [] }),
}))

vi.mock("@/lib/ai-cost/generate-ai-cost-report", () => ({
  AiCostReportError: class extends Error {},
  generateAiCostReport: vi.fn(),
  resolveAiCostTemplateId: (...a: unknown[]) => resolveAiCostTemplateId(...a),
}))

function renderScreen() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AdminAiCostContent />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  fetchAiCostOverview.mockResolvedValue({
    fromUtc: "2026-10-28T00:00:00Z",
    toUtc: "2026-11-27T00:00:00Z",
    companyId: null,
    currency: "USD",
    totalCalls: 12,
    totalTokens: 120000,
    totalEstimatedCost: 4,
    modules: [
      {
        module: "assessment_generation",
        label: "Generación de pruebas técnicas IA",
        totalCalls: 12,
        failedCalls: 0,
        inputTokens: 90000,
        outputTokens: 30000,
        totalTokens: 120000,
        estimatedCost: 4,
      },
    ],
  })
  fetchAiCostMonthly.mockResolvedValue({ currency: "USD", items: [] })
  fetchAiCostModuleDetail.mockResolvedValue({
    module: "assessment_generation",
    label: "Generación de pruebas técnicas IA",
    currency: "USD",
    page: 1,
    pageSize: 25,
    totalItems: 1,
    totalEstimatedCost: 4,
    items: [
      {
        referenceType: "assessment_generation_run",
        referenceId: "r1",
        title: "Prueba para QA",
        companyId: null,
        companyName: null,
        actorUserId: null,
        actorName: null,
        firstUsedAtUtc: "2026-11-01T10:00:00Z",
        lastUsedAtUtc: "2026-11-02T10:00:00Z",
        totalCalls: 2,
        failedCalls: 0,
        inputTokens: 3000,
        outputTokens: 1300,
        totalTokens: 4300,
        estimatedCost: 1,
      },
    ],
  })
})

describe("AdminAiCostContent", () => {
  it("muestra total estimado y módulos sin pedir el detalle al cargar", async () => {
    resolveAiCostTemplateId.mockResolvedValue("12")
    renderScreen()

    expect(
      await screen.findByText("Generación de pruebas técnicas IA")
    ).toBeInTheDocument()
    expect(screen.getByText(/no es la factura real/i)).toBeInTheDocument()
    expect(fetchAiCostModuleDetail).not.toHaveBeenCalled()
  })

  it("pide el detalle solo al abrir el módulo y muestra Sistema/Plataforma", async () => {
    resolveAiCostTemplateId.mockResolvedValue("12")
    renderScreen()

    fireEvent.click(await screen.findByRole("button", { name: /Detalles/ }))

    expect(await screen.findByText("Prueba para QA")).toBeInTheDocument()
    expect(screen.getByText("Sistema")).toBeInTheDocument()
    expect(screen.getByText("Plataforma")).toBeInTheDocument()
    expect(fetchAiCostModuleDetail).toHaveBeenCalledTimes(1)
    expect(fetchAiCostModuleDetail.mock.calls[0][0]).toBe("assessment_generation")
  })

  it("deshabilita Generar reporte y avisa si falta la plantilla", async () => {
    resolveAiCostTemplateId.mockResolvedValue(null)
    renderScreen()

    await screen.findByText("Generación de pruebas técnicas IA")
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Generar reporte" })).toBeDisabled()
    )
    expect(screen.getByText(/Falta configurar la plantilla/)).toBeInTheDocument()
  })
})
