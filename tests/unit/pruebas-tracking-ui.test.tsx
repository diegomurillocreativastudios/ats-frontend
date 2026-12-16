import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasTrackingScreen } from "@/components/pruebas/tracking/pruebas-tracking-screen"
import type { AssessmentTrackingAssignment } from "@/lib/api/recruiter-assessments-tracking"
import { getEvaluationFollowUpPreview } from "@/lib/recruiter/evaluation-follow-up"
import esMessages from "@/messages/es.json"
import { waitForDialogClosed } from "@/tests/helpers/wait-for-dialog-closed"

const listMock = vi.fn()
const remindMock = vi.fn()
const cancelMock = vi.fn()
const extendMock = vi.fn()
const retryMock = vi.fn()
const followUpMock = vi.fn()
const resumeOptionsMock = vi.fn()
const grantResumeMock = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-tracking", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-tracking")
  >("@/lib/api/recruiter-assessments-tracking")
  return {
    ...actual,
    listAllAssessmentTrackingAssignments: (...args: unknown[]) =>
      listMock(...args),
    remindAssessmentAssignment: (...args: unknown[]) => remindMock(...args),
    cancelAssessmentAssignment: (...args: unknown[]) => cancelMock(...args),
    extendAssessmentAssignment: (...args: unknown[]) => extendMock(...args),
    retryAssessmentAssignment: (...args: unknown[]) => retryMock(...args),
    getAssessmentResumeOptions: (...args: unknown[]) => resumeOptionsMock(...args),
    grantAssessmentResume: (...args: unknown[]) => grantResumeMock(...args),
  }
})

vi.mock("@/lib/api/recruiter-assessment-follow-up", () => ({
  fetchAssessmentFollowUp: (...args: unknown[]) => followUpMock(...args),
}))

const IDS = {
  carlos: "asg-carlos-expired",
  elena: "asg-elena-pending",
  maria: "asg-maria-dup",
  ana: "asg-ana-in-progress",
  diego: "asg-diego-pending-review",
}

function baseRow(
  overrides: Partial<AssessmentTrackingAssignment> &
    Pick<AssessmentTrackingAssignment, "id" | "status" | "candidateName">,
): AssessmentTrackingAssignment {
  return {
    applicationId: `app-${overrides.id}`,
    vacancyId: "vac-1",
    vacancyTitle: "Analista QA",
    candidateProfileId: `cand-${overrides.id}`,
    candidateEmail: `${overrides.id}@example.com`,
    testVersionId: "ver-1",
    testTitle: "Razonamiento lógico",
    versionNumber: 1,
    assignedAt: "2026-10-01T12:00:00.000Z",
    expiresAt: "2026-10-20T12:00:00.000Z",
    allowedAttempts: 1,
    attemptsUsed: 0,
    gradingStatus: null,
    applicationClosed: false,
    lastAttemptTimedOut: false,
    integrityLevel: null,
    events: [],
    ...overrides,
  }
}

function seedAssignments(): AssessmentTrackingAssignment[] {
  return [
    baseRow({
      id: IDS.carlos,
      candidateName: "Carlos Pérez",
      status: "expired",
      attemptsUsed: 1,
      allowedAttempts: 1,
    }),
    baseRow({
      id: IDS.elena,
      candidateName: "Elena Soto",
      status: "pending",
      applicationClosed: true,
    }),
    baseRow({
      id: IDS.maria,
      candidateName: "María López",
      status: "pending",
    }),
    baseRow({
      id: IDS.ana,
      candidateName: "Ana Ruiz",
      status: "in_progress",
    }),
    baseRow({
      id: IDS.diego,
      candidateName: "Diego Mora",
      status: "completed",
      gradingStatus: "pending_review",
    }),
    baseRow({
      id: "asg-sofia-pending",
      candidateName: "Sofía Ruiz",
      status: "pending",
    }),
    baseRow({
      id: "asg-lucia-completed",
      candidateName: "Lucía Vega",
      status: "completed",
      gradingStatus: "reviewed",
    }),
  ]
}

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

async function openAssignment(assignmentId: string) {
  await waitFor(() => {
    expect(
      screen.getAllByTestId(`tracking-open-${assignmentId}`).length,
    ).toBeGreaterThan(0)
  })
  fireEvent.click(screen.getAllByTestId(`tracking-open-${assignmentId}`)[0]!)
  await waitFor(() => {
    expect(screen.getByTestId("tracking-detail")).toBeInTheDocument()
  })
}

