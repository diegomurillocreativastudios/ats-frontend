import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { AssessmentStageOpenButton } from "@/components/rrhh/assessment-stage/assessment-stage-open-button"
import * as api from "@/lib/api/recruiter-assessment-stage-send"
import esMessages from "@/messages/es.json"

vi.mock("@/lib/api/recruiter-assessment-stage-send", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessment-stage-send")>()
  return { ...actual, fetchAssessmentOptions: vi.fn(), sendStageAssessment: vi.fn() }
})

const withOptions = () =>
  api.normalizeAssessmentPrompt({
    applicationId: "app1",
    candidateName: "Ana",
    options: [{ linkId: "l1", testTitle: "Prueba A", state: "pending", action: "resend", assignmentId: "as1" }],
  })

function renderButton() {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AssessmentStageOpenButton applicationId="app1" candidateName="Ana" />
    </NextIntlClientProvider>,
  )
}

describe("AssessmentStageOpenButton", () => {
  beforeEach(() => vi.clearAllMocks())

  it("abre el diálogo con las opciones sin mover la tarjeta ni enviar", async () => {
    vi.mocked(api.fetchAssessmentOptions).mockResolvedValue(withOptions())
    renderButton()
    fireEvent.click(screen.getByRole("button", { name: /evaluaciones de ana/i }))
    expect(await screen.findByRole("button", { name: /^reenviar$/i })).toBeTruthy()
    expect(api.fetchAssessmentOptions).toHaveBeenCalledWith("app1")
    expect(api.sendStageAssessment).not.toHaveBeenCalled()
  })

  it("avisa si la vacante no tiene pruebas vinculadas", async () => {
    vi.mocked(api.fetchAssessmentOptions).mockResolvedValue(null)
    renderButton()
    fireEvent.click(screen.getByRole("button", { name: /evaluaciones de ana/i }))
    expect(await screen.findByText(/no tiene pruebas vinculadas/i)).toBeTruthy()
  })

  it("muestra error si falla la carga", async () => {
    vi.mocked(api.fetchAssessmentOptions).mockRejectedValue(new Error("x"))
    renderButton()
    fireEvent.click(screen.getByRole("button", { name: /evaluaciones de ana/i }))
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/no se pudieron cargar/i))
  })
})
