import { describe, expect, it } from "vitest"

import { formatReportDateOnly, formatVacancyStatusSlug } from "@/lib/reportes-display"
import { resolveReportColumns, resolveReportEmptyMessage } from "@/lib/reportes/report-data-registry"
import { formatCountryCodeLabel } from "@/lib/profile-form-options"
import { formatEvaluationPercent } from "@/lib/rrhh/evaluation-dashboard"
import { buildExecutiveInsights } from "@/lib/reportes/executive-summary-metrics"
import { buildSalaryExpectationsTemplateContext } from "@/lib/reportes/salary-expectations-template-context"
import { buildAiCostAuditTemplateContext } from "@/lib/reportes/ai-cost-audit-template-context"
import { executiveSummaryPdfCopy } from "@/lib/reportes/executive-summary-pdf-copy"
import { authMessage } from "@/lib/auth/platform-auth-messages"

describe("platform locale formats and copy", () => {
  it("en español conserva fechas, números y países como hoy", () => {
    expect(formatReportDateOnly("2026-01-15", "es")).toBe(
      formatReportDateOnly("2026-01-15"),
    )
    expect(formatEvaluationPercent(82, "es")).toBe("82.0%")
    expect(formatCountryCodeLabel("MX", "es")).toMatch(/México|Mexico/)
    expect(formatVacancyStatusSlug("open", "es")).toBe("Abierta")
  })

  it("en inglés formatea distinto y traduce etiquetas fijas", () => {
    const spanishDate = formatReportDateOnly("2026-01-15", "es")
    const englishDate = formatReportDateOnly("2026-01-15", "en")
    expect(englishDate).not.toBe(spanishDate)
    expect(formatVacancyStatusSlug("open", "en")).toBe("Open")
    expect(formatCountryCodeLabel("MX", "en")).toBe("Mexico")

    const columns = resolveReportColumns("vacancy-progress-by-client", undefined, "en")
    expect(columns[0]?.header).toBe("Client")
    expect(resolveReportEmptyMessage("vacancy-progress-by-client", "en")).toMatch(
      /No vacancies/i,
    )
    expect(resolveReportEmptyMessage("vacancy-progress-by-client", "es")).toBe(
      "No hay vacantes que coincidan con los filtros seleccionados.",
    )
  })

  it("traduce Sí/No y frases del resumen ejecutivo", () => {
    const sla = resolveReportColumns("time-to-hire-kpi", undefined, "en").find(
      (column) => column.key === "isSlaBreached",
    )
    expect(sla?.format?.(true, {})).toBe("Yes")
    expect(sla?.format?.(false, {})).toBe("No")

    const insights = buildExecutiveInsights(
      {
        totalVacancies: 2,
        openVacancies: 2,
        closedVacancies: 0,
        candidatesInInterview: 0,
        candidatesHired: 0,
        totalCandidates: 0,
        totalClients: 1,
      },
      "en",
    )
    expect(insights.join(" ")).toMatch(/open/i)
    expect(insights.join(" ")).not.toMatch(/vacantes registradas/)
  })

  it("en inglés traduce estados de pretensión salarial y notas de costo IA", () => {
    const salary = buildSalaryExpectationsTemplateContext({
      rows: [
        {
          candidateName: "Ana",
          vacancyTitle: "Dev",
          clientName: "Acme",
          withinRange: true,
          expectedSalaryUsd: 1000,
        },
      ],
      totalCount: 1,
      locale: "en",
    })
    const detail = salary.detailRows as Array<{ rangeStatus: string }>
    expect(detail[0]?.rangeStatus).toBe("Within range")

    const cost = buildAiCostAuditTemplateContext(
      { summary: { periodFromUtc: "2026-01-01", periodToUtc: "2026-01-31" }, rows: [] },
      { generatedAt: "now", locale: "en" },
    )
    expect(String(cost.estimateNote)).toMatch(/estimated/i)
  })

  it("el resumen ejecutivo en español conserva el título y en inglés lo traduce", () => {
    expect(executiveSummaryPdfCopy("es").title).toBe("Resumen ejecutivo de reportes")
    expect(executiveSummaryPdfCopy("en").title).toBe("Executive reports summary")
    expect(authMessage("loginFailed", "es")).toBe("Correo o contraseña incorrectos.")
    expect(authMessage("loginFailed", "en")).toBe("Incorrect email or password.")
  })

  it("en alemán, francés e italiano formatea fechas y traduce etiquetas fijas", () => {
    expect(formatReportDateOnly("2026-01-15", "de")).toBe(
      new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(
        new Date("2026-01-15"),
      ),
    )
    expect(formatVacancyStatusSlug("open", "de")).not.toMatch(/Abierta|Open/)
    expect(formatVacancyStatusSlug("open", "fr")).not.toMatch(/Abierta|Open/)
    expect(formatVacancyStatusSlug("open", "it")).not.toMatch(/Abierta|Open/)
    expect(executiveSummaryPdfCopy("de").title).not.toMatch(
      /Resumen ejecutivo|Executive reports summary/,
    )
    expect(authMessage("loginFailed", "de")).not.toMatch(
      /incorrectos|Incorrect email/,
    )
    expect(authMessage("loginFailed", "fr")).not.toMatch(
      /incorrectos|Incorrect email/,
    )
    expect(authMessage("loginFailed", "it")).not.toMatch(
      /incorrectos|Incorrect email/,
    )
  })
})
