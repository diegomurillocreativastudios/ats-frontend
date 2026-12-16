import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { CandidateAssessmentsSection } from "@/components/rrhh/candidate-assessments/candidate-assessments-section"
import * as stageApi from "@/lib/api/recruiter-assessment-stage-send"
import * as historyApi from "@/lib/api/candidate-application-history"
import * as trackingApi from "@/lib/api/recruiter-assessments-tracking"
import * as authorizeApi from "@/lib/api/recruiter-assessment-authorize-retry"
import * as resultsApi from "@/lib/api/recruiter-assessments-results"
import esMessages from "@/messages/es.json"

/**
 * T2848 · sección Pruebas de la ficha del candidato.
 * Cada test nace de un CA de docs/t2848-candidate-assessments.md (§3, §9).
 */

vi.mock("@/lib/api/candidate-application-history", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/candidate-application-history")>()
  return { ...actual, getCandidateApplicationHistory: vi.fn() }
})
vi.mock("@/lib/api/recruiter-assessment-stage-send", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessment-stage-send")>()
  return {
    ...actual,
    fetchAssessmentOptions: vi.fn(),
    sendStageAssessment: vi.fn(),
    regenerateAssignmentAccessLink: vi.fn(),
  }
})
vi.mock("@/lib/api/recruiter-assessments-tracking", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessments-tracking")>()
  return { ...actual, cancelAssessmentAssignment: vi.fn(), retryAssessmentAssignment: vi.fn() }
})
vi.mock("@/lib/api/recruiter-assessment-authorize-retry", () => ({
  authorizeAssessmentRetry: vi.fn(),
}))
vi.mock("@/lib/api/recruiter-assessments-results", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/recruiter-assessments-results")>()
  return { ...actual, fetchAssignmentResult: vi.fn() }
})

const m = esMessages.RecruiterPortal.candidateAssessments

const app = (applicationId: string, vacancyTitle: string, appliedAt: string) =>
  ({ applicationId, vacancyTitle, appliedAt }) as unknown as historyApi.CandidateApplicationHistoryItem

const opt = (over: Record<string, unknown>) => ({
  linkId: "l1",
  testTitle: "Lógica",
  testType: "Technical",
  state: "not_sent",
  action: "send",
  autoAssigned: false,
  availableActions: [],
  ...over,
})

const prompt = (applicationId: string, options: unknown[]) =>
  stageApi.normalizeAssessmentPrompt({ applicationId, candidateName: "Ana", options }, applicationId)

const contractError = (status: number, code?: string) =>
  Object.assign(new Error("fail"), { status, body: code ? { code } : { message: "x" } })

function renderSection() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <CandidateAssessmentsSection candidateId="cand-1" />
    </NextIntlClientProvider>,
  )
}

/** Un solo historial con una postulación y una secuencia de respuestas de assessment-options. */
function setupSingle(...responses: unknown[][]) {
  vi.mocked(historyApi.getCandidateApplicationHistory).mockResolvedValue([
    app("app-1", "Vacante Uno", "2026-06-01T00:00:00Z"),
  ])
  const fetchMock = vi.mocked(stageApi.fetchAssessmentOptions)
  responses.forEach((options) => fetchMock.mockResolvedValueOnce(prompt("app-1", options)))
  fetchMock.mockResolvedValue(prompt("app-1", responses[responses.length - 1]))
}

const row = async (title: string) => screen.findByRole("listitem", { name: title })

function confirmDialog() {
  const dialog = screen.getByRole("dialog")
  return { dialog, confirm: within(dialog).getByRole("button", { name: /confirmar|enviar|reenviar|cancelar prueba|dar otro intento|copiar enlace/i }) }
}

let writeText: ReturnType<typeof vi.fn>

