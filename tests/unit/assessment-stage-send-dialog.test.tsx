import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { AssessmentStageSendDialog } from "@/components/rrhh/assessment-stage/assessment-stage-send-dialog"
import type { AssessmentPrompt } from "@/lib/api/recruiter-assessment-stage-send"
import * as api from "@/lib/api/recruiter-assessment-stage-send"
import esMessages from "@/messages/es.json"


const resumeOptionsMock = vi.fn()
const grantResumeMock = vi.fn()
vi.mock("@/lib/api/recruiter-assessments-tracking", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessments-tracking")>()
  return {
    ...actual,
    getAssessmentResumeOptions: (...a: unknown[]) => resumeOptionsMock(...a),
    grantAssessmentResume: (...a: unknown[]) => grantResumeMock(...a),
  }
})

vi.mock("@/lib/api/recruiter-assessment-stage-send", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessment-stage-send")>()
  return { ...actual, sendStageAssessment: vi.fn(), fetchAssessmentOptions: vi.fn() }
})

const row = (over: Record<string, unknown>) => ({
  linkId: "l1", testTitle: "Prueba A", state: "not_sent", action: "send", autoAssigned: false, ...over,
})
const prompt = (options: unknown[]): AssessmentPrompt =>
  api.normalizeAssessmentPrompt({ applicationId: "app1", candidateName: "Ana", options })!

function renderDialog(
  p: AssessmentPrompt,
  onClose = vi.fn(),
  ids: { vacancyId?: string | null; candidateProfileId?: string | null; targetStageId?: string | null } = { vacancyId: "vac1", candidateProfileId: "prof1" },
) {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AssessmentStageSendDialog prompt={p} onClose={onClose} {...ids} />
    </NextIntlClientProvider>,
  )
  return onClose
}

