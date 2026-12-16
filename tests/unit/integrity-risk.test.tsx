import { describe, expect, it } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { IntegrityChip, IntegrityPanel } from "@/components/pruebas/shared/integrity-risk"
import {
  formatIntegrityDuration,
  normalizeIntegrityLevel,
  normalizeIntegritySummary,
  normalizeResumeOptions,
} from "@/lib/pruebas/integrity"
import esMessages from "@/messages/es.json"

function renderEs(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

describe("T2799 integridad: normalización", () => {
  it("el nivel desconocido o ausente es null", () => {
    expect(normalizeIntegrityLevel("high")).toBe("high")
    expect(normalizeIntegrityLevel("HIGH")).toBe("high")
    expect(normalizeIntegrityLevel(null)).toBeNull()
    expect(normalizeIntegrityLevel("otro")).toBeNull()
  })

  it("lee motivos y degrada la severidad desconocida a info", () => {
    const summary = normalizeIntegritySummary({
      level: "medium",
      reasons: [
        { code: "tab_hidden", severity: "medium", count: 3, totalSeconds: 125, text: "x" },
        { code: "paste", severity: "raro", count: 1, totalSeconds: null, text: "y" },
        { severity: "info" },
      ],
    })
    expect(summary?.reasons).toHaveLength(2)
    expect(summary?.reasons[1].severity).toBe("info")
    expect(normalizeIntegritySummary({ reasons: [] })).toBeNull()
  })

  it("formatea duraciones cortas", () => {
    expect(formatIntegrityDuration(45)).toBe("45 s")
    expect(formatIntegrityDuration(125)).toBe("2 min 5 s")
    expect(formatIntegrityDuration(3780)).toBe("1 h 3 min")
    expect(formatIntegrityDuration(null)).toBe("")
  })

  it("resume-options: suggestedMinutes puede ser null", () => {
    const o = normalizeResumeOptions({
      canResume: false, reason: "no_time_limit", pendingQuestions: 0, totalQuestions: 5,
      durationMinutes: null, suggestedMinutes: null, maxMinutes: 0,
    })
    expect(o).toMatchObject({ canResume: false, suggestedMinutes: null, durationMinutes: null })
  })
})

describe("T2799 integridad: chip y panel", () => {
  it("el chip no se muestra sin nivel", () => {
    renderEs(<IntegrityChip level={null} />)
    expect(screen.queryByTestId("integrity-chip")).not.toBeInTheDocument()
  })

  it("el chip lleva texto además de color", () => {
    renderEs(<IntegrityChip level="medium" />)
    expect(screen.getByTestId("integrity-chip")).toHaveTextContent("Riesgo medio")
  })

  it("el panel muestra motivos por code, el pie y la severidad", () => {
    renderEs(
      <IntegrityPanel
        integrity={{
          level: "high",
          reasons: [
            { code: "tab_hidden", severity: "high", count: 3, totalSeconds: 125, text: "back" },
            { code: "device_changed", severity: "medium", count: 1, totalSeconds: null, text: "back" },
            { code: "codigo_nuevo", severity: "info", count: 1, totalSeconds: null, text: "Texto del back" },
          ],
        }}
      />,
    )
    const panel = screen.getByTestId("integrity-panel")
    expect(within(panel).getByText(/Salió de la pestaña 3 veces \(2 min 5 s en total\)/)).toBeInTheDocument()
    expect(within(panel).getByText(/Cambió de dispositivo durante la prueba/)).toBeInTheDocument()
    expect(within(panel).getByText(/Texto del back/)).toBeInTheDocument()
    expect(within(panel).getByText(/Estas señales son informativas y no afectan el puntaje/)).toBeInTheDocument()
  })

  it("con nivel bajo y sin motivos dice 'Sin señales relevantes' y conserva el pie", () => {
    renderEs(<IntegrityPanel integrity={{ level: "low", reasons: [] }} />)
    expect(screen.getByText("Sin señales relevantes")).toBeInTheDocument()
    expect(screen.getByText(/Estas señales son informativas/)).toBeInTheDocument()
  })
})
