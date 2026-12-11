import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import AdminOpsContent from "@/components/portal-admin/ops/AdminOpsContent"
import esMessages from "@/messages/es.json"

const fetchAdminOpsUsage = vi.fn()
const fetchAdminOpsAlerts = vi.fn()

vi.mock("@/lib/api/admin-ops", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/admin-ops")>(
    "@/lib/api/admin-ops"
  )
  return {
    ...actual,
    fetchAdminOpsUsage: (...a: unknown[]) => fetchAdminOpsUsage(...a),
    fetchAdminOpsAlerts: (...a: unknown[]) => fetchAdminOpsAlerts(...a),
  }
})

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="recharts-container">{children}</div>
  ),
  BarChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="bar-chart">{children}</div>
  ),
  LineChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="line-chart">{children}</div>
  ),
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Legend: () => null,
  Bar: () => null,
  Line: () => null,
}))

function renderScreen() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AdminOpsContent />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  fetchAdminOpsUsage.mockReset()
  fetchAdminOpsAlerts.mockReset()
})

describe("AdminOpsContent", () => {
  it("muestra totales, gráficas y avisos con estado en texto", async () => {
    fetchAdminOpsUsage.mockResolvedValue({
      fromUtc: "2026-11-10T00:00:00Z",
      toUtc: "2026-12-10T00:00:00Z",
      totals: {
        totalCalls: 150,
        failedCalls: 15,
        failureRate: 0.1,
        averageDurationMs: 4200,
        maxDurationMs: 18500,
      },
      series: [
        {
          day: "2026-12-09T00:00:00Z",
          totalCalls: 150,
          failedCalls: 15,
          averageDurationMs: 4200,
        },
      ],
    })
    fetchAdminOpsAlerts.mockResolvedValue([
      {
        code: "ai_failure_rate",
        status: "open",
        message: "raw message",
        observedValue: 0.25,
        threshold: 0.2,
        openedAtUtc: "2026-12-10T18:00:00Z",
        resolvedAtUtc: null,
      },
      {
        code: "ai_latency",
        status: "resolved",
        message: "raw latency",
        observedValue: 35000,
        threshold: 30000,
        openedAtUtc: "2026-12-09T12:00:00Z",
        resolvedAtUtc: "2026-12-09T13:00:00Z",
      },
    ])

    renderScreen()

    await waitFor(() => {
      expect(screen.getByText("150")).toBeInTheDocument()
    })

    expect(screen.getByTestId("bar-chart")).toBeInTheDocument()
    expect(screen.getByTestId("line-chart")).toBeInTheDocument()
    expect(
      screen.getByText("Las llamadas de IA están fallando por encima del umbral.")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Las llamadas de IA están más lentas que el umbral.")
    ).toBeInTheDocument()
    expect(screen.getAllByText("Abierto").length).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText("Resuelto").length).toBeGreaterThanOrEqual(2)
  })

  it("muestra estados vacíos sin montar gráficas cuando hay 0 llamadas y sin avisos", async () => {
    fetchAdminOpsUsage.mockResolvedValue({
      fromUtc: "2026-11-10T00:00:00Z",
      toUtc: "2026-12-10T00:00:00Z",
      totals: {
        totalCalls: 0,
        failedCalls: 0,
        failureRate: 0,
        averageDurationMs: 0,
        maxDurationMs: 0,
      },
      series: [],
    })
    fetchAdminOpsAlerts.mockResolvedValue([])

    renderScreen()

    await waitFor(() => {
      expect(screen.getByText("Sin llamadas en este periodo")).toBeInTheDocument()
    })
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument()
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument()
    expect(screen.getByText("Sin avisos recientes")).toBeInTheDocument()
  })

  it("muestra 403 en la sección que falló sin tumbar la otra", async () => {
    fetchAdminOpsUsage.mockRejectedValue({ status: 403, message: "Forbidden" })
    fetchAdminOpsAlerts.mockResolvedValue([])

    renderScreen()

    await waitFor(() => {
      expect(
        screen.getByText(
          "No tienes permisos de administrador para ver esta sección."
        )
      ).toBeInTheDocument()
    })
    expect(screen.getByText("Sin avisos recientes")).toBeInTheDocument()
  })

  it("bloquea el envío cuando el rango de fechas es inválido", async () => {
    fetchAdminOpsUsage.mockResolvedValue({
      fromUtc: "2026-11-10T00:00:00Z",
      toUtc: "2026-12-10T00:00:00Z",
      totals: {
        totalCalls: 0,
        failedCalls: 0,
        failureRate: 0,
        averageDurationMs: 0,
        maxDurationMs: 0,
      },
      series: [],
    })
    fetchAdminOpsAlerts.mockResolvedValue([])

    renderScreen()

    await waitFor(() => {
      expect(fetchAdminOpsUsage).toHaveBeenCalledTimes(1)
    })

    fireEvent.change(screen.getByLabelText("Desde"), {
      target: { value: "2026-12-15" },
    })
    fireEvent.change(screen.getByLabelText("Hasta"), {
      target: { value: "2026-12-10" },
    })

    expect(screen.getByRole("alert")).toHaveTextContent(
      "La fecha inicial debe ser anterior o igual a la fecha final."
    )
    expect(screen.getByRole("button", { name: "Aplicar" })).toBeDisabled()
    expect(fetchAdminOpsUsage).toHaveBeenCalledTimes(1)
  })
})
