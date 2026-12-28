import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { locales, type Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

/**
 * Etapa 7 — i18n de Vacantes RRHH básico.
 *
 * Verifica que la UI estática migrada de Vacantes RRHH (listado, encabezado,
 * filtros simples, estados vacíos/carga/error y la tarjeta de vacante) resuelve
 * sus textos desde `next-intl` (namespace `RecruiterPortal.vacancies`) en `es` y
 * `en`, y que el namespace mantiene paridad en es y en. NO se prueba data
 * dinámica/IA, estados del backend ni texto libre: solo UI estática controlada
 * por frontend.
 */

// --- Mocks de dependencias pesadas / shells transversales -----------------

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(async () => []),
    getWithHeaders: vi.fn(async () => ({
      data: [],
      headers: new Headers({
        "X-Total-Count": "0",
        "X-Page": "1",
        "X-Page-Size": "50",
      }),
    })),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock("@/lib/api/admin-vacancy-catalogs", () => ({
  listAdminVacancyCatalog: vi.fn(async () => []),
}))

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterCompanies: vi.fn(async () => []),
}))

vi.mock("@/components/rrhh/RRHHSidebar", () => ({
  default: () => null,
}))

vi.mock("@/components/rrhh/RRHHTopbar", () => ({
  default: ({ breadcrumbLabel }: { breadcrumbLabel?: string }) => (
    <div data-testid="rrhh-topbar">{breadcrumbLabel}</div>
  ),
}))

vi.mock("@/components/rrhh/NuevaVacanteModal", () => ({
  default: () => null,
}))

vi.mock("@/components/rrhh/RematchButton", () => ({
  default: () => null,
}))

vi.mock("@/components/ui/Snackbar", () => ({
  default: () => null,
}))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))

import VacantesPage from "@/app/portal-rrhh/vacantes/page"
import { VacancyListCard } from "@/components/rrhh/VacancyListCard"
import { mapVacancyFromApi } from "@/lib/vacancies/map-vacancy-list-item"

const messagesByLocale: Record<Locale, Record<string, unknown>> = {
  es: esMessages,
  en: enMessages,
  de: deMessages,
  fr: frMessages,
  it: itMessages,
}

function renderWithIntl(ui: React.ReactNode, locale: Locale) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale]}>
      {ui}
    </NextIntlClientProvider>,
  )
}

describe("VacantesPage (Vacantes RRHH) i18n (Etapa 7)", () => {
  it("renderiza la UI estática del listado en español", async () => {
    renderWithIntl(<VacantesPage />, "es")

    expect((await screen.findAllByText("Vacantes")).length).toBeGreaterThan(0)
    expect(
      screen.getAllByText("Gestiona las posiciones abiertas").length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByPlaceholderText("Buscar vacante...").length,
    ).toBeGreaterThan(0)
    expect(screen.getAllByText("Nueva Vacante").length).toBeGreaterThan(0)
    // Estado vacío (apiClient.get mockeado → [])
    expect(
      (await screen.findAllByText("No se encontraron vacantes")).length,
    ).toBeGreaterThan(0)
  })

  it("renderiza la UI estática del listado en inglés", async () => {
    renderWithIntl(<VacantesPage />, "en")

    expect((await screen.findAllByText("Vacancies")).length).toBeGreaterThan(0)
    expect(screen.getAllByText("Manage open positions").length).toBeGreaterThan(0)
    expect(
      screen.getAllByPlaceholderText("Search vacancy...").length,
    ).toBeGreaterThan(0)
    expect(screen.getAllByText("New Vacancy").length).toBeGreaterThan(0)
    expect(
      (await screen.findAllByText("No vacancies found")).length,
    ).toBeGreaterThan(0)
  })
})

