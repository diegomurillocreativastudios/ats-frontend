import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { type Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"

const apiGet = vi.fn()
const apiGetWithHeaders = vi.fn()

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: (...args: unknown[]) => apiGet(...args),
    getWithHeaders: (...args: unknown[]) => apiGetWithHeaders(...args),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock("@/components/rrhh/RRHHSidebar", () => ({ default: () => null }))
vi.mock("@/components/rrhh/RRHHTopbar", () => ({ default: () => null }))
vi.mock("@/components/ui/Snackbar", () => ({ default: () => null }))
vi.mock("@/components/rrhh/NuevaVacanteModal", () => ({ default: () => null }))
vi.mock("@/components/rrhh/RematchButton", () => ({ default: () => null }))

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterCompanies: vi.fn(async () => [
    { id: "co-1", name: "Creativa", isActive: true },
    { id: "co-2", name: "Otra", isActive: true },
  ]),
}))

vi.mock("@/lib/api/admin-vacancy-catalogs", () => ({
  listAdminVacancyCatalog: vi.fn(async (kind: string) => {
    if (kind === "departments") {
      return [{ id: "dep-1", code: "dev", displayName: "Desarrollo", sortOrder: 1, isActive: true }]
    }
    if (kind === "modalities") {
      return [{ id: "mod-1", code: "remote", displayName: "Remoto", sortOrder: 1, isActive: true }]
    }
    if (kind === "vacancyTypes") {
      return [
        {
          id: "type-1",
          code: "headhunting",
          displayName: "Headhunting",
          sortOrder: 1,
          isActive: true,
        },
      ]
    }
    return []
  }),
}))

import VacantesPage from "@/app/portal-rrhh/vacantes/page"

const sales = {
  id: "v-sales",
  title: "Sales Agent",
  company: "Creativa",
  companyId: "co-1",
  status: "Open",
  isActive: true,
  isPublished: true,
  candidatesAmount: 1,
}

const outsider = {
  id: "v-outsider",
  title: "UX Designer",
  company: "Otra",
  companyId: "co-2",
  status: "Open",
  isActive: true,
  isPublished: true,
  candidatesAmount: 2,
}

const pagedHeaders = (total = 1) =>
  new Headers({
    "X-Total-Count": String(total),
    "X-Page": "1",
    "X-Page-Size": "10",
  })

function renderPage() {
  return render(
    <NextIntlClientProvider locale={"es" as Locale} messages={esMessages}>
      <VacantesPage />
    </NextIntlClientProvider>
  )
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  apiGet.mockReset()
  apiGetWithHeaders.mockReset()
  apiGetWithHeaders.mockResolvedValue({
    data: [sales],
    headers: pagedHeaders(1),
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe("VacantesPage filtros en el servidor", () => {
  it("pide la página inicial con page y pageSize", async () => {
    renderPage()
    expect((await screen.findAllByText("Sales Agent")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?page=1&pageSize=10"
    )
  })

  it("con texto pide search paginado después del debounce", async () => {
    apiGetWithHeaders
      .mockResolvedValueOnce({
        data: [sales],
        headers: pagedHeaders(1),
      })
      .mockResolvedValueOnce({
        data: [outsider],
        headers: pagedHeaders(1),
      })

    renderPage()
    expect((await screen.findAllByText("Sales Agent")).length).toBeGreaterThan(0)

    fireEvent.change(screen.getByPlaceholderText("Buscar vacante..."), {
      target: { value: "ux" },
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })

    expect((await screen.findAllByText("UX Designer")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?search=ux&page=1&pageSize=10"
    )
  })

  it("al filtrar por empresa muestra la fila del servidor aunque tenga otro companyId", async () => {
    apiGetWithHeaders
      .mockResolvedValueOnce({
        data: [sales],
        headers: pagedHeaders(1),
      })
      .mockResolvedValueOnce({
        data: [outsider],
        headers: pagedHeaders(1),
      })

    renderPage()
    expect((await screen.findAllByText("Sales Agent")).length).toBeGreaterThan(0)

    const companySelect = await screen.findByLabelText("Filtrar por Empresa")
    await act(async () => {
      fireEvent.change(companySelect, { target: { value: "co-1" } })
    })

    expect((await screen.findAllByText("UX Designer")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/vacancies?companyId=co-1&page=1&pageSize=10"
    )
    const list = screen.getByRole("list")
    expect(within(list).getByText("UX Designer")).toBeInTheDocument()
    expect(within(list).queryByText("Sales Agent")).not.toBeInTheDocument()
  })
})
