import { describe, expect, it } from "vitest"

import { formatCalendarRangeTitle } from "@/lib/admin/interviews-calendar-layout"
import { getBundledCountryOptions } from "@/lib/locations/bundled-catalog"
import { formatDateTime, getMatchLevelTone, groupByVacancyAverage } from "@/lib/reportes-preliminary-match-helpers"
import {
  buildExecutiveInsights,
  getAiCoverage,
  vacancyHealthLabel,
} from "@/lib/reportes-avance-vacantes-helpers"
import {
  featuredSourceMessage,
  formatNumber,
  getConversionTone,
  getPipelineStages,
} from "@/lib/reportes-fuentes-reclutamiento-helpers"
import { reportPdfMessages } from "@/lib/reportes/report-pdf-messages"
import { buildReportTemplateContext } from "@/lib/reportes/report-template-context"
import { buildVacancyProgressReportTemplateContext } from "@/lib/reportes/vacancy-progress-report-template-context"
import { formatCreatedAtLabel, mapVacancyFromApi } from "@/lib/vacancies/map-vacancy-list-item"
import { authMessage } from "@/lib/auth/platform-auth-messages"
import { bffRouteMessage } from "@/lib/bff-route-messages"
import { getPublicApplyErrorMessage } from "@/lib/public-vacancy-apply"

const vacancyRow = {
  clientName: "Acme",
  vacancyTitle: "Backend",
  vacancyStatus: "open",
  totalCandidates: 2,
  progressPercent: 40,
  averagePreliminaryMatchScore: 70,
}