describe("VacancyListCard i18n (Etapa 7)", () => {
  const baseVacancy = mapVacancyFromApi({
    id: "vac-1",
    title: "Senior React Engineer",
    company: "Acme",
    candidatesAmount: 7,
  })

  it("traduce labels estáticos en español sin tocar data dinámica", () => {
    renderWithIntl(
      <VacancyListCard vacancy={baseVacancy} onRefresh={() => {}} onSnackbar={() => {}} />,
      "es",
    )

    expect(screen.getByText("Candidatos")).toBeInTheDocument()
    expect(screen.getByText("Ver detalles")).toBeInTheDocument()
    // Data dinámica intacta (no traducida): título y empresa provienen de la API.
    expect(screen.getByText("Senior React Engineer")).toBeInTheDocument()
    expect(screen.getByText("Acme")).toBeInTheDocument()
  })

  it("traduce labels estáticos en inglés sin tocar data dinámica", () => {
    renderWithIntl(
      <VacancyListCard vacancy={baseVacancy} onRefresh={() => {}} onSnackbar={() => {}} />,
      "en",
    )

    expect(screen.getByText("Applicants")).toBeInTheDocument()
    expect(screen.getByText("View details")).toBeInTheDocument()
    expect(screen.getByText("Senior React Engineer")).toBeInTheDocument()
    expect(screen.getByText("Acme")).toBeInTheDocument()
  })

  it("en inglés muestra Not specified cuando falta modalidad o departamento", () => {
    const unspecified = mapVacancyFromApi({
      id: "vac-unspecified",
      title: "Role without catalog",
      company: "Acme",
    })
    renderWithIntl(
      <VacancyListCard vacancy={unspecified} onRefresh={() => {}} onSnackbar={() => {}} />,
      "en",
    )

    expect(screen.getAllByText("Not specified").length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText("No especificado")).not.toBeInTheDocument()
  })

  it("usa el fallback 'Sin título' cuando la vacante no tiene título", () => {
    const untitled = mapVacancyFromApi({ id: "vac-2", title: "", company: "Acme" })
    renderWithIntl(
      <VacancyListCard vacancy={untitled} onRefresh={() => {}} onSnackbar={() => {}} />,
      "es",
    )

    expect(screen.getByText("Sin título")).toBeInTheDocument()
  })

  it("marca 'Archivado' sin estilizarla como solo lectura", () => {
    const archived = mapVacancyFromApi({
      id: "vac-3",
      title: "Analista oculto",
      company: "Acme",
      isActive: true,
      isPublished: false,
    })
    renderWithIntl(
      <VacancyListCard vacancy={archived} onRefresh={() => {}} onSnackbar={() => {}} />,
      "es",
    )

    const badge = screen.getByText("Archivado")
    expect(badge).toHaveAttribute("data-published", "false")
    expect(screen.queryByText("Publicado")).not.toBeInTheDocument()
    expect(
      screen.getByRole("article", { name: "Vacante: Analista oculto" }),
    ).not.toHaveAttribute("data-read-only")
  })

  it("muestra 'Publicado' cuando la vacante está publicada", () => {
    renderWithIntl(
      <VacancyListCard vacancy={baseVacancy} onRefresh={() => {}} onSnackbar={() => {}} />,
      "es",
    )

    expect(screen.getByText("Publicado")).toHaveAttribute("data-published", "true")
    expect(screen.queryByText("Archivado")).not.toBeInTheDocument()
  })
})

describe("RecruiterPortal.vacancies publication keys", () => {
  it("expone las claves de publicación en es y en", () => {
    for (const locale of locales) {
      const vacancies = (
        messagesByLocale[locale].RecruiterPortal as Record<string, unknown>
      ).vacancies as Record<string, Record<string, Record<string, unknown>>>
      expect(vacancies.cards.published, `cards.published en ${locale}`).toBeTruthy()
      expect(vacancies.cards.archived, `cards.archived en ${locale}`).toBeTruthy()
      expect(
        Object.keys(vacancies.detail.publication).sort(),
        `detail.publication en ${locale}`,
      ).toEqual(
        [
          "archived",
          "helperArchived",
          "helperPublishOnActivation",
          "helperPublished",
          "publishOnActivation",
          "published",
          "readOnlyHint",
        ],
      )
      expect(vacancies.detail.toasts.published, locale).toBeTruthy()
      expect(vacancies.detail.toasts.archived, locale).toBeTruthy()
      expect(vacancies.detail.errors.publicationConflict, locale).toBeTruthy()
      expect(vacancies.detail.errors.publicationFailed, locale).toBeTruthy()
    }
  })
})

describe("RecruiterPortal.vacancies namespace parity (Etapa 7)", () => {
  it("expone la subsección vacancies en es y en", () => {
    for (const locale of locales) {
      const ns = messagesByLocale[locale].RecruiterPortal as Record<
        string,
        unknown
      >
      expect(
        Object.keys(ns),
        `subsección vacancies ausente en ${locale}.json`,
      ).toContain("vacancies")
    }
  })

  it("mantiene los grupos de vacancies en es y en", () => {
    for (const locale of locales) {
      const vacancies = (
        messagesByLocale[locale].RecruiterPortal as Record<string, unknown>
      ).vacancies as Record<string, unknown>
      expect(Object.keys(vacancies), `grupos en ${locale}.json`).toEqual(
        expect.arrayContaining([
          "page",
          "filters",
          "cards",
          "actions",
          "emptyStates",
          "loadingStates",
          "errors",
          "toasts",
        ]),
      )
    }
  })

  it("conserva los placeholders canónicos no enviados al backend", () => {
    const vacancies = (
      esMessages.RecruiterPortal as Record<string, unknown>
    ).vacancies as Record<string, Record<string, unknown>>
    expect(vacancies.cards.cardAria).toBe("Vacante: {title}")
    expect(vacancies.actions.viewDetailsAria).toBe(
      "Ver detalles de vacante {title}",
    )
  })
})
