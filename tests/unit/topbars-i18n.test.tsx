import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import CandidateTopbar from "@/components/candidato/CandidateTopbar"
import RRHHTopbar from "@/components/rrhh/RRHHTopbar"
import AdminTopbar from "@/components/portal-admin/AdminTopbar"
import type { Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

const { useCurrentUserMock, usePathnameMock } = vi.hoisted(() => ({
  useCurrentUserMock: vi.fn(() => ({
    user: { name: "Ada Lovelace", email: "ada@example.com", role: "admin" },
    loading: false,
  })),
  usePathnameMock: vi.fn(() => "/portal-admin"),
}))

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: useCurrentUserMock,
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: usePathnameMock,
}))

const messagesByLocale = { es: esMessages, en: enMessages } as const

function renderWithIntl(ui: React.ReactNode, locale: Locale) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale]}>
      {ui}
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  useCurrentUserMock.mockClear()
  usePathnameMock.mockReturnValue("/portal-admin")
})

describe("Topbars i18n (Etapa 3)", () => {
  it("CandidateTopbar renderiza textos transversales en español", () => {
    renderWithIntl(<CandidateTopbar />, "es")
    expect(screen.getByText("Portal Candidato")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Idioma" }),
    ).not.toBeInTheDocument()
  })

  it("CandidateTopbar renderiza los mismos textos traducidos en inglés", () => {
    renderWithIntl(<CandidateTopbar />, "en")
    expect(screen.getByText("Applicant Portal")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Language" }),
    ).not.toBeInTheDocument()
  })

  it("RRHHTopbar traduce la etiqueta del portal según el locale", () => {
    const { unmount } = renderWithIntl(<RRHHTopbar />, "es")
    expect(screen.getByText("Portal RRHH")).toBeInTheDocument()
    unmount()

    renderWithIntl(<RRHHTopbar />, "en")
    expect(screen.getByText("HR Portal")).toBeInTheDocument()
  })

  it("no duplica Portal RRHH cuando el trail ya lo incluye", () => {
    renderWithIntl(
      <RRHHTopbar
        breadcrumbLabel="Configuración"
        breadcrumbTrail={[
          { label: "Portal RRHH", href: "/portal-rrhh/entrevistas" },
          { label: "Configuración" },
        ]}
      />,
      "es",
    )

    expect(screen.getAllByText("Portal RRHH")).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Portal RRHH" })).toHaveAttribute(
      "href",
      "/portal-rrhh",
    )
    expect(screen.getByText("Configuración")).toHaveAttribute(
      "aria-current",
      "page",
    )
  })

  it("AdminTopbar muestra la acción de cerrar sesión traducida desde next-intl", () => {
    renderWithIntl(<AdminTopbar />, "en")
    expect(screen.getByText("Admin Portal")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /User menu/ }))
    const menu = screen.getByRole("menu")
    expect(within(menu).getByText("Log out")).toBeInTheDocument()
  })

  it("AdminTopbar traduce el breadcrumb de etapas con la misma clave que el sidebar", () => {
    usePathnameMock.mockReturnValue("/portal-admin/vacantes/etapas")
    const { unmount } = renderWithIntl(<AdminTopbar />, "es")
    const crumbsEs = screen.getByRole("navigation", { name: "Migas de pan" })
    expect(within(crumbsEs).getByRole("link", { name: "Vacantes" })).toHaveAttribute(
      "href",
      "/portal-admin/vacantes",
    )
    expect(within(crumbsEs).getByText("Etapas")).toHaveAttribute(
      "aria-current",
      "page",
    )
    unmount()

    renderWithIntl(<AdminTopbar />, "en")
    const crumbsEn = screen.getByRole("navigation", { name: "Breadcrumb" })
    expect(within(crumbsEn).getByRole("link", { name: "Vacancies" })).toHaveAttribute(
      "href",
      "/portal-admin/vacantes",
    )
    expect(within(crumbsEn).getByText("Stages")).toHaveAttribute(
      "aria-current",
      "page",
    )
  })

  it("AdminTopbar traduce el breadcrumb de estados de etapa", () => {
    usePathnameMock.mockReturnValue("/portal-admin/vacantes/estados")
    const { unmount } = renderWithIntl(<AdminTopbar />, "es")
    const crumbsEs = screen.getByRole("navigation", { name: "Migas de pan" })
    expect(within(crumbsEs).getByRole("link", { name: "Vacantes" })).toBeInTheDocument()
    expect(within(crumbsEs).getByText("Estados")).toHaveAttribute(
      "aria-current",
      "page",
    )
    unmount()

    renderWithIntl(<AdminTopbar />, "en")
    const crumbsEn = screen.getByRole("navigation", { name: "Breadcrumb" })
    expect(within(crumbsEn).getByText("Statuses")).toHaveAttribute(
      "aria-current",
      "page",
    )
  })

  it("AdminTopbar anida entrevistas y administración en las migas", () => {
    usePathnameMock.mockReturnValue("/portal-admin/entrevistas/tipos")
    const { unmount } = renderWithIntl(<AdminTopbar />, "es")
    const interviewCrumbs = screen.getByRole("navigation", { name: "Migas de pan" })
    expect(
      within(interviewCrumbs).getByRole("link", { name: "Entrevistas" }),
    ).toHaveAttribute("href", "/portal-admin/entrevistas")
    expect(within(interviewCrumbs).getByText("Tipos")).toHaveAttribute(
      "aria-current",
      "page",
    )
    unmount()

    usePathnameMock.mockReturnValue("/portal-admin/administracion/usuarios")
    renderWithIntl(<AdminTopbar />, "es")
    const adminCrumbs = screen.getByRole("navigation", { name: "Migas de pan" })
    expect(
      within(adminCrumbs).getByRole("link", { name: "Administración" }),
    ).toHaveAttribute("href", "/portal-admin/administracion")
    expect(within(adminCrumbs).getByText("Usuarios")).toHaveAttribute(
      "aria-current",
      "page",
    )
  })
})
