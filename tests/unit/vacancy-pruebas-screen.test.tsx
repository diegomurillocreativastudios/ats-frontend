import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { VacancyPruebasScreen } from "@/components/pruebas/wizard/vacancy-pruebas-screen"
import * as api from "@/lib/api/recruiter-assessment-wizard"
import * as templates from "@/lib/api/recruiter-assessments-templates"
import { renderWithIntl } from "../helpers/render-with-intl"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/portal-rrhh/vacantes/v-1/pruebas",
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock("@/components/pruebas/evaluations/pruebas-evaluation-editor", () => ({
  PruebasEvaluationEditor: ({
    vacancyId,
    onPersisted,
  }: {
    vacancyId?: string
    onPersisted?: (notice: { published: boolean; linkId?: string }) => void
  }) => (
    <div role="dialog" aria-label="Editor de evaluación">
      <span data-testid="editor-vacancy-id">{vacancyId ?? ""}</span>
      <button type="button" onClick={() => onPersisted?.({ published: true, linkId: "link-1" })}>
        Crear y vincular
      </button>
      <button type="button" onClick={() => onPersisted?.({ published: false })}>
        Persistir borrador
      </button>
    </div>
  ),
}))

vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ open, message }: { open?: boolean; message?: string }) =>
    open ? <div role="status">{message}</div> : null,
}))

vi.mock("@/lib/api/recruiter-assessment-wizard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessment-wizard")>()
  return { ...actual, getVacancyAssessmentTab: vi.fn(), discardWizardDraft: vi.fn(), linkIpipAssessment: vi.fn() }
})

vi.mock("@/lib/api/recruiter-assessments-templates", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-templates")>()
  return { ...actual, listAssessmentTemplates: vi.fn() }
})

const mocked = vi.mocked(api)
const templatesMocked = vi.mocked(templates)

function catalogTemplate(id: string, title: string, catalogFormCode: string | null) {
  return {
    id,
    title,
    description: `${title} — descripción`,
    kind: "psychometric" as const,
    lifecycleStatus: "published" as const,
    draftVersion: 1,
    createdAt: "2026-11-01T00:00:00Z",
    ownerCompanyId: null,
    catalogFormCode,
  }
}

const TAB: api.VacancyAssessmentTab = {
  tests: [
    { testId: "t-1", title: "SQL para Ingeniero de Datos", type: "Technical", origin: "AiGenerated", status: "Published", versionNumber: 1, linkId: "l-1", linkActive: true, autoAssign: false, autoAssignStageId: null, effectiveAutoAssignStage: null },
    { testId: "t-2", title: "Mini-IPIP", type: "Psychometric", origin: "Catalog", status: "Published", versionNumber: 1, linkId: "l-2", linkActive: true, autoAssign: false, autoAssignStageId: null, effectiveAutoAssignStage: null },
    { testId: "t-3", title: "Prueba manual", type: "Technical", origin: "Manual", status: "Draft", versionNumber: 1, linkId: null, linkActive: false, autoAssign: false, autoAssignStageId: null, effectiveAutoAssignStage: null },
  ],
  drafts: [{ draftId: "d-1", name: "Ingeniero de Datos — Noviembre 2026", currentStep: 2, status: "InProgress", updatedAtUtc: "2026-11-26T10:00:00Z" }],
}

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("api"), { status, body })
}

beforeEach(() => {
  vi.clearAllMocks()
  mocked.getVacancyAssessmentTab.mockResolvedValue(structuredClone(TAB))
  templatesMocked.listAssessmentTemplates.mockResolvedValue({
    items: [
      catalogTemplate("tpl-resp", "Responsabilidad", "IPIP-CONSC"),
      catalogTemplate("tpl-soc", "Sociabilidad", "IPIP-EXTRA"),
      // Psychometric catalog template that is not an IPIP form: hidden.
      catalogTemplate("tpl-other", "Otra plantilla", null),
    ],
    page: 1,
    pageSize: 50,
    totalCount: 3,
  })
})

