import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — vista Restringidos: CA-30 a CA-33 y CA-42.
 */

const api = vi.hoisted(() => ({
  listCandidateRestrictions: vi.fn(),
  listActiveRestrictionReasons: vi.fn(),
  getCandidateRestrictionHistory: vi.fn(),
  revokeCandidateRestriction: vi.fn(),
  listRestrictionMatches: vi.fn(),
  confirmRestrictionMatch: vi.fn(),
  dismissRestrictionMatch: vi.fn(),
  createCandidateRestriction: vi.fn(),
  restrictCandidatesBulk: vi.fn(),
  readRestrictionErrorCode: vi.fn((err: unknown) => (err as { body?: { code?: string } })?.body?.code ?? null),
}))

vi.mock("@/lib/api/candidate-restrictions", () => api)
vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ message }: { message?: string }) => (message ? <div role="status">{message}</div> : null),
}))

import RestrictedCandidatesView from "@/components/rrhh/restrictions/RestrictedCandidatesView"
import CandidatesTabs from "@/components/rrhh/restrictions/CandidatesTabs"

const conductaAna = {
  id: "r-1",
  candidateProfileId: "c-1",
  candidateName: "Ana Pérez",
  email: "ANA@EXAMPLE.COM",
  nationalId: null,
  phone: null,
  reasonId: "m-1",
  reasonName: "Conducta",
  effect: "Hide",
  note: null,
  endsOn: null,
  createdByUserId: "u-1",
  createdByName: "Rita Reclutadora",
  createdAt: "2026-12-01T15:00:00Z",
  isActive: true,
  revokedAt: null,
}

const contratoSinCuenta = {
  ...conductaAna,
  id: "r-2",
  candidateProfileId: null,
  candidateName: null,
  email: null,
  nationalId: "01234567-8",
  reasonId: "m-2",
  reasonName: "Contrato vigente",
  effect: "Label",
  endsOn: "2027-03-31",
}

function renderView() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <RestrictedCandidatesView />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  Object.values(api).forEach((fn) => "mockReset" in fn && fn !== api.readRestrictionErrorCode && fn.mockReset())
  api.listCandidateRestrictions.mockResolvedValue([conductaAna, contratoSinCuenta])
  api.listActiveRestrictionReasons.mockResolvedValue([
    { id: "m-1", name: "Conducta", effect: "Hide", requiresEndDate: false, isActive: true },
    { id: "m-2", name: "Contrato vigente", effect: "Label", requiresEndDate: true, isActive: true },
  ])
  api.listRestrictionMatches.mockResolvedValue([])
})

describe("CA-30: pestañas de Candidatos", () => {
  it("Todos y Restringidos llevan a sus rutas y marcan la activa", () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <CandidatesTabs active="restricted" />
      </NextIntlClientProvider>,
    )
    const todos = screen.getByRole("tab", { name: "Todos" })
    const restringidos = screen.getByRole("tab", { name: "Restringidos" })
    expect(todos.closest("a")).toHaveAttribute("href", "/portal-rrhh/candidatos")
    expect(restringidos.closest("a")).toHaveAttribute("href", "/portal-rrhh/candidatos/restringidos")
    expect(restringidos).toHaveAttribute("aria-selected", "true")
    expect(todos).toHaveAttribute("aria-selected", "false")
  })
})

describe("CA-31: lista de restricciones", () => {
  it("muestra candidato o identificador, motivo, efecto, autor y vencimiento", async () => {
    renderView()

    const anaRow = (await screen.findByText("Ana Pérez")).closest("tr")!
    expect(within(anaRow).getByText("Conducta")).toBeInTheDocument()
    expect(within(anaRow).getByText("Oculto")).toBeInTheDocument()
    expect(within(anaRow).getByText("Rita Reclutadora")).toBeInTheDocument()

    const otherRow = screen.getByText("01234567-8").closest("tr")!
    expect(within(otherRow).getByText("Etiqueta")).toBeInTheDocument()
    expect(within(otherRow).getByText("31/03/2027")).toBeInTheDocument()
    expect(api.listCandidateRestrictions).toHaveBeenCalledWith({ status: "Active" })
  })

  it("filtra por estado y motivo", async () => {
    renderView()
    await screen.findByText("Ana Pérez")

    fireEvent.click(screen.getByRole("radio", { name: "Vencidas" }))
    await waitFor(() => expect(api.listCandidateRestrictions).toHaveBeenLastCalledWith({ status: "Expired" }))

    fireEvent.change(screen.getByLabelText("Filtrar por motivo"), { target: { value: "m-2" } })
    await waitFor(() =>
      expect(api.listCandidateRestrictions).toHaveBeenLastCalledWith({ status: "Expired", reasonId: "m-2" }),
    )
  })

  it("estado vacío", async () => {
    api.listCandidateRestrictions.mockResolvedValue([])
    renderView()
    expect(await screen.findByText("No hay candidatos restringidos.")).toBeInTheDocument()
  })
})