describe("AssessmentStageSendDialog", () => {
  it("destaca y ordena primero las pruebas cuya etapa efectiva es la etapa destino", () => {
    renderDialog(
      prompt([
        row({ linkId: "a", testTitle: "Otra prueba", effectiveAutoAssignStage: { id: "s-1", name: "Filtro" } }),
        row({ linkId: "b", testTitle: "Prueba de la etapa", effectiveAutoAssignStage: { id: "s-3", name: "Entrevista" } }),
      ]),
      vi.fn(),
      { vacancyId: "vac1", candidateProfileId: "prof1", targetStageId: "s-3" },
    )
    const items = screen.getAllByRole("listitem")
    expect(items[0]).toHaveTextContent("Prueba de la etapa")
    expect(screen.getAllByTestId("stage-target-badge")).toHaveLength(1)
    expect(items[0]).toContainElement(screen.getByTestId("stage-target-badge"))
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.fetchAssessmentOptions).mockResolvedValue(prompt([row({})]))
    vi.mocked(api.sendStageAssessment).mockResolvedValue({
      action: "send", assignmentId: "a1", status: "pending", expiresAtUtc: null,
      accessToken: "tok", takeUrl: "https://x.test/take/tok",
    })
  })

  it.each([
    ["not_sent", "send", /^enviar$/i],
    ["pending", "resend", /^reenviar$/i],
    ["in_progress", "resend", /reenviar enlace/i],
    ["expired", "resend_with_expiry", /reenviar con nueva fecha/i],
  ])("muestra el botón para %s/%s", (state, action, name) => {
    renderDialog(prompt([row({ state, action })]))
    expect(screen.getByRole("button", { name })).toBeTruthy()
  })

  it.each([
    ["timed_out", /tiempo agotado, quedó cerrada/i],
    ["completed", /ya la terminó/i],
  ])("%s no tiene botón de envío", (state, text) => {
    renderDialog(prompt([row({ state, action: "none" })]))
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /enviar|reenviar/i })).toBeNull()
  })

  // Spec docs/results-inline-integrity.md · CA-10.
  it("CA10_ViewResults_LinksToSuiteWithAssignment", () => {
    renderDialog(prompt([row({ state: "completed", action: "none", assignmentId: "as1" })]))
    const link = screen.getByRole("link", { name: /ver resultados de prueba a/i })
    expect(link).toHaveAttribute(
      "href",
      "/portal-rrhh/vacantes/vac1/candidatos/prof1/evaluaciones?applicationId=app1&assignmentId=as1",
    )
    expect(screen.queryByRole("dialog", { name: /resultado de/i })).toBeNull()
  })

  it("CA10_NoProfile_HidesViewResults", () => {
    renderDialog(prompt([row({ state: "completed", action: "none", assignmentId: "as1" })]), vi.fn(), {
      vacancyId: "vac1",
      candidateProfileId: null,
    })
    expect(screen.queryByRole("link", { name: /ver resultados/i })).toBeNull()
  })

  it.each([
    ["completed sin asignación", { state: "completed", action: "none" }],
    ["pending", { state: "pending", action: "resend", assignmentId: "a1" }],
    ["in_progress", { state: "in_progress", action: "resend", assignmentId: "a1" }],
  ])("%s no muestra 'Ver resultados'", (_label, over) => {
    renderDialog(prompt([row(over)]))
    expect(screen.queryByRole("link", { name: /ver resultados/i })).toBeNull()
  })

  it("muestra la etiqueta de envío automático", () => {
    renderDialog(prompt([row({ autoAssigned: true, state: "pending", action: "resend" })]))
    expect(screen.getByText(/enviada automáticamente/i)).toBeTruthy()
  })

  it("'Ahora no' cierra sin llamar a send", () => {
    const onClose = renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /ahora no/i }))
    expect(onClose).toHaveBeenCalled()
    expect(api.sendStageAssessment).not.toHaveBeenCalled()
  })

  it("enviar llama a send y refresca las opciones", async () => {
    renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    // T2850 CA-2: sin elegir idioma se envía en español.
    await waitFor(() => expect(api.sendStageAssessment).toHaveBeenCalledWith("app1", "l1", undefined, "es"))
    await waitFor(() => expect(api.fetchAssessmentOptions).toHaveBeenCalledWith("app1"))
  })

  it("una prueba vencida exige fecha antes de enviar", async () => {
    renderDialog(prompt([row({ state: "expired", action: "resend_with_expiry" })]))
    fireEvent.click(screen.getByRole("button", { name: /reenviar con nueva fecha/i }))
    expect(api.sendStageAssessment).not.toHaveBeenCalled()
    expect(screen.getByText(/elige una nueva fecha/i)).toBeTruthy()
  })

  it("copiar enlace usa el takeUrl nuevo", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    const copy = await screen.findByRole("button", { name: /copiar enlace/i })
    fireEvent.click(copy)
    expect(writeText).toHaveBeenCalledWith("https://x.test/take/tok")
  })

  it("mapea el code del error a un texto i18n", async () => {
    const err = Object.assign(new Error("raw backend text"), { status: 422, body: { code: "link_inactive" } })
    vi.mocked(api.sendStageAssessment).mockRejectedValueOnce(err)
    renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    expect(await screen.findByText(/vinculación.*inactiva/i)).toBeTruthy()
    expect(screen.queryByText(/raw backend text/)).toBeNull()
  })
  it("confirma en pantalla que la prueba se envió", async () => {
    renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    const status = await screen.findByRole("status")
    expect(status.textContent).toMatch(/prueba enviada a ana/i)
  })

  it("confirma el reenvío y avisa que el enlace anterior ya no sirve", async () => {
    vi.mocked(api.sendStageAssessment).mockResolvedValueOnce({
      action: "resend", assignmentId: "a1", status: "Pending", expiresAtUtc: null,
      accessToken: "tok", takeUrl: "https://x.test/take/tok",
    })
    renderDialog(prompt([row({ state: "pending", action: "resend", assignmentId: "as1" })]))
    fireEvent.click(screen.getByRole("button", { name: /^reenviar$/i }))
    const status = await screen.findByRole("status")
    expect(status.textContent).toMatch(/prueba reenviada a ana/i)
    expect(status.textContent).toMatch(/enlace anterior/i)
  })

  it("no muestra confirmación si el envío falla", async () => {
    vi.mocked(api.sendStageAssessment).mockRejectedValueOnce(
      Object.assign(new Error("x"), { status: 422, body: { code: "link_inactive" } }),
    )
    renderDialog(prompt([row({})]))
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    await screen.findByRole("alert")
    expect(screen.queryByRole("status")).toBeNull()
  })
})