describe("VacancyPruebasScreen (ATS-PR-003 FE)", () => {
  it("CAF2_ListsTestsOfEveryOriginAndDraftsWithActions", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    expect(await screen.findByText("SQL para Ingeniero de Datos")).toBeInTheDocument()
    expect(screen.getByText("Mini-IPIP")).toBeInTheDocument()
    expect(screen.getByText("Prueba manual")).toBeInTheDocument()
    expect(screen.getByText(/generada con ia/i)).toBeInTheDocument()
    expect(screen.getByText(/catálogo ipip/i)).toBeInTheDocument()

    const draftRow = screen.getByText("Ingeniero de Datos — Noviembre 2026").closest("li")!
    expect(within(draftRow).getByText(/paso 2 de 6/i)).toBeInTheDocument()
    expect(within(draftRow).getByRole("link", { name: /continuar/i })).toHaveAttribute(
      "href",
      "/portal-rrhh/vacantes/v-1/pruebas/nueva?draft=d-1",
    )
  })

  it("NAV_LinksOutCarryThisTabAsReturnTo", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)
    await screen.findByText("SQL para Ingeniero de Datos")

    const back = "/portal-rrhh/vacantes/v-1/pruebas"
    const dashboard = new URL(
      screen.getByRole("link", { name: /evaluación de candidatos/i }).getAttribute("href")!,
      "http://x",
    )
    expect(dashboard.pathname).toBe("/portal-rrhh/pruebas")
    expect(dashboard.searchParams.get("returnTo")).toBe(back)

    const view = new URL(
      screen.getAllByRole("link", { name: /^ver:/i })[0]!.getAttribute("href")!,
      "http://x",
    )
    expect(view.pathname).toMatch(/^\/portal-pruebas\/evaluaciones\//)
    expect(view.searchParams.get("returnTo")).toBe(back)
  })

  it("CAF2_ConfirmedDraftShowsStep4WithoutDiscard", async () => {
    mocked.getVacancyAssessmentTab.mockResolvedValue({
      tests: [],
      drafts: [
        { draftId: "d-in-progress", name: "Borrador en progreso", currentStep: 2, status: "InProgress", updatedAtUtc: "2026-11-26T10:00:00Z" },
        { draftId: "d-confirmed", name: "Borrador confirmado", currentStep: 3, status: "Confirmed", updatedAtUtc: "2026-11-26T10:05:00Z" },
      ],
    })
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    const confirmedRow = (await screen.findByText("Borrador confirmado")).closest("li")!
    expect(within(confirmedRow).getByText(/paso 5 de 6/i)).toBeInTheDocument()
    expect(within(confirmedRow).getByRole("link", { name: /continuar/i })).toBeInTheDocument()
    expect(within(confirmedRow).queryByRole("button", { name: /descartar/i })).not.toBeInTheDocument()

    const inProgressRow = screen.getByText("Borrador en progreso").closest("li")!
    expect(within(inProgressRow).getByRole("button", { name: /descartar/i })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: /evaluaciones/i })).not.toBeInTheDocument()
  })

  it("CAF2_DiscardAsksAndRemovesDraft", async () => {
    mocked.discardWizardDraft.mockResolvedValue(undefined)
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /descartar/i }))
    fireEvent.click(await screen.findByRole("button", { name: /sí, descartar/i }))

    await waitFor(() => expect(mocked.discardWizardDraft).toHaveBeenCalledWith("d-1"))
  })

  it("CAF2_EmptyStateOffersNewAiEvaluation", async () => {
    mocked.getVacancyAssessmentTab.mockResolvedValue({ tests: [], drafts: [] })
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    expect(await screen.findByText(/esta vacante aún no tiene pruebas/i)).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /nueva evaluación con ia/i }).length).toBeGreaterThan(0)
  })

  it("R3_AiActionHiddenWhenFlagOff_ManualAndIpipStayVisible", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled={false} />)

    await screen.findByText("SQL para Ingeniero de Datos")
    expect(screen.queryByRole("link", { name: /nueva evaluación con ia/i })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /crear manualmente/i })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /agregar psicométrica/i })).toBeInTheDocument()
  })

  it("hides IPIP create in English and keeps it in Spanish", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />, { locale: "en" })
    await screen.findByText("SQL para Ingeniero de Datos")
    expect(screen.getByText("Mini-IPIP")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /add psychometric/i })).not.toBeInTheDocument()

    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />, { locale: "es" })
    await screen.findByText("SQL para Ingeniero de Datos")
    expect(screen.getByRole("button", { name: /agregar psicométrica/i })).toBeInTheDocument()
  })

  it("R1_CreateManuallyOpensTheExistingEditor", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /crear manualmente/i }))

    expect(await screen.findByRole("dialog", { name: /editor de evaluación/i })).toBeInTheDocument()
    expect(screen.getByTestId("editor-vacancy-id")).toHaveTextContent("v-1")
  })

  it("R1_ManualCreateAnnouncesLinkedAndRefreshes", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /crear manualmente/i }))
    fireEvent.click(await screen.findByRole("button", { name: "Crear y vincular" }))

    expect(await screen.findByRole("status")).toHaveTextContent("Evaluación creada y vinculada a la vacante.")
    await waitFor(() => expect(mocked.getVacancyAssessmentTab).toHaveBeenCalledTimes(2))
  })

  it("R1_ManualCreateWithoutLinkKeepsDraftNotice", async () => {
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /crear manualmente/i }))
    fireEvent.click(await screen.findByRole("button", { name: "Persistir borrador" }))

    expect(await screen.findByRole("status")).toHaveTextContent(/^Evaluación creada\.$/)
  })

  it("T2857_ListsOnlyIpipCatalogFormsAndLinksByCatalogTemplateId", async () => {
    mocked.linkIpipAssessment.mockResolvedValue({ testId: "t-9", vacancyLinkId: "l-9" })
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /agregar psicométrica/i }))
    expect(await screen.findByRole("radio", { name: /sociabilidad/i })).toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: /otra plantilla/i })).not.toBeInTheDocument()
    expect(templatesMocked.listAssessmentTemplates).toHaveBeenCalledWith(
      expect.objectContaining({ ownerScope: "catalog", type: "psychometric" }),
    )

    fireEvent.click(screen.getByRole("radio", { name: /responsabilidad/i }))
    fireEvent.click(screen.getByRole("button", { name: /vincular a la vacante/i }))

    await waitFor(() => expect(mocked.linkIpipAssessment).toHaveBeenCalledWith("v-1", "tpl-resp"))
    await waitFor(() => expect(mocked.getVacancyAssessmentTab).toHaveBeenCalledTimes(2))
  })

  it("CAF9_IpipUnavailableExplainsAndDisablesTheAction", async () => {
    mocked.linkIpipAssessment.mockRejectedValue(apiError(409, { code: "ipip_unavailable" }))
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /agregar psicométrica/i }))
    fireEvent.click(await screen.findByRole("radio", { name: /responsabilidad/i }))
    fireEvent.click(screen.getByRole("button", { name: /vincular a la vacante/i }))

    expect(await screen.findByText(/las pruebas psicométricas aún no se pueden vincular/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /vincular a la vacante/i })).toBeDisabled()
  })

  it("CAF9_AlreadyLinkedInstrumentIsReported", async () => {
    mocked.linkIpipAssessment.mockRejectedValue(apiError(409, { code: "ipip_already_linked" }))
    renderWithIntl(<VacancyPruebasScreen vacancyId="v-1" aiEnabled />)

    fireEvent.click(await screen.findByRole("button", { name: /agregar psicométrica/i }))
    fireEvent.click(await screen.findByRole("radio", { name: /responsabilidad/i }))
    fireEvent.click(screen.getByRole("button", { name: /vincular a la vacante/i }))

    expect(await screen.findByText(/esa prueba ya está vinculada a esta vacante/i)).toBeInTheDocument()
  })
})
