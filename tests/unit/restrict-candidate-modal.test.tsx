import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — modal "Restringir candidato": CA-34, CA-35, CA-36, CA-37, CA-39.
 */

const api = vi.hoisted(() => ({
  listActiveRestrictionReasons: vi.fn(),
  createCandidateRestriction: vi.fn(),
  restrictCandidatesBulk: vi.fn(),
  readRestrictionErrorCode: vi.fn((err: unknown) => {
    const body = (err as { body?: { code?: string } })?.body
    return body?.code ?? null
  }),
}))

vi.mock("@/lib/api/candidate-restrictions", () => api)

import RestrictCandidateModal from "@/components/rrhh/restrictions/RestrictCandidateModal"

const conducta = { id: "m-1", name: "Conducta", effect: "Hide", requiresEndDate: false, isActive: true }
const contrato = { id: "m-2", name: "Contrato vigente", effect: "Label", requiresEndDate: true, isActive: true }

function renderModal(props: Partial<React.ComponentProps<typeof RestrictCandidateModal>> = {}) {
  const onRestricted = vi.fn()
  const onClose = vi.fn()
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <RestrictCandidateModal
        open
        candidates={[{ id: "c-1", name: "Ana Pérez" }]}
        onClose={onClose}
        onRestricted={onRestricted}
        {...props}
      />
    </NextIntlClientProvider>,
  )
  return { onRestricted, onClose }
}

async function chooseReason(name: string) {
  const select = await screen.findByLabelText("Motivo")
  await waitFor(() => expect(screen.getByRole("option", { name })).toBeInTheDocument())
  fireEvent.change(select, { target: { value: name === "Conducta" ? "m-1" : "m-2" } })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-12-10T15:00:00Z"))
  api.listActiveRestrictionReasons.mockResolvedValue([conducta, contrato])
  api.createCandidateRestriction.mockReset()
  api.restrictCandidatesBulk.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("CA-34: campos del modal", () => {
  it("exige motivo y no muestra la fecha si el motivo no la pide", async () => {
    renderModal()
    await chooseReason("Conducta")

    expect(screen.getByLabelText("Nota (opcional)")).toBeInTheDocument()
    expect(screen.queryByLabelText("Fecha de fin")).not.toBeInTheDocument()
  })

  it("sin motivo no envía y avisa", async () => {
    renderModal()
    await screen.findByRole("option", { name: "Conducta" })

    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))

    expect(await screen.findByText("Elige un motivo.")).toBeInTheDocument()
    expect(api.createCandidateRestriction).not.toHaveBeenCalled()
  })

  it("con motivo que exige fecha, la pide y rechaza fechas pasadas", async () => {
    renderModal()
    await chooseReason("Contrato vigente")

    const date = screen.getByLabelText("Fecha de fin")
    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))
    expect(await screen.findByText("Indica hasta cuándo aplica.")).toBeInTheDocument()

    fireEvent.change(date, { target: { value: "2026-12-09" } })
    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))
    expect(await screen.findByText("La fecha de fin no puede ser pasada.")).toBeInTheDocument()
    expect(api.createCandidateRestriction).not.toHaveBeenCalled()
  })
})

describe("CA-35: persona sin cuenta", () => {
  it("pide al menos un identificador y los envía", async () => {
    api.createCandidateRestriction.mockResolvedValue({ id: "r-1", effect: "Hide" })
    const { onRestricted } = renderModal({ candidates: [], allowUnregistered: true })
    await chooseReason("Conducta")

    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))
    expect(await screen.findByText("Escribe al menos un correo, documento o teléfono.")).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "persona@example.com" } })
    fireEvent.change(screen.getByLabelText("Teléfono"), { target: { value: "+503 7000-0000" } })
    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))

    await waitFor(() => expect(onRestricted).toHaveBeenCalled())
    expect(api.createCandidateRestriction).toHaveBeenCalledWith(
      expect.objectContaining({ reasonId: "m-1", email: "persona@example.com", phone: "+503 7000-0000" }),
    )
  })
})

describe("CA-36: errores del contrato", () => {
  it("muestra el mensaje traducido del código y conserva lo capturado", async () => {
    api.createCandidateRestriction.mockRejectedValue(
      Object.assign(new Error("Conflict"), { status: 409, body: { code: "restriction_already_active" } }),
    )
    renderModal()
    await chooseReason("Conducta")
    fireEvent.change(screen.getByLabelText("Nota (opcional)"), { target: { value: "Faltó a la entrevista" } })

    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))

    expect(await screen.findByText("Este candidato ya tiene una restricción activa.")).toBeInTheDocument()
    expect(screen.getByLabelText("Nota (opcional)")).toHaveValue("Faltó a la entrevista")
    expect(screen.getByLabelText("Motivo")).toHaveValue("m-1")
  })
})

describe("CA-37: resultado del envío", () => {
  it("avisa al contenedor con el efecto del motivo", async () => {
    api.createCandidateRestriction.mockResolvedValue({ id: "r-1", effect: "Hide", candidateProfileId: "c-1" })
    const { onRestricted } = renderModal()
    await chooseReason("Conducta")

    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))

    await waitFor(() =>
      expect(onRestricted).toHaveBeenCalledWith(
        expect.objectContaining({ succeeded: ["c-1"], failed: [], effect: "Hide" }),
      ),
    )
  })
})

describe("CA-39: varios candidatos", () => {
  it("usa el alta en lote y entrega el resumen", async () => {
    api.restrictCandidatesBulk.mockResolvedValue({
      succeeded: ["c-1"],
      failed: [{ candidateProfileId: "c-2", code: "restriction_already_active" }],
    })
    const { onRestricted } = renderModal({
      candidates: [
        { id: "c-1", name: "Ana Pérez" },
        { id: "c-2", name: "Bruno Soto" },
      ],
    })
    expect(screen.getByText("2 candidatos seleccionados")).toBeInTheDocument()
    await chooseReason("Conducta")

    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))

    await waitFor(() => expect(api.restrictCandidatesBulk).toHaveBeenCalledWith(["c-1", "c-2"], expect.objectContaining({ reasonId: "m-1" })))
    expect(onRestricted).toHaveBeenCalledWith(
      expect.objectContaining({ succeeded: ["c-1"], failed: [{ candidateProfileId: "c-2", code: "restriction_already_active" }] }),
    )
  })
})
