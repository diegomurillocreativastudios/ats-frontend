import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { renderWithIntl as render } from "@/tests/helpers/render-with-intl"

/**
 * docs/candidate-restrictions.md (ats-backend) — CA-45: catálogo de motivos en portal-admin.
 */

const api = vi.hoisted(() => ({
  listAdminRestrictionReasons: vi.fn(),
  createRestrictionReason: vi.fn(),
  setRestrictionReasonActive: vi.fn(),
  readRestrictionErrorCode: vi.fn((err: unknown) => (err as { body?: { code?: string } })?.body?.code ?? null),
}))

vi.mock("@/lib/api/candidate-restrictions", () => api)

import { AdminRestrictionReasonsContent } from "@/components/portal-admin/AdminRestrictionReasonsContent"

const conducta = { id: "m-1", name: "Conducta", effect: "Hide", requiresEndDate: false, isActive: true }
const contrato = { id: "m-2", name: "Contrato vigente", effect: "Label", requiresEndDate: true, isActive: false }

beforeEach(() => {
  api.listAdminRestrictionReasons.mockReset().mockResolvedValue([conducta, contrato])
  api.createRestrictionReason.mockReset()
  api.setRestrictionReasonActive.mockReset()
})

describe("CA-45: catálogo de motivos", () => {
  it("lista efecto, si exige fecha y si está activo", async () => {
    render(<AdminRestrictionReasonsContent />)

    const row = (await screen.findByText("Conducta")).closest("tr")!
    expect(within(row).getByText("Oculta")).toBeInTheDocument()
    expect(within(row).getByText("No")).toBeInTheDocument()
    expect(within(row).getByText("Activo")).toBeInTheDocument()

    const other = screen.getByText("Contrato vigente").closest("tr")!
    expect(within(other).getByText("Etiqueta")).toBeInTheDocument()
    expect(within(other).getByText("Sí")).toBeInTheDocument()
    expect(within(other).getByText("Inactivo")).toBeInTheDocument()
  })

  it("crea un motivo", async () => {
    api.createRestrictionReason.mockResolvedValue({ id: "m-3", name: "Recontratable", effect: "Label", requiresEndDate: true, isActive: true })
    render(<AdminRestrictionReasonsContent />)
    await screen.findByText("Conducta")

    fireEvent.click(screen.getByRole("button", { name: "Nuevo motivo" }))
    const dialog = await screen.findByRole("dialog", { name: "Nuevo motivo" })
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Recontratable" } })
    fireEvent.click(within(dialog).getByRole("radio", { name: "Etiqueta" }))
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Exige fecha de fin" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }))

    await waitFor(() =>
      expect(api.createRestrictionReason).toHaveBeenCalledWith({
        name: "Recontratable",
        effect: "Label",
        requiresEndDate: true,
      }),
    )
    expect(await screen.findByText("Recontratable")).toBeInTheDocument()
  })

  it("muestra el error de nombre duplicado", async () => {
    api.createRestrictionReason.mockRejectedValue(
      Object.assign(new Error("x"), { status: 409, body: { code: "restriction_reason_name_duplicate" } }),
    )
    render(<AdminRestrictionReasonsContent />)
    await screen.findByText("Conducta")

    fireEvent.click(screen.getByRole("button", { name: "Nuevo motivo" }))
    const dialog = await screen.findByRole("dialog", { name: "Nuevo motivo" })
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "conducta" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Guardar" }))

    expect(await within(dialog).findByText("Ya existe un motivo con ese nombre.")).toBeInTheDocument()
  })

  it("activa y desactiva", async () => {
    api.setRestrictionReasonActive.mockResolvedValue({ ...conducta, isActive: false })
    render(<AdminRestrictionReasonsContent />)
    const row = (await screen.findByText("Conducta")).closest("tr")!

    fireEvent.click(within(row).getByRole("button", { name: "Desactivar Conducta" }))

    await waitFor(() => expect(api.setRestrictionReasonActive).toHaveBeenCalledWith("m-1", false))
    expect(await within(row).findByText("Inactivo")).toBeInTheDocument()
  })
})
