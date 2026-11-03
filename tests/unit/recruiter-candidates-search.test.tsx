import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"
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
    delete: vi.fn(),
  },
}))

vi.mock("@/components/rrhh/RRHHSidebar", () => ({ default: () => null }))
vi.mock("@/components/rrhh/RRHHTopbar", () => ({ default: () => null }))
vi.mock("@/components/ui/Snackbar", () => ({ default: () => null }))

vi.mock("@/components/candidato/AgregarCandidatoModal", () => ({
  default: ({ onSuccess }: { onSuccess: () => void }) => (
    <button type="button" onClick={onSuccess}>
      Alta mock
    </button>
  ),
}))

vi.mock("@/components/candidato/CandidateFollowUpModal", () => ({
  default: ({
    onUpdated,
  }: {
    onUpdated: (candidate: { id: string; name: string }) => void
  }) => (
    <button
      type="button"
      onClick={() => onUpdated({ id: "c-2", name: "Bruno Editado" })}
    >
      Seguimiento mock
    </button>
  ),
}))

import CandidatosPage from "@/app/portal-rrhh/candidatos/page"

const ana = {
  id: "c-1",
  personalInfo: { name: "Ana Pérez", email: "ana@acme.com" },
  recruitment: { hired: false },
}

const bruno = {
  id: "c-2",
  personalInfo: { name: "Bruno Soto", email: "bruno@acme.com" },
  recruitment: { hired: true },
}

const pagedHeaders = new Headers({
  "X-Total-Count": "1",
  "X-Page": "1",
  "X-Page-Size": "10",
})

function renderPage() {
  return render(
    <NextIntlClientProvider locale={"es" as Locale} messages={esMessages}>
      <CandidatosPage />
    </NextIntlClientProvider>,
  )
}

async function waitForPagedList() {
  expect((await screen.findAllByText("Ana Pérez")).length).toBeGreaterThan(0)
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  apiGet.mockReset()
  apiGetWithHeaders.mockReset()
  apiGetWithHeaders.mockResolvedValue({
    data: [ana],
    headers: pagedHeaders,
  })
})

afterEach(() => {
  vi.useRealTimers()
})

describe("CandidatosPage búsqueda en el servidor", () => {
  it("pide la página inicial con page y pageSize", async () => {
    renderPage()
    await waitForPagedList()

    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/candidates/all?page=1&pageSize=10",
    )
    expect(apiGet).not.toHaveBeenCalled()
    expect(screen.getByRole("navigation", { name: "Paginación" })).toBeInTheDocument()
  })

  it("con texto pide search paginado y mantiene la paginación", async () => {
    apiGetWithHeaders
      .mockResolvedValueOnce({
        data: [ana],
        headers: pagedHeaders,
      })
      .mockResolvedValueOnce({
        data: [bruno],
        headers: new Headers({
          "X-Total-Count": "1",
          "X-Page": "1",
          "X-Page-Size": "10",
        }),
      })

    renderPage()
    await waitForPagedList()
    const search = screen.getByRole("searchbox", { name: "Buscar candidatos" })

    fireEvent.change(search, { target: { value: "   " } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect(apiGetWithHeaders).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("navigation", { name: "Paginación" })).toBeInTheDocument()

    fireEvent.change(search, { target: { value: "Bru" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect((await screen.findAllByText("Bruno Soto")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/candidates/all?search=Bru&page=1&pageSize=10",
    )
    expect(screen.getByRole("navigation", { name: "Paginación" })).toBeInTheDocument()

    fireEvent.change(search, { target: { value: "Bruno" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/candidates/all?search=Bruno&page=1&pageSize=10",
    )

    fireEvent.change(search, { target: { value: "" } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect(apiGetWithHeaders).toHaveBeenCalledWith(
      "/api/recruiter/candidates/all?page=1&pageSize=10",
    )
  })

  it("un seguimiento actualiza la fila sin un segundo GET de búsqueda", async () => {
    apiGetWithHeaders
      .mockResolvedValueOnce({
        data: [ana],
        headers: pagedHeaders,
      })
      .mockResolvedValueOnce({
        data: [bruno],
        headers: new Headers({
          "X-Total-Count": "1",
          "X-Page": "1",
          "X-Page-Size": "10",
        }),
      })

    renderPage()
    await waitForPagedList()
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar candidatos" }), {
      target: { value: "Bruno" },
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect((await screen.findAllByText("Bruno Soto")).length).toBeGreaterThan(0)
    const callsAfterSearch = apiGetWithHeaders.mock.calls.length

    fireEvent.click(screen.getByRole("button", { name: "Seguimiento mock" }))

    expect((await screen.findAllByText("Bruno Editado")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenCalledTimes(callsAfterSearch)
  })

  it("un alta vuelve a pedir la página con el search actual", async () => {
    apiGetWithHeaders
      .mockResolvedValueOnce({
        data: [ana],
        headers: pagedHeaders,
      })
      .mockResolvedValueOnce({
        data: [bruno],
        headers: new Headers({
          "X-Total-Count": "1",
          "X-Page": "1",
          "X-Page-Size": "10",
        }),
      })
      .mockResolvedValueOnce({
        data: [
          {
            ...bruno,
            personalInfo: { name: "Bruno Recargado", email: "bruno@acme.com" },
          },
        ],
        headers: new Headers({
          "X-Total-Count": "1",
          "X-Page": "1",
          "X-Page-Size": "10",
        }),
      })

    renderPage()
    await waitForPagedList()
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar candidatos" }), {
      target: { value: "Bruno" },
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300)
    })
    expect((await screen.findAllByText("Bruno Soto")).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole("button", { name: "Alta mock" }))

    expect((await screen.findAllByText("Bruno Recargado")).length).toBeGreaterThan(0)
    expect(apiGetWithHeaders).toHaveBeenLastCalledWith(
      "/api/recruiter/candidates/all?search=Bruno&page=1&pageSize=10",
    )
    expect(screen.getByRole("navigation", { name: "Paginación" })).toBeInTheDocument()
  })
})