describe("CandidateAssessmentsSection (T2848)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(stageApi.fetchAssessmentOptions).mockReset()
    writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    })
  })

  it("CA1_RendersSectionGroupedByVacancy_NewestFirst", async () => {
    vi.mocked(historyApi.getCandidateApplicationHistory).mockResolvedValue([
      app("app-old", "Vacante Antigua", "2026-01-01T00:00:00Z"),
      app("app-new", "Vacante Nueva", "2026-06-01T00:00:00Z"),
    ])
    vi.mocked(stageApi.fetchAssessmentOptions).mockImplementation(async (id) =>
      id === "app-new"
        ? prompt("app-new", [
            opt({
              linkId: "l1",
              testTitle: "Lógica",
              testType: "Technical",
              state: "pending",
              action: "resend",
              assignmentId: "a1",
              expiresAtUtc: "2026-12-20T15:00:00Z",
              attemptsUsed: 1,
              allowedAttempts: 2,
            }),
            opt({ linkId: "l2", testTitle: "Personalidad", testType: "Psychometric" }),
          ])
        : prompt("app-old", [opt({ linkId: "l3", testTitle: "Inglés" })]),
    )

    renderSection()

    expect(await screen.findByRole("heading", { name: m.title })).toBeInTheDocument()
    await screen.findByText("Vacante Nueva")
    const vacancyHeadings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent)
    expect(vacancyHeadings).toEqual(["Vacante Nueva", "Vacante Antigua"])

    const logic = await row("Lógica")
    expect(within(logic).getByText(m.types.technical)).toBeInTheDocument()
    expect(within(logic).getByText(m.states.pending)).toBeInTheDocument()
    expect(within(logic).getByText("Intentos: 1 / 2")).toBeInTheDocument()
    expect(within(logic).getByText(/Fecha límite:/)).toBeInTheDocument()

    const personality = await row("Personalidad")
    expect(within(personality).getByText(m.types.psychometric)).toBeInTheDocument()
    expect(within(personality).getByText(m.states.not_sent)).toBeInTheDocument()
    expect(within(personality).queryByText(/Intentos:/)).not.toBeInTheDocument()
  })

  it("CA2_SkipsApplication_WhenOptionsReturn404", async () => {
    vi.mocked(historyApi.getCandidateApplicationHistory).mockResolvedValue([
      app("app-gone", "Vacante Borrada", "2026-07-01T00:00:00Z"),
      app("app-ok", "Vacante Visible", "2026-06-01T00:00:00Z"),
    ])
    vi.mocked(stageApi.fetchAssessmentOptions).mockImplementation(async (id) => {
      if (id === "app-gone") throw contractError(404)
      return prompt("app-ok", [opt({ testTitle: "Lógica" })])
    })

    renderSection()

    expect(await screen.findByText("Vacante Visible")).toBeInTheDocument()
    expect(await row("Lógica")).toBeInTheDocument()
    expect(screen.queryByText("Vacante Borrada")).not.toBeInTheDocument()
    expect(screen.queryByText(m.loadError)).not.toBeInTheDocument()
  })

  it("CA3_SendConfirms_ReloadsAsPending", async () => {
    setupSingle(
      [opt({ state: "not_sent", action: "send" })],
      [opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1 })],
    )
    vi.mocked(stageApi.sendStageAssessment).mockResolvedValue({
      action: "send", assignmentId: "a1", status: "pending", expiresAtUtc: null, accessToken: null, takeUrl: null,
    })

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.send }))
    const { dialog } = confirmDialog()
    expect(stageApi.sendStageAssessment).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole("button", { name: m.confirm.send.confirm }))

    await waitFor(() =>
      expect(stageApi.sendStageAssessment).toHaveBeenCalledWith("app-1", "l1", undefined, "es"),
    )
    await waitFor(() =>
      expect(within(screen.getByRole("listitem", { name: "Lógica" })).getByText(m.states.pending)).toBeInTheDocument(),
    )
    expect(screen.getByRole("status")).toHaveTextContent(m.notices.sent)
  })

  it("CA4_NoSendButton_ShowsTranslatedReason", async () => {
    setupSingle([opt({ state: "not_sent", action: "none", reason: "vacancy_closed" })])

    renderSection()
    const r = await row("Lógica")
    expect(within(r).queryByRole("button", { name: m.actions.send })).not.toBeInTheDocument()
    expect(within(r).getByText(m.reasons.vacancy_closed)).toBeInTheDocument()
  })

  it("CA5_ResendPendingWarnsOldLink", async () => {
    setupSingle([opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1 })])
    vi.mocked(stageApi.sendStageAssessment).mockResolvedValue({
      action: "resend", assignmentId: "a2", status: "pending", expiresAtUtc: null, accessToken: null, takeUrl: null,
    })

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.resend }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText(m.confirm.resend.body)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole("button", { name: m.confirm.resend.confirm }))

    await waitFor(() =>
      expect(stageApi.sendStageAssessment).toHaveBeenCalledWith("app-1", "l1", undefined, "es"),
    )
  })

  it("CA5_ResendExpiredRequiresDate_ShowsFieldError", async () => {
    setupSingle([
      opt({ state: "expired", action: "resend_with_expiry", assignmentId: "a1", attemptsUsed: 1, allowedAttempts: 2 }),
    ])
    vi.mocked(stageApi.sendStageAssessment).mockRejectedValue(contractError(400, "invalid_expires_at"))

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.resendWithExpiry }))
    const dialog = screen.getByRole("dialog")
    const confirm = within(dialog).getByRole("button", { name: m.confirm.resendWithExpiry.confirm })
    expect(confirm).toBeDisabled()

    const field = within(dialog).getByLabelText(m.confirm.resendWithExpiry.dateLabel)
    fireEvent.change(field, { target: { value: "2027-01-10T10:00" } })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)

    await waitFor(() =>
      expect(stageApi.sendStageAssessment).toHaveBeenCalledWith(
        "app-1",
        "l1",
        new Date("2027-01-10T10:00").toISOString(),
        "es",
      ),
    )
    expect(await within(dialog).findByText(m.errors.invalid_expires_at)).toBeInTheDocument()
    expect(field).toHaveAttribute("aria-invalid", "true")
  })

  it("CA6_CancelConfirms_ShowsCancelledDate", async () => {
    setupSingle(
      [opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1, availableActions: ["cancel"] })],
      [opt({ state: "not_sent", action: "send", assignmentId: "a1", cancelledAtUtc: "2026-12-01T15:00:00Z", availableActions: [] })],
    )
    vi.mocked(trackingApi.cancelAssessmentAssignment).mockResolvedValue({} as never)

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.cancel }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText(m.confirm.cancel.body)).toBeInTheDocument()
    expect(trackingApi.cancelAssessmentAssignment).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole("button", { name: m.confirm.cancel.confirm }))

    await waitFor(() => expect(trackingApi.cancelAssessmentAssignment).toHaveBeenCalledWith("a1"))
    const updated = await screen.findByRole("listitem", { name: "Lógica" })
    expect(await within(updated).findByText(/Cancelada el/)).toBeInTheDocument()
    expect(within(updated).getByRole("button", { name: m.actions.send })).toBeInTheDocument()
    expect(within(updated).queryByRole("button", { name: m.actions.cancel })).not.toBeInTheDocument()
  })

  it("CA7_RetryButtonOnlyWhenActionAvailable", async () => {
    setupSingle(
      [
        opt({ linkId: "l1", testTitle: "Lógica", state: "expired", action: "resend_with_expiry", assignmentId: "a1", attemptsUsed: 2, allowedAttempts: 2, availableActions: ["retry"] }),
        opt({ linkId: "l2", testTitle: "Inglés", state: "expired", action: "resend_with_expiry", assignmentId: "a2", attemptsUsed: 1, allowedAttempts: 2, availableActions: [] }),
      ],
      [
        opt({ linkId: "l1", testTitle: "Lógica", state: "expired", action: "resend_with_expiry", assignmentId: "a1", attemptsUsed: 2, allowedAttempts: 3, availableActions: [] }),
        opt({ linkId: "l2", testTitle: "Inglés", state: "expired", action: "resend_with_expiry", assignmentId: "a2", attemptsUsed: 1, allowedAttempts: 2, availableActions: [] }),
      ],
    )
    vi.mocked(trackingApi.retryAssessmentAssignment).mockResolvedValue({} as never)

    renderSection()
    const english = await row("Inglés")
    expect(within(english).queryByRole("button", { name: m.actions.retry })).not.toBeInTheDocument()

    const logic = await row("Lógica")
    fireEvent.click(within(logic).getByRole("button", { name: m.actions.retry }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.retry.confirm }))

    await waitFor(() => expect(trackingApi.retryAssessmentAssignment).toHaveBeenCalledWith("a1"))
    await waitFor(() =>
      expect(within(screen.getByRole("listitem", { name: "Lógica" })).getByText("Intentos: 2 / 3")).toBeInTheDocument(),
    )
  })

  it("CA8_AuthorizeRetryCallsEndpoint_KeepsAllowedAttempts", async () => {
    setupSingle([
      opt({ state: "in_progress", action: "resend", assignmentId: "a1", attemptsUsed: 1, allowedAttempts: 3, availableActions: ["authorize_retry"] }),
    ])
    vi.mocked(authorizeApi.authorizeAssessmentRetry).mockResolvedValue(undefined)

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.authorizeRetry }))

    await waitFor(() => expect(authorizeApi.authorizeAssessmentRetry).toHaveBeenCalledWith("a1"))
    expect(await screen.findByRole("status")).toHaveTextContent(m.notices.authorized)
    expect(within(screen.getByRole("listitem", { name: "Lógica" })).getByText("Intentos: 1 / 3")).toBeInTheDocument()
  })

  it("CA9_CopyLinkConfirms_CopiesTakeUrl", async () => {
    setupSingle([
      opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1, availableActions: ["copy_link"] }),
    ])
    vi.mocked(stageApi.regenerateAssignmentAccessLink).mockResolvedValue({
      assignmentId: "a1", takeUrl: "https://ats.test/take/tok",
    })

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.copyLink }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText(m.confirm.copyLink.body)).toBeInTheDocument()
    expect(stageApi.regenerateAssignmentAccessLink).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole("button", { name: m.confirm.copyLink.confirm }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://ats.test/take/tok"))
    expect(stageApi.regenerateAssignmentAccessLink).toHaveBeenCalledWith("a1")
    expect(await screen.findByRole("status")).toHaveTextContent(m.notices.copied)
  })

  it("CA9_NullTakeUrlShowsConfigError", async () => {
    setupSingle([
      opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1, availableActions: ["copy_link"] }),
    ])
    vi.mocked(stageApi.regenerateAssignmentAccessLink).mockResolvedValue({ assignmentId: "a1", takeUrl: null })

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.copyLink }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.copyLink.confirm }))

    expect(await screen.findByText(m.errors.takeUrlMissing)).toBeInTheDocument()
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByRole("textbox", { name: m.manualCopyLabel })).not.toBeInTheDocument()
  })

  it("CA9_ClipboardDenied_ShowsSelectableField", async () => {
    setupSingle([
      opt({ state: "in_progress", action: "resend", assignmentId: "a1", attemptsUsed: 1, allowedAttempts: 1, availableActions: ["copy_link"] }),
    ])
    vi.mocked(stageApi.regenerateAssignmentAccessLink).mockResolvedValue({
      assignmentId: "a1", takeUrl: "https://ats.test/take/tok2",
    })
    writeText.mockRejectedValue(new Error("denied"))

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.copyLink }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.copyLink.confirm }))

    const field = await screen.findByRole("textbox", { name: m.manualCopyLabel })
    expect(field).toHaveValue("https://ats.test/take/tok2")
    expect(field).toHaveAttribute("readonly")
  })

  it("CA10_ViewResultLinksToResultPageOfRow", async () => {
    setupSingle([
      opt({ linkId: "l1", testTitle: "Lógica", state: "completed", action: "none", reason: "already_completed", assignmentId: "a-row-1", attemptsUsed: 1, allowedAttempts: 1, availableActions: ["view_result"] }),
      opt({ linkId: "l2", testTitle: "Inglés", state: "completed", action: "none", reason: "already_completed", assignmentId: "a-row-2", attemptsUsed: 1, allowedAttempts: 1, availableActions: ["view_result"] }),
    ])

    renderSection()
    const english = await row("Inglés")
    const link = within(english).getByRole("link", { name: m.actions.viewResult })
    expect(link).toHaveAttribute("href", "/portal-pruebas/resultados/a-row-2")
  })

  it("CA11_ContractErrorKeepsRow_ReenablesButton", async () => {
    setupSingle([
      opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1, availableActions: ["cancel"] }),
    ])
    vi.mocked(trackingApi.cancelAssessmentAssignment)
      .mockRejectedValueOnce(contractError(400, "action_not_allowed"))
      .mockRejectedValueOnce(contractError(500, "action_not_allowed"))

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.cancel }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.cancel.confirm }))

    expect(await screen.findByText(m.errors.action_not_allowed)).toBeInTheDocument()
    const still = screen.getByRole("listitem", { name: "Lógica" })
    expect(within(still).getByText(m.states.pending)).toBeInTheDocument()
    const cancelBtn = within(still).getByRole("button", { name: m.actions.cancel })
    await waitFor(() => expect(cancelBtn).toBeEnabled())

    // 5xx: mensaje genérico aunque traiga code.
    fireEvent.click(cancelBtn)
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.cancel.confirm }))
    expect(await screen.findByText(m.errors.generic)).toBeInTheDocument()
  })

  it("CA11_DisablesButtonsWhileRequestInFlight", async () => {
    setupSingle([
      opt({ state: "pending", action: "resend", assignmentId: "a1", attemptsUsed: 0, allowedAttempts: 1, availableActions: ["cancel", "copy_link"] }),
    ])
    let resolveSend: (v: unknown) => void = () => {}
    vi.mocked(stageApi.sendStageAssessment).mockReturnValue(
      new Promise((res) => { resolveSend = res }) as never,
    )

    renderSection()
    const r = await row("Lógica")
    fireEvent.click(within(r).getByRole("button", { name: m.actions.resend }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: m.confirm.resend.confirm }))

    await waitFor(() => expect(stageApi.sendStageAssessment).toHaveBeenCalledTimes(1))
    const busy = screen.getByRole("listitem", { name: "Lógica" })
    await waitFor(() => {
      expect(within(busy).getByRole("button", { name: m.actions.resend })).toBeDisabled()
      expect(within(busy).getByRole("button", { name: m.actions.cancel })).toBeDisabled()
      expect(within(busy).getByRole("button", { name: m.actions.copyLink })).toBeDisabled()
    })
    resolveSend({ action: "resend", assignmentId: "a1", status: "pending", expiresAtUtc: null, accessToken: null, takeUrl: null })
    await waitFor(() =>
      expect(within(screen.getByRole("listitem", { name: "Lógica" })).getByRole("button", { name: m.actions.resend })).toBeEnabled(),
    )
  })

  it("CA12_EmptyState", async () => {
    vi.mocked(historyApi.getCandidateApplicationHistory).mockResolvedValue([
      app("app-1", "Vacante sin pruebas", "2026-06-01T00:00:00Z"),
    ])
    vi.mocked(stageApi.fetchAssessmentOptions).mockResolvedValue(null)

    renderSection()
    expect(await screen.findByText(m.empty)).toBeInTheDocument()
    expect(screen.queryByText("Vacante sin pruebas")).not.toBeInTheDocument()
  })

  it("CA13_LoadingSkeleton_AndRetryOnError", async () => {
    let rejectFirst: (e: unknown) => void = () => {}
    vi.mocked(historyApi.getCandidateApplicationHistory)
      .mockReturnValueOnce(new Promise((_, rej) => { rejectFirst = rej }))
      .mockResolvedValueOnce([app("app-1", "Vacante Uno", "2026-06-01T00:00:00Z")])
    vi.mocked(stageApi.fetchAssessmentOptions).mockResolvedValue(prompt("app-1", [opt({})]))

    renderSection()
    expect(screen.getByTestId("candidate-assessments-skeleton")).toBeInTheDocument()

    rejectFirst(contractError(500))
    expect(await screen.findByText(m.loadError)).toBeInTheDocument()
    expect(screen.queryByTestId("candidate-assessments-skeleton")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: m.retry }))
    expect(await row("Lógica")).toBeInTheDocument()
    expect(historyApi.getCandidateApplicationHistory).toHaveBeenCalledTimes(2)
  })

  // Spec docs/t2850-invitations.md · CA-2, CA-7 y CA-10 en la ficha (T2848).
  describe("T2850 invitaciones", () => {
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
    const inv = (over: Record<string, unknown>) => ({
      deliveryStatus: "sent",
      failureReason: null,
      lastSentAtUtc: hoursAgo(3),
      lastLinkIssuedAtUtc: hoursAgo(3),
      openedAtUtc: null,
      remindersSent: 0,
      ...over,
    })

    it("CA10_DeliveryBadgeInCandidateSection", async () => {
      setupSingle([
        opt({ linkId: "l1", testTitle: "Lógica", state: "pending", action: "resend", assignmentId: "a1", invitation: inv({ openedAtUtc: hoursAgo(2) }) }),
        opt({ linkId: "l2", testTitle: "Inglés", state: "pending", action: "resend", assignmentId: "a2", invitation: inv({ lastSentAtUtc: hoursAgo(5), lastLinkIssuedAtUtc: hoursAgo(1) }) }),
        opt({ linkId: "l3", testTitle: "Personalidad", invitation: null }),
      ])
      renderSection()

      const logic = await row("Lógica")
      expect(within(logic).getByText(m.states.pending)).toBeInTheDocument()
      expect(within(logic).getByTestId("invitation-delivery-badge")).toHaveTextContent(/^Abierta · hace 2 horas$/)
      expect(within(logic).getByTestId("invitation-delivery-badge").getAttribute("title")).toMatch(/Abierta:/)
      expect(within(await row("Inglés")).getByTestId("invitation-delivery-badge")).toHaveTextContent(/^Enlace copiado · hace 1 hora$/)
      expect(within(await row("Personalidad")).queryByTestId("invitation-delivery-badge")).toBeNull()
    })

    it("CA7_FailedShowsReasonAndResend", async () => {
      setupSingle([
        opt({ state: "pending", action: "resend", assignmentId: "a1", invitation: inv({ deliveryStatus: "failed", failureReason: "provider_error" }) }),
      ])
      renderSection()
      const r = await row("Lógica")
      expect(within(r).getByTestId("invitation-delivery-badge")).toHaveTextContent(/No se pudo enviar/)
      expect(within(r).getByText("El servicio de correo rechazó el envío")).toBeInTheDocument()
      expect(within(r).getByRole("button", { name: m.actions.resend })).toBeEnabled()
    })

    it("CA2_SendConfirmSendsSelectedLanguage", async () => {
      setupSingle([opt({ state: "not_sent", action: "send" })])
      vi.mocked(stageApi.sendStageAssessment).mockResolvedValue({
        action: "send", assignmentId: "a1", status: "pending", expiresAtUtc: null, accessToken: null, takeUrl: null,
      })
      renderSection()
      const r = await row("Lógica")
      fireEvent.click(within(r).getByRole("button", { name: m.actions.send }))
      const dialog = screen.getByRole("dialog")
      const select = within(dialog).getByRole("combobox", { name: /idioma del correo/i }) as HTMLSelectElement
      expect(select.value).toBe("es")
      fireEvent.change(select, { target: { value: "en" } })
      fireEvent.click(within(dialog).getByRole("button", { name: m.confirm.send.confirm }))
      await waitFor(() =>
        expect(stageApi.sendStageAssessment).toHaveBeenCalledWith("app-1", "l1", undefined, "en"),
      )
    })
  })
})