beforeEach(() => {
  listMock.mockReset()
  remindMock.mockReset()
  cancelMock.mockReset()
  extendMock.mockReset()
  retryMock.mockReset()
  followUpMock.mockReset()
  resumeOptionsMock.mockReset()
  grantResumeMock.mockReset()
  listMock.mockResolvedValue(seedAssignments())
  followUpMock.mockImplementation(async (applicationId: string) =>
    getEvaluationFollowUpPreview(applicationId, "completed"),
  )
  remindMock.mockImplementation(async (id: string) =>
    baseRow({ id, candidateName: "María López", status: "pending" }),
  )
  cancelMock.mockImplementation(async (id: string) =>
    baseRow({ id, candidateName: "Ana Ruiz", status: "cancelled" }),
  )
  retryMock.mockImplementation(async (id: string) =>
    baseRow({
      id,
      candidateName: "Carlos Pérez",
      status: "pending",
      allowedAttempts: 2,
      attemptsUsed: 1,
    }),
  )
})

describe("PruebasTrackingScreen UI", () => {
  it("lists assignments and shows Carlos retry action", async () => {
    renderWithIntl(<PruebasTrackingScreen />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Seguimiento" }),
      ).toBeInTheDocument()
    })

    expect(screen.getAllByTestId("tracking-row").length).toBe(7)

    await openAssignment(IDS.carlos)
    expect(screen.getByTestId("tracking-action-retry")).toBeInTheDocument()
    expect(screen.queryByTestId("tracking-action-cancel")).not.toBeInTheDocument()
  })

  it("lets Elena cancel but not remind when application is closed", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.elena)

    expect(screen.getByTestId("tracking-application-closed")).toBeInTheDocument()
    expect(screen.getByTestId("tracking-action-cancel")).toBeInTheDocument()
    expect(screen.queryByTestId("tracking-action-remind")).not.toBeInTheDocument()
    expect(screen.queryByTestId("tracking-action-extend")).not.toBeInTheDocument()
  })

  it("records a reminder toast from the real API", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.maria)

    fireEvent.click(screen.getByTestId("tracking-action-remind"))

    await waitFor(() => {
      expect(screen.getByText(/Recordatorio enviado/i)).toBeInTheDocument()
    })
    expect(remindMock).toHaveBeenCalledWith(IDS.maria)
    expect(listMock.mock.calls.length).toBeGreaterThan(1)
  })

  it("cancels with confirmation and relists", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.ana)

    fireEvent.click(screen.getByTestId("tracking-action-cancel"))

    const dialog = await screen.findByRole("dialog", {
      name: "Cancelar asignación",
    })
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Cancelar asignación" }),
    )

    await waitFor(() => {
      expect(screen.getByText(/Asignación cancelada\./i)).toBeInTheDocument()
    })
    expect(cancelMock).toHaveBeenCalledWith(IDS.ana)
    await waitForDialogClosed("Cancelar asignación")
  })

  it("links Diego pending review to the manual review detail", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.diego)

    const reviewLink = screen.getByTestId("tracking-open-review")
    expect(reviewLink).toHaveAttribute(
      "href",
      `/portal-pruebas/revision/${IDS.diego}`,
    )
    expect(screen.queryByTestId("tracking-open-result")).not.toBeInTheDocument()
  })

  it("shows assessment results in the tracking modal results tab", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.diego)

    const dialog = screen.getByRole("dialog")
    fireEvent.click(within(dialog).getByRole("tab", { name: "Resultados" }))

    await waitFor(() => {
      expect(
        within(dialog).getByTestId("tracking-results-panel"),
      ).toBeInTheDocument()
    })
    expect(
      await within(dialog).findByTestId("assessment-follow-up-score"),
    ).toHaveTextContent("Puntaje 51 / 100")
    expect(
      within(dialog).getByTestId("assessment-follow-up-questions"),
    ).toBeInTheDocument()
    expect(followUpMock).toHaveBeenCalledWith(`app-${IDS.diego}`)

    fireEvent.click(
      within(dialog).getByRole("tab", { name: "Línea de tiempo" }),
    )
    expect(
      within(dialog).queryByTestId("tracking-results-panel"),
    ).not.toBeInTheDocument()
  })

  it("authorizes retry for Carlos and shows success toast", async () => {
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment(IDS.carlos)

    fireEvent.click(screen.getByTestId("tracking-action-retry"))

    await waitFor(() => {
      expect(screen.getByText(/Reintento autorizado\./i)).toBeInTheDocument()
    })
    expect(retryMock).toHaveBeenCalledWith(IDS.carlos)
    expect(listMock.mock.calls.length).toBeGreaterThan(1)
  })

  it("T2799: muestra el chip de integridad solo cuando hay nivel", async () => {
    listMock.mockResolvedValue([
      baseRow({ id: "asg-a", candidateName: "Ana Ruiz", status: "completed", gradingStatus: "reviewed", integrityLevel: "high" }),
      baseRow({ id: "asg-b", candidateName: "Beto Sol", status: "pending", integrityLevel: null }),
    ])
    renderWithIntl(<PruebasTrackingScreen />)
    await waitFor(() => expect(screen.getAllByTestId("tracking-row").length).toBe(2))
    const chips = screen.getAllByTestId("integrity-chip")
    expect(chips.length).toBeGreaterThan(0)
    expect(chips.every((chip) => chip.getAttribute("data-level") === "high")).toBe(true)
    expect(chips[0]).toHaveTextContent("Riesgo alto")
  })

  it("T2799: 'Permitir retomar' solo aparece con lastAttemptTimedOut", async () => {
    listMock.mockResolvedValue([
      baseRow({ id: "asg-cut", candidateName: "Carla Cut", status: "completed", gradingStatus: "reviewed", lastAttemptTimedOut: true }),
      baseRow({ id: "asg-ok", candidateName: "Omar Ok", status: "pending" }),
    ])
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment("asg-ok")
    expect(screen.queryByTestId("tracking-action-resume")).not.toBeInTheDocument()
  })

  it("T2799: el diálogo propone minutos, copia el enlace y avisa del enlace anterior", async () => {
    listMock.mockResolvedValue([
      baseRow({ id: "asg-cut", candidateName: "Carla Cut", status: "completed", gradingStatus: "reviewed", lastAttemptTimedOut: true }),
    ])
    resumeOptionsMock.mockResolvedValue({
      canResume: true, reason: null, pendingQuestions: 4, totalQuestions: 10,
      durationMinutes: 60, suggestedMinutes: 24, maxMinutes: 60,
    })
    grantResumeMock.mockResolvedValue({
      takeUrl: "https://app.test/assessments/take/new-token", accessToken: "new-token",
      minutes: 24, pendingQuestions: 4, expiresAtUtc: null, emailRequested: true,
    })
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment("asg-cut")
    fireEvent.click(screen.getByTestId("tracking-action-resume"))

    expect(await screen.findByText("Le faltaron 4 de 10 preguntas.")).toBeInTheDocument()
    expect(screen.getByText(/Recomendado: 24 min \(proporcional a los 60 min de la prueba\)/)).toBeInTheDocument()
    expect(screen.getByTestId("resume-minutes")).toHaveValue(24)
    expect(screen.getByTestId("resume-send-email")).toBeChecked()

    fireEvent.click(screen.getByTestId("resume-confirm"))
    await waitFor(() => expect(grantResumeMock).toHaveBeenCalledWith("asg-cut", { minutes: 24, sendEmail: true }))
    expect(await screen.findByTestId("resume-done")).toHaveTextContent("El enlace anterior dejó de funcionar.")
    expect(screen.getByDisplayValue("https://app.test/assessments/take/new-token")).toBeInTheDocument()
  })

  it("T2799: con canResume=false deshabilita y muestra el motivo", async () => {
    listMock.mockResolvedValue([
      baseRow({ id: "asg-cut", candidateName: "Carla Cut", status: "completed", gradingStatus: "reviewed", lastAttemptTimedOut: true }),
    ])
    resumeOptionsMock.mockResolvedValue({
      canResume: false, reason: "resume_limit_reached", pendingQuestions: 2, totalQuestions: 10,
      durationMinutes: 60, suggestedMinutes: 12, maxMinutes: 60,
    })
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment("asg-cut")
    fireEvent.click(screen.getByTestId("tracking-action-resume"))
    expect(await screen.findByTestId("resume-blocked")).toHaveTextContent("Ya se usó la reanudación permitida")
    expect(screen.getByTestId("resume-confirm")).toBeDisabled()
  })

  it("T2799: ante 409 resume_not_allowed vuelve a pedir las opciones y muestra el motivo", async () => {
    listMock.mockResolvedValue([
      baseRow({ id: "asg-cut", candidateName: "Carla Cut", status: "completed", gradingStatus: "reviewed", lastAttemptTimedOut: true }),
    ])
    resumeOptionsMock
      .mockResolvedValueOnce({ canResume: true, reason: null, pendingQuestions: 2, totalQuestions: 10, durationMinutes: 60, suggestedMinutes: 12, maxMinutes: 60 })
      .mockResolvedValueOnce({ canResume: false, reason: "resume_pending", pendingQuestions: 2, totalQuestions: 10, durationMinutes: 60, suggestedMinutes: 12, maxMinutes: 60 })
    grantResumeMock.mockRejectedValue(Object.assign(new Error("x"), { status: 409, body: { code: "resume_not_allowed", message: "x" } }))
    renderWithIntl(<PruebasTrackingScreen />)
    await openAssignment("asg-cut")
    fireEvent.click(screen.getByTestId("tracking-action-resume"))
    fireEvent.click(await screen.findByTestId("resume-confirm"))
    expect(await screen.findByTestId("resume-blocked")).toHaveTextContent("Ya tiene una reanudación pendiente")
    expect(resumeOptionsMock).toHaveBeenCalledTimes(2)
  })

  // Spec docs/t2850-invitations.md · CA-10 y CA-7: badge de entrega junto al estado.
  describe("T2850 invitation delivery badge", () => {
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
    const withInvitation = (id: string, name: string, invitation: unknown) =>
      ({ ...baseRow({ id, candidateName: name, status: "pending" }), invitation }) as AssessmentTrackingAssignment

    function badgeOf(id: string) {
      const row = screen.getAllByTestId("tracking-row").find((r) => r.dataset.assignmentId === id)!
      return within(row).queryByTestId("invitation-delivery-badge")
    }

    it("CA10_DeliveryBadgeTextPerStatus", async () => {
      listMock.mockResolvedValue([
        withInvitation("a-sent", "Uno Enviada", inv({})),
        withInvitation("a-opened", "Dos Abierta", inv({ openedAtUtc: hoursAgo(2) })),
        withInvitation("a-copied", "Tres Copiado", inv({ lastSentAtUtc: hoursAgo(5), lastLinkIssuedAtUtc: hoursAgo(1) })),
        withInvitation("a-failed", "Cuatro Fallida", inv({ deliveryStatus: "failed", failureReason: "provider_error" })),
        withInvitation("a-skipped", "Cinco Omitida", inv({ deliveryStatus: "skipped", failureReason: "email_missing", lastSentAtUtc: null })),
        baseRow({ id: "a-none", candidateName: "Seis Sin", status: "pending" }),
      ])
      renderWithIntl(<PruebasTrackingScreen />)
      await waitFor(() => expect(screen.getAllByTestId("tracking-row").length).toBe(6))

      // El badge va junto al estado actual, no lo reemplaza.
      const sentRow = screen.getAllByTestId("tracking-row").find((r) => r.dataset.assignmentId === "a-sent")!
      expect(within(sentRow).getByTestId("tracking-status-badge")).toBeInTheDocument()

      expect(badgeOf("a-sent")).toHaveTextContent(/^Enviada · hace 3 horas$/)
      expect(badgeOf("a-opened")).toHaveTextContent(/^Abierta · hace 2 horas$/)
      expect(badgeOf("a-copied")).toHaveTextContent(/^Enlace copiado · hace 1 hora$/)
      expect(badgeOf("a-failed")).toHaveTextContent(/^No se pudo enviar · hace 3 horas$/)
      expect(badgeOf("a-skipped")).toHaveTextContent(/^Omitido · hace 3 horas$/)
      expect(badgeOf("a-none")).toBeNull()

      // Tooltip con fechas y motivo.
      expect(badgeOf("a-opened")!.getAttribute("title")).toMatch(/^Enviada: .+\nEnlace generado: .+\nAbierta: .+/)
      expect(badgeOf("a-skipped")!.getAttribute("title")).toMatch(/Motivo: El candidato no tiene correo registrado/)
    })

    it("CA7_FailedShowsReasonAndResend", async () => {
      listMock.mockResolvedValue([
        withInvitation("a-failed", "Cuatro Fallida", inv({ deliveryStatus: "failed", failureReason: "provider_error" })),
        withInvitation("a-odd", "Siete Rara", inv({ deliveryStatus: "failed", failureReason: "smtp 550 mailbox full" })),
      ])
      renderWithIntl(<PruebasTrackingScreen />)
      await waitFor(() => expect(screen.getAllByTestId("tracking-row").length).toBe(2))

      const failedRow = screen.getAllByTestId("tracking-row").find((r) => r.dataset.assignmentId === "a-failed")!
      expect(within(failedRow).getByText("No se pudo enviar", { exact: false })).toBeInTheDocument()
      expect(within(failedRow).getByText("El servicio de correo rechazó el envío")).toBeInTheDocument()
      // Un código desconocido nunca muestra texto crudo del proveedor.
      const oddRow = screen.getAllByTestId("tracking-row").find((r) => r.dataset.assignmentId === "a-odd")!
      expect(within(oddRow).getByText("No se pudo enviar el correo")).toBeInTheDocument()
      expect(screen.queryByText(/mailbox full/)).toBeNull()

      // La asignación no se bloquea: el detalle sigue ofreciendo volver a contactar al candidato.
      await openAssignment("a-failed")
      expect(within(screen.getByTestId("tracking-detail")).getByTestId("invitation-delivery-badge")).toHaveTextContent(/No se pudo enviar/)
      expect(screen.getByTestId("tracking-action-remind")).toBeInTheDocument()
    })
  })
})
