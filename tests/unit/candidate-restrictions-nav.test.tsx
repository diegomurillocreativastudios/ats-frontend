import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import RRHHSidebar from "@/components/rrhh/RRHHSidebar"
import AdminSidebar from "@/components/portal-admin/AdminSidebar"
import { isAdminNavHrefActive } from "@/lib/admin-portal-nav"
import esMessages from "@/messages/es.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — CA-29 (entrada Restringidos en RR. HH.),
 * CA-45 / CA-46 (catálogo de motivos solo en portal-admin).
 */

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => "/portal-rrhh/candidatos"),
}))

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { name: "rita", email: "rita@example.com", role: "recruiter" },
    loading: false,
  }),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: usePathnameMock,
}))

function renderWith(node: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {node}
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  usePathnameMock.mockReturnValue("/portal-rrhh/candidatos")
})

describe("CA-29: entrada Restringidos en el menú de RR. HH.", () => {
  it("lleva a /portal-rrhh/candidatos/restringidos", () => {
    renderWith(<RRHHSidebar />)
    expect(screen.getByRole("link", { name: "Restringidos" })).toHaveAttribute(
      "href",
      "/portal-rrhh/candidatos/restringidos",
    )
  })

  it("se marca activa solo en su ruta y Candidatos deja de marcarse ahí", () => {
    usePathnameMock.mockReturnValue("/portal-rrhh/candidatos/restringidos")
    renderWith(<RRHHSidebar />)

    expect(screen.getByRole("link", { name: "Restringidos" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Candidatos" })).not.toHaveAttribute("aria-current")
  })

  it("en la ficha de un candidato sigue activa Candidatos", () => {
    usePathnameMock.mockReturnValue("/portal-rrhh/candidatos/c-1")
    renderWith(<RRHHSidebar />)

    expect(screen.getByRole("link", { name: "Candidatos" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Restringidos" })).not.toHaveAttribute("aria-current")
  })
})

describe("CA-45 / CA-46: catálogo de motivos", () => {
  it("aparece en Administración del portal-admin", () => {
    usePathnameMock.mockReturnValue("/portal-admin/administracion/motivos-restriccion")
    renderWith(<AdminSidebar />)

    const group = screen.getByRole("group", { name: "Administración" })
    const link = within(group).getByRole("link", { name: "Motivos de restricción" })
    expect(link).toHaveAttribute("href", "/portal-admin/administracion/motivos-restriccion")
    expect(isAdminNavHrefActive("/portal-admin/administracion/motivos-restriccion", "/portal-admin/administracion/motivos-restriccion")).toBe(true)
  })

  it("no aparece en el menú de RR. HH.", () => {
    renderWith(<RRHHSidebar />)
    expect(screen.queryByRole("link", { name: "Motivos de restricción" })).not.toBeInTheDocument()
  })
})
