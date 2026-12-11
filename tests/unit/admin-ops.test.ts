import { beforeEach, describe, expect, it, vi } from "vitest"
import { apiClient } from "@/lib/api"
import {
  buildAdminOpsQuery,
  fetchAdminOpsAlerts,
  fetchAdminOpsUsage,
  mapAdminOpsAlerts,
  mapAdminOpsUsage,
} from "@/lib/api/admin-ops"
import {
  buildOpsApiFilters,
  formatOpsDurationSeconds,
  formatOpsFailureRate,
  formatOpsUtcDay,
  isOpsRangeInvalid,
} from "@/lib/ops/ops-format"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
  },
}))

const getMock = vi.mocked(apiClient.get)

beforeEach(() => {
  getMock.mockReset()
})

describe("admin-ops API client", () => {
  it("arma el query solo con parámetros presentes", () => {
    expect(buildAdminOpsQuery()).toBe("")
    expect(buildAdminOpsQuery({ from: "  ", to: "" })).toBe("")
    expect(
      buildAdminOpsQuery({
        from: "2026-11-01T00:00:00.000Z",
        to: "2026-12-01T00:00:00.000Z",
      })
    ).toBe(
      "?from=2026-11-01T00%3A00%3A00.000Z&to=2026-12-01T00%3A00%3A00.000Z"
    )
  })

  it("normaliza respuestas de usage en camelCase y PascalCase", () => {
    const parsed = mapAdminOpsUsage({
      FromUtc: "2026-11-10T00:00:00Z",
      ToUtc: "2026-12-10T00:00:00Z",
      Totals: {
        TotalCalls: 120,
        FailedCalls: 6,
        FailureRate: 0.05,
        AverageDurationMs: 2450,
        MaxDurationMs: 12000,
      },
      Series: [
        {
          Day: "2026-12-09T00:00:00Z",
          TotalCalls: 40,
          FailedCalls: 2,
          AverageDurationMs: 2100,
        },
      ],
    })

    expect(parsed).toEqual({
      fromUtc: "2026-11-10T00:00:00Z",
      toUtc: "2026-12-10T00:00:00Z",
      totals: {
        totalCalls: 120,
        failedCalls: 6,
        failureRate: 0.05,
        averageDurationMs: 2450,
        maxDurationMs: 12000,
      },
      series: [
        {
          day: "2026-12-09T00:00:00Z",
          totalCalls: 40,
          failedCalls: 2,
          averageDurationMs: 2100,
        },
      ],
    })
  })

  it("normaliza avisos y llama a los endpoints correctos", async () => {
    getMock.mockResolvedValueOnce({
      fromUtc: "2026-11-10T00:00:00Z",
      toUtc: "2026-12-10T00:00:00Z",
      totals: { totalCalls: 0, failedCalls: 0, failureRate: 0, averageDurationMs: 0, maxDurationMs: 0 },
      series: [],
    })
    await fetchAdminOpsUsage({ from: "2026-11-10T00:00:00.000Z" })
    expect(getMock).toHaveBeenCalledWith(
      "/api/admin/ops/usage?from=2026-11-10T00%3A00%3A00.000Z"
    )

    getMock.mockResolvedValueOnce([
      {
        Code: "ai_failure_rate",
        Status: "open",
        Message: "Las llamadas de IA están fallando por encima del umbral.",
        ObservedValue: 0.35,
        Threshold: 0.2,
        OpenedAtUtc: "2026-12-10T18:00:00Z",
        ResolvedAtUtc: null,
      },
      {
        code: "ai_latency",
        status: "resolved",
        message: "Las llamadas de IA están más lentas que el umbral.",
        observedValue: 35000,
        threshold: 30000,
        openedAtUtc: "2026-12-09T12:00:00Z",
        resolvedAtUtc: "2026-12-09T13:00:00Z",
      },
    ])
    const alerts = await fetchAdminOpsAlerts()
    expect(getMock).toHaveBeenLastCalledWith("/api/admin/ops/alerts")
    expect(alerts).toHaveLength(2)
    expect(alerts[0]).toMatchObject({
      code: "ai_failure_rate",
      status: "open",
      observedValue: 0.35,
      threshold: 0.2,
      resolvedAtUtc: null,
    })
    expect(alerts[1]).toMatchObject({
      code: "ai_latency",
      status: "resolved",
      resolvedAtUtc: "2026-12-09T13:00:00Z",
    })
    expect(mapAdminOpsAlerts(null)).toEqual([])
  })
})

describe("ops-format helpers", () => {
  it("convierte dateFrom inclusivo y dateTo a to exclusivo del día siguiente UTC", () => {
    expect(buildOpsApiFilters({})).toEqual({ from: undefined, to: undefined })
    expect(
      buildOpsApiFilters({ dateFrom: "2026-12-01", dateTo: "2026-12-10" })
    ).toEqual({
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-11T00:00:00.000Z",
    })
  })

  it("detecta rangos inválidos", () => {
    expect(isOpsRangeInvalid({ dateFrom: "2026-12-10", dateTo: "2026-12-10" })).toBe(false)
    expect(isOpsRangeInvalid({ dateFrom: "2026-12-11", dateTo: "2026-12-10" })).toBe(true)
    expect(isOpsRangeInvalid({ dateFrom: "2026-12-11" })).toBe(false)
  })

  it("formatea porcentaje, segundos y día en UTC", () => {
    expect(formatOpsFailureRate(0.256, "es")).toMatch(/25[.,]6/)
    expect(formatOpsDurationSeconds(30500, "es")).toMatch(/30[.,]5 s/)
    expect(formatOpsUtcDay("2026-12-09T00:00:00Z", "es")).toMatch(/09/)
  })
})
