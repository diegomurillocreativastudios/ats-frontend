import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import MyPostulationsCard from "@/components/candidato/MyPostulationsCard"
import ProcessTrackingCard from "@/components/candidato/ProcessTrackingCard"
import type { CandidatePortalApplicationRow } from "@/lib/candidate-dashboard"
import { translateApplicationStatus } from "@/lib/candidate-portal-translations"
import esMessages from "@/messages/es.json"

const { withdrawMock } = vi.hoisted(() => ({ withdrawMock: vi.fn() }))

vi.mock("@/lib/candidate-application-withdraw", () => ({
  withdrawCandidateApplication: withdrawMock,
}))

function row(
  overrides: Partial<CandidatePortalApplicationRow> = {}
): CandidatePortalApplicationRow {
  return {
    id: "app-1",
    jobTitle: "Desarrollador Frontend",
    companyLine: "Acme",
    statusLabel: "Active",
    statusKey: "Active",
    progressCurrent: 2,
    totalStages: 5,
    canWithdraw: true,
    ...overrides,
  }
}

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("Solicitud fallida"), { status, body })
}

function renderCard(
  applications: CandidatePortalApplicationRow[],
  props: {
    onWithdrawn?: () => void
    onSelectApplication?: (a: CandidatePortalApplicationRow) => void
  } = {}
) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <MyPostulationsCard applications={applications} {...props} />
    </NextIntlClientProvider>
  )
}

const BUTTON = "Retirar postulación"
const CONFIRM = "Sí, retirar"
const GENERIC = "No pudimos retirar la postulación. Intenta de nuevo más tarde."

beforeEach(() => {
  withdrawMock.mockReset()
})

describe("MyPostulationsCard — retirar postulación", () => {
  it("muestra el botón solo cuando canWithdraw es true", () => {
    renderCard([
      row({ id: "a", jobTitle: "Puede", canWithdraw: true }),
      row({ id: "b", jobTitle: "No puede", canWithdraw: false }),
    ])
    expect(screen.getAllByRole("button", { name: BUTTON })).toHaveLength(1)
  })

  it("no muestra el botón cuando canWithdraw es false", () => {
    renderCard([row({ canWithdraw: false })])
    expect(screen.queryByRole("button", { name: BUTTON })).not.toBeInTheDocument()
  })

  it("abrir el diálogo no selecciona la fila", () => {
    const onSelectApplication = vi.fn()
    renderCard([row()], { onSelectApplication })
    fireEvent.click(screen.getByRole("button", { name: BUTTON }))
    expect(screen.getByText("¿Retirar tu postulación?")).toBeInTheDocument()
    expect(onSelectApplication).not.toHaveBeenCalled()
  })

  it("cancelar no llama al endpoint", () => {
    const onWithdrawn = vi.fn()
    renderCard([row()], { onWithdrawn })
    fireEvent.click(screen.getByRole("button", { name: BUTTON }))
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(withdrawMock).not.toHaveBeenCalled()
    expect(onWithdrawn).not.toHaveBeenCalled()
  })

  it("confirmar llama al endpoint con el id correcto y hace refetch en 200", async () => {
    withdrawMock.mockResolvedValue(undefined)
    const onWithdrawn = vi.fn()
    renderCard([row({ id: "app-42" })], { onWithdrawn })
    fireEvent.click(screen.getByRole("button", { name: BUTTON }))
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }))

    await waitFor(() => expect(onWithdrawn).toHaveBeenCalledTimes(1))
    expect(withdrawMock).toHaveBeenCalledWith("app-42")
    expect(await screen.findByText("Retiraste tu postulación.")).toBeInTheDocument()
  })

  it("en 409 muestra exactamente el message del backend y hace refetch", async () => {
    const message = "No puedes retirar esta postulación porque el proceso ya finalizó."
    withdrawMock.mockRejectedValue(
      apiError(409, { message, detail: "ApplicationFinalStage" })
    )
    const onWithdrawn = vi.fn()
    renderCard([row()], { onWithdrawn })
    fireEvent.click(screen.getByRole("button", { name: BUTTON }))
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }))

    const toast = await screen.findByTestId("app-snackbar")
    expect(toast).toHaveTextContent(message)
    expect(toast.textContent?.trim()).toBe(message)
    expect(onWithdrawn).toHaveBeenCalledTimes(1)
  })

  it.each([403, 404, 500])(
    "en %i deja el diálogo abierto con el mensaje genérico",
    async (status) => {
      withdrawMock.mockRejectedValue(apiError(status, { message: "interno" }))
      const onWithdrawn = vi.fn()
      renderCard([row()], { onWithdrawn })
      fireEvent.click(screen.getByRole("button", { name: BUTTON }))
      fireEvent.click(screen.getByRole("button", { name: CONFIRM }))

      expect(await screen.findByRole("alert")).toHaveTextContent(GENERIC)
      expect(screen.getByText("¿Retirar tu postulación?")).toBeInTheDocument()
      expect(screen.queryByText("interno")).not.toBeInTheDocument()
      expect(onWithdrawn).not.toHaveBeenCalled()
    }
  )

  it("un error de red también muestra el mensaje genérico", async () => {
    withdrawMock.mockRejectedValue(new TypeError("Failed to fetch"))
    renderCard([row()])
    fireEvent.click(screen.getByRole("button", { name: BUTTON }))
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }))
    expect(await screen.findByRole("alert")).toHaveTextContent(GENERIC)
  })
})

describe("translateApplicationStatus — Withdrawn", () => {
  it("traduce Withdrawn a Retirada", () => {
    expect(translateApplicationStatus("Withdrawn")).toBe("Retirada")
  })
})

describe("Badge de estado por statusKey", () => {
  const NEUTRAL = "bg-gray-50"

  function badge(text: string) {
    return screen.getByText(text, { selector: "span" })
  }

  it("Withdrawn muestra Retirada en gris aunque statusLabel sea Concluido", () => {
    renderCard([row({ statusKey: "Withdrawn", statusLabel: "Concluido", canWithdraw: false })])
    expect(badge("Retirada")).toHaveClass(NEUTRAL)
    expect(screen.queryByText("Concluido")).not.toBeInTheDocument()
  })

  it.each(["Hired", "Rejected", "Discarded", "Concluido"])(
    "Closed muestra Finalizada en gris con statusLabel %s",
    (statusLabel) => {
      renderCard([row({ statusKey: "Closed", statusLabel, canWithdraw: false })])
      expect(badge("Finalizada")).toHaveClass(NEUTRAL)
      expect(screen.queryByText(statusLabel)).not.toBeInTheDocument()
    }
  )

  it("Active mantiene la traducción y el color actuales", () => {
    renderCard([row({ statusKey: "Active", statusLabel: "Active" })])
    expect(badge("Activa")).toHaveClass("bg-emerald-50")
  })

  it("sin statusKey (compatibilidad) se comporta como Active", () => {
    renderCard([row({ statusKey: undefined, statusLabel: "Rejected" })])
    expect(badge("No seleccionada")).toHaveClass("bg-red-50")
  })

  it("ProcessTrackingCard usa la misma regla", () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <ProcessTrackingCard
          application={row({ statusKey: "Withdrawn", statusLabel: "Concluido" })}
        />
      </NextIntlClientProvider>
    )
    expect(badge("Retirada")).toHaveClass(NEUTRAL)
  })
})