describe("CA-32: historial", () => {
  it("lista los eventos con actor o Sistema", async () => {
    api.getCandidateRestrictionHistory.mockResolvedValue([
      { type: "Created", actorUserId: "u-1", actorName: "Rita Reclutadora", at: "2026-12-01T15:00:00Z" },
      { type: "Expired", actorUserId: null, actorName: null, at: "2027-04-01T06:00:00Z" },
    ])
    renderView()
    const row = (await screen.findByText("Ana Pérez")).closest("tr")!

    fireEvent.click(within(row).getByRole("button", { name: "Historial" }))

    const dialog = await screen.findByRole("dialog", { name: "Historial de la restricción" })
    expect(within(dialog).getByText("Alta")).toBeInTheDocument()
    expect(within(dialog).getByText("Vencimiento")).toBeInTheDocument()
    expect(within(dialog).getByText("Sistema")).toBeInTheDocument()
    expect(api.getCandidateRestrictionHistory).toHaveBeenCalledWith("r-1")
  })
})

describe("CA-33: quitar restricción", () => {
  it("revoca tras confirmar y la quita de Activas", async () => {
    api.revokeCandidateRestriction.mockResolvedValue({ ...conductaAna, isActive: false })
    renderView()
    const row = (await screen.findByText("Ana Pérez")).closest("tr")!

    fireEvent.click(within(row).getByRole("button", { name: "Quitar restricción" }))
    const dialog = await screen.findByRole("dialog", { name: "Quitar restricción" })
    fireEvent.change(within(dialog).getByLabelText("Nota (opcional)"), { target: { value: "Aclarado" } })
    api.listCandidateRestrictions.mockResolvedValue([contratoSinCuenta])
    fireEvent.click(within(dialog).getByRole("button", { name: "Quitar restricción" }))

    await waitFor(() => expect(api.revokeCandidateRestriction).toHaveBeenCalledWith("r-1", "Aclarado"))
    await waitFor(() => expect(screen.queryByText("Ana Pérez")).not.toBeInTheDocument())
    expect(screen.getByRole("status")).toHaveTextContent("Restricción quitada")
  })

  it("si ya no estaba activa, muestra el mensaje y refresca", async () => {
    api.revokeCandidateRestriction.mockRejectedValue(
      Object.assign(new Error("x"), { status: 409, body: { code: "restriction_not_active" } }),
    )
    renderView()
    const row = (await screen.findByText("Ana Pérez")).closest("tr")!
    fireEvent.click(within(row).getByRole("button", { name: "Quitar restricción" }))
    const dialog = await screen.findByRole("dialog", { name: "Quitar restricción" })
    const callsBefore = api.listCandidateRestrictions.mock.calls.length

    fireEvent.click(within(dialog).getByRole("button", { name: "Quitar restricción" }))

    expect(await screen.findByText("Esta restricción ya no estaba activa.")).toBeInTheDocument()
    await waitFor(() => expect(api.listCandidateRestrictions.mock.calls.length).toBeGreaterThan(callsBefore))
  })
})

describe("CA-42: posibles coincidencias", () => {
  it("muestra campos y fuerza, y confirma o descarta", async () => {
    api.listRestrictionMatches.mockResolvedValue([
      {
        id: "x-1",
        restrictionId: "r-1",
        candidateProfileId: "c-7",
        candidateName: "Nuevo Perfil",
        restrictionReasonName: "Conducta",
        matchedFields: ["Email"],
        strength: "Strong",
        status: "Pending",
      },
      {
        id: "x-2",
        restrictionId: "r-2",
        candidateProfileId: "c-8",
        candidateName: "Otro Perfil",
        restrictionReasonName: "Contrato vigente",
        matchedFields: ["Phone"],
        strength: "Weak",
        status: "Pending",
      },
    ])
    api.confirmRestrictionMatch.mockResolvedValue({})
    api.dismissRestrictionMatch.mockResolvedValue({})
    renderView()

    fireEvent.click(await screen.findByRole("tab", { name: /Posibles coincidencias/ }))

    const first = (await screen.findByText("Nuevo Perfil")).closest("li")!
    expect(within(first).getByText("Correo")).toBeInTheDocument()
    expect(within(first).getByText("Fuerte")).toBeInTheDocument()
    const second = screen.getByText("Otro Perfil").closest("li")!
    expect(within(second).getByText("Teléfono")).toBeInTheDocument()
    expect(within(second).getByText("Débil")).toBeInTheDocument()

    fireEvent.click(within(first).getByRole("button", { name: "Confirmar" }))
    await waitFor(() => expect(api.confirmRestrictionMatch).toHaveBeenCalledWith("x-1"))
    await waitFor(() => expect(screen.queryByText("Nuevo Perfil")).not.toBeInTheDocument())

    fireEvent.click(within(screen.getByText("Otro Perfil").closest("li")!).getByRole("button", { name: "Descartar" }))
    await waitFor(() => expect(api.dismissRestrictionMatch).toHaveBeenCalledWith("x-2"))
  })
})