describe("remaining platform locale copy", () => {
  it("en español conserva textos y fechas actuales", () => {
    const insights = buildExecutiveInsights([vacancyRow], "es")
    expect(insights[0]?.title).toBe("Vacante con mayor avance")

    const formatted = formatDateTime("2026-01-15T15:30:00.000Z", "es")
    expect(formatted?.dateLine).toBe(
      new Intl.DateTimeFormat("es", { dateStyle: "medium" }).format(
        new Date("2026-01-15T15:30:00.000Z"),
      ),
    )

    expect(formatNumber(1200, "es")).toBe(
      new Intl.NumberFormat("es", { maximumFractionDigits: 0 }).format(1200),
    )
    expect(getPipelineStages({} as never, "es")[0]?.label).toBe("Preseleccionados")
    expect(featuredSourceMessage({ candidatesCount: 0 } as never, "es")).toBe(
      "Sin actividad en el periodo.",
    )
    expect(formatCreatedAtLabel("2026-01-15T15:30:00.000Z", "es")).toBe(
      new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date("2026-01-15T15:30:00.000Z"),
      ),
    )
    expect(authMessage("unauthorized", "es")).toBe("No autorizado")
    expect(bffRouteMessage("unauthorized", "es")).toBe("No autorizado")
    expect(vacancyHealthLabel("critica", "es")).toBe("Crítica")
    expect(getAiCoverage({} as never, "es").percentDisplay).toBe("Sin candidatos")
    expect(getConversionTone(0, 0, "es").badgeLabel).toBe("Sin contrataciones")
    expect(getMatchLevelTone(null, "es").label).toBe("Sin nivel")
    expect(groupByVacancyAverage([{ preliminaryMatchScore: 10 }], "es")[0]?.vacancyTitle).toBe(
      "Sin título",
    )
    expect(reportPdfMessages.unauthorized("es")).toBe("No autorizado")
    expect(reportPdfMessages.noRows("es")).toBe(
      "No hay filas para generar el PDF. Aplicá filtros con resultados.",
    )
  })

  it("en inglés traduce insights, fechas, catálogo y errores", () => {
    const insights = buildExecutiveInsights([vacancyRow], "en")
    expect(insights[0]?.title.toLowerCase()).toMatch(/progress|highest/)
    expect(insights[0]?.title).not.toMatch(/Vacante/)

    const report = buildReportTemplateContext({
      summary: { totalVacancies: 2, openVacancies: 2 },
      filters: { clientName: "Acme", from: "01/01/2026", to: "31/01/2026" },
      locale: "en",
    })
    expect(String(report.insight1)).not.toMatch(/vacantes registradas|Todas las vacantes/)

    const progress = buildVacancyProgressReportTemplateContext({
      rows: [vacancyRow],
      totalCount: 1,
      generatedAt: "15/01/2026",
      periodStart: "01/01/2026",
      periodEnd: "31/01/2026",
      clientName: "All",
      locale: "en",
    })
    expect(JSON.stringify(progress)).not.toMatch(/Vacante con mayor avance/)

    const englishDate = formatDateTime("2026-01-15T15:30:00.000Z", "en")
    const spanishDate = formatDateTime("2026-01-15T15:30:00.000Z", "es")
    expect(englishDate?.dateLine).not.toBe(spanishDate?.dateLine)

    expect(formatNumber(1200, "en")).toBe(
      new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(1200),
    )
    expect(getPipelineStages({} as never, "en")[0]?.label).toMatch(/preselect/i)
    expect(featuredSourceMessage({ candidatesCount: 0 } as never, "en")).toMatch(/period/i)

    const created = formatCreatedAtLabel("2026-01-15T15:30:00.000Z", "en")
    expect(created).not.toBe(formatCreatedAtLabel("2026-01-15T15:30:00.000Z", "es"))
    expect(
      mapVacancyFromApi({ id: "1", title: "Role", createdAt: "2026-01-15T15:30:00.000Z" }, 0, "en")
        .createdAtLabel,
    ).toBe(created)

    const presentation = mapVacancyFromApi(
      { id: "1", title: "Role", presentationDueAtUtc: "2026-12-31T23:59:59.999Z" },
      0,
      "en",
    ).presentationDueAtLabel
    expect(presentation).toMatch(/Dec/)
    expect(presentation).not.toMatch(/dic/i)

    const month = formatCalendarRangeTitle("month", new Date("2026-03-15T12:00:00"), "en")
    expect(month.toLowerCase()).toMatch(/march/)
    expect(month).not.toMatch(/marzo/i)

    const englishCountries = getBundledCountryOptions("en")
    const mexico = englishCountries.find((row) => row.iso2 === "MX")
    expect(mexico?.label).toBe("Mexico")

    expect(authMessage("unauthorized", "en")).toBe("Unauthorized")
    expect(bffRouteMessage("unauthorized", "en")).toBe("Unauthorized")
    expect(bffRouteMessage("unauthorized", "en")).not.toBe("No autorizado")
    expect(getPublicApplyErrorMessage(400, {}, undefined, "en")).toMatch(
      /Unsupported file format/i,
    )
    expect(
      getPublicApplyErrorMessage(
        400,
        { message: "Country is required." },
        undefined,
        "en",
      ),
    ).toBe("Country is required.")
    expect(vacancyHealthLabel("critica", "en")).toBe("Critical")
    expect(getAiCoverage({} as never, "en").percentDisplay).toBe("No candidates")
    expect(getConversionTone(0, 0, "en").badgeLabel).toMatch(/hire|hiring/i)
    expect(getMatchLevelTone(null, "en").label).toMatch(/level/i)
    expect(groupByVacancyAverage([{ preliminaryMatchScore: 10 }], "en")[0]?.vacancyTitle).toBe(
      "Untitled",
    )
    expect(reportPdfMessages.unauthorized("en")).toBe("Unauthorized")
    expect(reportPdfMessages.noRows("en")).not.toMatch(/No hay filas/)
  })

  it("en alemán no cae a español ni a inglés en auth, PDF y reportes", () => {
    expect(authMessage("unauthorized", "de")).not.toBe("No autorizado")
    expect(authMessage("unauthorized", "de")).not.toBe("Unauthorized")
    expect(bffRouteMessage("unauthorized", "de")).not.toBe("No autorizado")
    expect(bffRouteMessage("unauthorized", "de")).not.toBe("Unauthorized")
    expect(reportPdfMessages.unauthorized("de")).not.toBe("No autorizado")
    expect(reportPdfMessages.unauthorized("de")).not.toBe("Unauthorized")
    expect(reportPdfMessages.noRows("de")).not.toMatch(/No hay filas|There are no rows/)
    expect(vacancyHealthLabel("critica", "de")).not.toMatch(/Crítica|Critical/)
    expect(getMatchLevelTone(null, "de").label).not.toMatch(/Sin nivel|No level/)
    expect(groupByVacancyAverage([{ preliminaryMatchScore: 10 }], "de")[0]?.vacancyTitle).not.toMatch(
      /Sin título|Untitled/,
    )
    expect(featuredSourceMessage({ candidatesCount: 0 } as never, "de")).not.toMatch(
      /Sin actividad|No activity/,
    )
    expect(formatNumber(1200, "de")).toBe(
      new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(1200),
    )
    const germanDate = formatDateTime("2026-01-15T15:30:00.000Z", "de")
    expect(germanDate?.dateLine).toBe(
      new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(
        new Date("2026-01-15T15:30:00.000Z"),
      ),
    )
  })
})
