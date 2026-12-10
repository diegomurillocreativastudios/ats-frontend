import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { type Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — lista de candidatos:
 * CA-30 (pestañas), CA-37 (resultado), CA-38 (acción por fila), CA-39 (lote), CA-40 / CA-41 (etiquetas).
 */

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
vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ message }: { message?: string }) => (message ? <div role="status">{message}</div> : null),
}))
vi.mock("@/components/candidato/AgregarCandidatoModal", () => ({ default: () => null }))
vi.mock("@/components/candidato/CandidateFollowUpModal", () => ({ default: () => null }))

const modal = vi.hoisted(() => ({ lastProps: null as null | Record<string, unknown>, result: {} as Record<string, unknown> }))

vi.mock("@/components/rrhh/restrictions/RestrictCandidateModal", () => ({
  default: (props: {
    open: boolean
    candidates: { id: string; name: string }[]
    onRestricted: (r: unknown) => void
  }) => {
    modal.lastProps = props
    if (!props.open) return null
    return (
      <div role="dialog" aria-label="Restringir candidato">
        <span>{props.candidates.map((c) => c.name).join(", ")}</span>
        <button type="button" onClick={() => props.onRestricted(modal.result)}>
          Confirmar mock
        </button>
      </div>
    )
  },
}))

import CandidatosPage from "@/app/portal-rrhh/candidatos/page"

const ana = { id: "c-1", personalInfo: { name: "Ana Pérez", email: "ana@acme.com" }, recruitment: { hired: false } }
const bruno = { id: "c-2", personalInfo: { name: "Bruno Soto", email: "bruno@acme.com" }, recruitment: { hired: false } }

function page(items: unknown[]) {
  return {
    data: items,
    headers: new Headers({ "X-Total-Count": String(items.length), "X-Page": "1", "X-Page-Size": "10" }),
  }
}

function renderPage() {
  return render(
    <NextIntlClientProvider locale={"es" as Locale} messages={esMessages}>
      <CandidatosPage />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  apiGet.mockReset()
  apiGetWithHeaders.mockReset()
  apiGetWithHeaders.mockResolvedValue(page([ana, bruno]))
  modal.lastProps = null
})

afterEach(() => {
  vi.useRealTimers()
})

describe("CA-30: pestañas en Candidatos", () => {
  it("muestra Todos activa y Restringidos como enlace", async () => {
    renderPage()
    await screen.findAllByText("Ana Pérez")
    expect(screen.getByRole("tab", { name: "Todos" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("tab", { name: "Restringidos" }).closest("a")).toHaveAttribute(
      "href",
      "/portal-rrhh/candidatos/restringidos",
    )
  })
})

describe("CA-38 / CA-37: restringir desde la fila", () => {
  it("abre el modal con ese candidato y, si el motivo oculta, lo quita de la lista", async () => {
    renderPage()
    await screen.findAllByText("Ana Pérez")

    fireEvent.click(screen.getAllByRole("button", { name: "Restringir a Ana Pérez" })[0])
    expect(modal.lastProps?.candidates).toEqual([{ id: "c-1", name: "Ana Pérez" }])

    modal.result = { succeeded: ["c-1"], failed: [], effect: "Hide" }
    apiGetWithHeaders.mockResolvedValue(page([bruno]))
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mock" }))

    await waitFor(() => expect(screen.queryAllByText("Ana Pérez")).toHaveLength(0))
    expect(screen.getAllByText("Bruno Soto").length).toBeGreaterThan(0)
    expect(screen.getByRole("status")).toHaveTextContent("Candidato restringido")
  })

  it("si el motivo etiqueta, el candidato se queda y muestra la etiqueta", async () => {
    renderPage()
    await screen.findAllByText("Ana Pérez")
    fireEvent.click(screen.getAllByRole("button", { name: "Restringir a Ana Pérez" })[0])

    modal.result = { succeeded: ["c-1"], failed: [], effect: "Label" }
    apiGetWithHeaders.mockResolvedValue(
      page([
        {
          ...ana,
          restriction: {
            restrictionId: "r-2",
            reasonName: "Contrato vigente",
            effect: "Label",
            endsOn: "2027-03-31",
            createdByUserId: "u-1",
            createdAt: "2026-12-10T15:00:00Z",
          },
        },
        bruno,
      ]),
    )
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mock" }))

    expect((await screen.findAllByText("No disponible hasta 31/03/2027")).length).toBeGreaterThan(0)
    expect(screen.getAllByText("Ana Pérez").length).toBeGreaterThan(0)
  })
})

describe("CA-39: restringir en lote", () => {
  it("selecciona varios, abre un solo modal y deja seleccionados los que fallaron", async () => {
    renderPage()
    await screen.findAllByText("Ana Pérez")

    expect(screen.queryByRole("button", { name: "Restringir seleccionados" })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Seleccionar a Ana Pérez" })[0])
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Seleccionar a Bruno Soto" })[0])
    fireEvent.click(screen.getByRole("button", { name: "Restringir seleccionados" }))

    expect(modal.lastProps?.candidates).toEqual([
      { id: "c-1", name: "Ana Pérez" },
      { id: "c-2", name: "Bruno Soto" },
    ])

    modal.result = {
      succeeded: ["c-1"],
      failed: [{ candidateProfileId: "c-2", code: "restriction_already_active" }],
      effect: "Hide",
    }
    apiGetWithHeaders.mockResolvedValue(page([bruno]))
    fireEvent.click(screen.getByRole("button", { name: "Confirmar mock" }))

    expect(await screen.findByRole("status")).toHaveTextContent("1 restringido, 1 con error")
    expect(screen.getByText("Bruno Soto: Este candidato ya tiene una restricción activa.")).toBeInTheDocument()
    expect(screen.getAllByRole("checkbox", { name: "Seleccionar a Bruno Soto" })[0]).toBeChecked()
  })
})

describe("CA-40 / CA-41: etiquetas en la lista", () => {
  it("pinta la etiqueta y la marca de coincidencia que vienen del servidor", async () => {
    apiGetWithHeaders.mockResolvedValue(
      page([
        {
          ...ana,
          restriction: {
            restrictionId: "r-2",
            reasonName: "Contrato vigente",
            effect: "Label",
            endsOn: null,
            createdByUserId: "u-1",
            createdAt: "2026-12-10T15:00:00Z",
          },
        },
        { ...bruno, possibleRestrictionMatch: true },
      ]),
    )
    renderPage()

    expect((await screen.findAllByText("No disponible")).length).toBeGreaterThan(0)
    expect(
      screen.getAllByRole("link", { name: "Posible coincidencia con candidato restringido" }).length,
    ).toBeGreaterThan(0)
  })
})
