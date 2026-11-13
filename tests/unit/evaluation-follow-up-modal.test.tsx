import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"

import { EvaluationFollowUpModal } from "@/components/rrhh/evaluation-follow-up-modal"
import { getEvaluationFollowUpPreview } from "@/lib/recruiter/evaluation-follow-up"
import esMessages from "@/messages/es.json"

function renderModal(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>
  )
}

describe("EvaluationFollowUpModal", () => {
  it("shows pending state without score or answer key when not completed", async () => {
    renderModal(
      <EvaluationFollowUpModal
        isOpen
        onClose={vi.fn()}
        applicationId="app-pending"
        candidateLabel="Luis José Escobar"
        loadDetail={async () =>
          getEvaluationFollowUpPreview("app-pending", "not_started")
        }
      />
    )

    expect(
      await screen.findByRole("heading", { name: "Resultados de la evaluación" })
    ).toBeInTheDocument()
    expect(screen.getByText(/Por iniciar/)).toBeInTheDocument()
    expect(
      screen.getByText(/aún no completó la prueba/i)
    ).toBeInTheDocument()
    expect(screen.queryByText(/Puntaje/)).not.toBeInTheDocument()
    expect(screen.queryByText("Respuesta correcta")).not.toBeInTheDocument()
  })

  it("shows score and verdicts when completed", async () => {
    renderModal(
      <EvaluationFollowUpModal
        isOpen
        onClose={vi.fn()}
        applicationId="app-done"
        candidateLabel="Luis José Escobar"
        loadDetail={async () =>
          getEvaluationFollowUpPreview("app-done", "completed")
        }
      />
    )

    expect(await screen.findByText("Puntaje 51 / 100")).toBeInTheDocument()
    expect(screen.getByText("Correcta")).toBeInTheDocument()
    expect(screen.getByText("Incorrecta")).toBeInTheDocument()
    expect(screen.getByText("Sin veredicto automático")).toBeInTheDocument()
    expect(screen.getAllByText("O(log n)").length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText("FIFO")).toBeInTheDocument()
    expect(screen.getByText("LIFO")).toBeInTheDocument()
  })

  it("shows error and retries", async () => {
    const loadDetail = vi
      .fn<(applicationId: string) => Promise<ReturnType<typeof getEvaluationFollowUpPreview>>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(
        getEvaluationFollowUpPreview("app-err", "not_started")
      )

    renderModal(
      <EvaluationFollowUpModal
        isOpen
        onClose={vi.fn()}
        applicationId="app-err"
        loadDetail={loadDetail}
      />
    )

    expect(
      await screen.findByText(/No se pudieron cargar los resultados/)
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText(/aún no completó la prueba/i)).toBeInTheDocument()
    expect(loadDetail).toHaveBeenCalledTimes(2)
  })

  it("closes from the footer button", async () => {
    const onClose = vi.fn()
    renderModal(
      <EvaluationFollowUpModal
        isOpen
        onClose={onClose}
        applicationId="app-close"
        loadDetail={async () =>
          getEvaluationFollowUpPreview("app-close", "not_started")
        }
      />
    )

    await screen.findByRole("heading", { name: "Resultados de la evaluación" })
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