describe("AssessmentStageSendDialog T2799: retomar", () => {
  const timedOut = (over: Record<string, unknown> = {}) =>
    row({ state: "completed", action: "none", assignmentId: "as1", lastAttemptTimedOut: true, canResume: true, resumeReason: null, ...over })

  beforeEach(() => {
    vi.clearAllMocks()
    resumeOptionsMock.mockResolvedValue({
      canResume: true, reason: null, pendingQuestions: 10, totalQuestions: 12,
      durationMinutes: 4, suggestedMinutes: 3, maxMinutes: 4,
    })
    grantResumeMock.mockResolvedValue({
      takeUrl: "https://x.test/assessments/take/nuevo", accessToken: "nuevo", minutes: 3,
      pendingQuestions: 10, expiresAtUtc: null, emailRequested: false,
    })
  })

  it("con lastAttemptTimedOut muestra 'Cortada por tiempo' y, si canResume, 'Permitir retomar'", () => {
    renderDialog(prompt([timedOut()]))
    expect(screen.getByTestId("stage-timed-out-badge")).toHaveTextContent("Cortada por tiempo")
    expect(screen.getByTestId("stage-allow-resume")).toHaveTextContent("Permitir retomar")
    expect(screen.queryByTestId("stage-resume-blocked")).toBeNull()
  })

  it("no_pending_questions: dice 'Enviada automáticamente' y no 'Cortada por tiempo' ni ofrece retomar", () => {
    renderDialog(prompt([timedOut({ canResume: false, resumeReason: "no_pending_questions" })]))
    expect(screen.getByTestId("stage-timed-out-badge")).toHaveTextContent("Enviada automáticamente al terminar el tiempo")
    expect(screen.queryByText("Cortada por tiempo")).toBeNull()
    expect(screen.queryByTestId("stage-allow-resume")).toBeNull()
    expect(screen.queryByTestId("stage-resume-blocked")).toBeNull()
  })

  it("un intento vencido aún en timed_out muestra 'Ver resultados' si trae lastAttemptTimedOut", () => {
    renderDialog(prompt([timedOut({ state: "timed_out", canResume: false, resumeReason: "no_pending_questions" })]))
    expect(screen.getByRole("link", { name: /ver resultados de prueba a/i })).toBeTruthy()
  })

  it("timed_out sin lastAttemptTimedOut ni completed no muestra 'Ver resultados'", () => {
    renderDialog(prompt([row({ state: "timed_out", action: "none", assignmentId: "as1" })]))
    expect(screen.queryByRole("link", { name: /ver resultados/i })).toBeNull()
  })

  it("sin lastAttemptTimedOut no hay etiqueta ni botón", () => {
    renderDialog(prompt([row({ state: "completed", action: "none", assignmentId: "as1" })]))
    expect(screen.queryByTestId("stage-timed-out-badge")).toBeNull()
    expect(screen.queryByTestId("stage-allow-resume")).toBeNull()
  })

  it.each([
    ["resume_pending", /Reanudación concedida, esperando al candidato/],
    ["resume_limit_reached", /Ya se usó la reanudación permitida/],
    ["application_closed", /La postulación o la vacante está cerrada/],
    ["algo_nuevo", /No se puede retomar este intento/],
  ])("con canResume=false muestra el texto de %s y no el botón", (resumeReason, text) => {
    renderDialog(prompt([timedOut({ canResume: false, resumeReason })]))
    expect(screen.queryByTestId("stage-allow-resume")).toBeNull()
    expect(screen.getByTestId("stage-resume-blocked")).toHaveTextContent(text)
  })

  it("concede la reanudación, muestra el enlace nuevo y vuelve a pedir las opciones", async () => {
    vi.mocked(api.fetchAssessmentOptions).mockResolvedValue(
      prompt([timedOut({ canResume: false, resumeReason: "resume_pending" })]),
    )
    renderDialog(prompt([timedOut()]))
    fireEvent.click(screen.getByTestId("stage-allow-resume"))
    expect(await screen.findByText("Le faltaron 10 de 12 preguntas.")).toBeTruthy()
    expect(resumeOptionsMock).toHaveBeenCalledWith("as1")
    fireEvent.click(screen.getByTestId("resume-confirm"))
    await waitFor(() => expect(grantResumeMock).toHaveBeenCalledWith("as1", { minutes: 3, sendEmail: true }))
    expect(await screen.findByTestId("resume-done")).toHaveTextContent("El enlace anterior dejó de funcionar.")
    await waitFor(() => expect(api.fetchAssessmentOptions).toHaveBeenCalledWith("app1"))
    await waitFor(() =>
      expect(screen.getByTestId("stage-resume-blocked")).toHaveTextContent("Reanudación concedida, esperando al candidato"),
    )
    expect(screen.queryByTestId("stage-allow-resume")).toBeNull()
  })

  // Spec docs/t2850-invitations.md · CA-2: selector Español / English, Español por defecto.
  it("CA2_SendDialogSendsSelectedLanguage", async () => {
    const both = prompt([row({}), row({ linkId: "l2", testTitle: "Prueba B", state: "pending", action: "resend", assignmentId: "a2" })])
    vi.mocked(api.fetchAssessmentOptions).mockResolvedValue(both)
    renderDialog(both)
    const select = screen.getByRole("combobox", { name: /idioma del correo/i }) as HTMLSelectElement
    expect(select.value).toBe("es")
    expect(screen.getByRole("option", { name: "Español" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "English" })).toBeInTheDocument()

    fireEvent.change(select, { target: { value: "en" } })
    fireEvent.click(screen.getByRole("button", { name: /^enviar$/i }))
    await waitFor(() => expect(api.sendStageAssessment).toHaveBeenCalledWith("app1", "l1", undefined, "en"))

    fireEvent.click(await screen.findByRole("button", { name: /^reenviar$/i }))
    await waitFor(() => expect(api.sendStageAssessment).toHaveBeenLastCalledWith("app1", "l2", undefined, "en"))
  })
})
