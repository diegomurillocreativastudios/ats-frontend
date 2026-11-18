import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"

const { fetchRecruiterVacancyByPathSegmentMock } = vi.hoisted(() => ({
  fetchRecruiterVacancyByPathSegmentMock: vi.fn(),
}))

vi.mock("@/lib/api/recruiter-vacancy-by-path", () => ({
  fetchRecruiterVacancyByPathSegment: (...args: unknown[]) =>
    fetchRecruiterVacancyByPathSegmentMock(...args),
}))

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(async () => ({ data: [] })),
    getWithHeaders: vi.fn(async () => ({ data: [], headers: {} })),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

vi.mock("@/lib/api/admin-vacancy-catalogs", () => ({
  listAdminVacancyCatalog: vi.fn(async () => []),
}))

vi.mock("@/lib/api/data-protection-laws", () => ({
  listRecruiterDataProtectionLaws: vi.fn(async () => []),
}))

vi.mock("@/lib/api/recruiter-companies", () => ({
  listCompanyApplicantStatuses: vi.fn(async () => []),
  listRecruiterCompanies: vi.fn(async () => []),
  listRecruiterStages: vi.fn(async () => []),
  resolveVacancyCompanyId: () => "",
  adminStagesCatalogHref: () => "/portal-admin/vacantes/etapas",
}))

vi.mock("@/lib/api/recruiter-interviews", () => ({
  getInterviewsByVacancy: vi.fn(async () => []),
}))

vi.mock("@/lib/api/recruiter-assessments-assignments", () => ({
  listAssignmentsByVacancy: vi.fn(async () => []),
}))

vi.mock("@/components/rrhh/RRHHSidebar", () => ({
  default: () => null,
}))

vi.mock("@/components/rrhh/RRHHTopbar", () => ({
  default: () => null,
}))

vi.mock("@/components/rrhh/rrhh-portal-shell", () => ({
  RrhhPortalShell: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}))

vi.mock("@/components/rrhh/RematchButton", () => ({
  default: () => null,
}))

vi.mock("@/components/rrhh/VacancyLocationFields", () => ({
  VacancyLocationFields: () => null,
}))

vi.mock("@/components/shared/VacancyLocationLabel", () => ({
  VacancyLocationLabel: () => <span>San Salvador</span>,
}))

vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ open, message }: { open?: boolean; message?: string }) =>
    open ? <div role="status">{message}</div> : null,
}))

vi.mock("@/components/pruebas/evaluations/pruebas-evaluation-editor", () => ({
  PruebasEvaluationEditor: ({
    vacancyId,
    onRequestClose,
    onPersisted,
  }: {
    vacancyId?: string
    onRequestClose?: () => void
    onPersisted?: (notice: {
      published: boolean
      linkId?: string
      testVersionId?: string
    }) => void
  }) => (
    <div role="dialog" aria-label="Nueva evaluación">
      <span data-testid="editor-vacancy-id">{vacancyId ?? ""}</span>
      <button type="button" onClick={onRequestClose}>
        Cerrar
      </button>
      <button
        type="button"
        onClick={() =>
          onPersisted?.({
            published: true,
            linkId: "link-1",
            testVersionId: "ver-1",
          })
        }
      >
        Crear y vincular
      </button>
      <button type="button" onClick={() => onPersisted?.({ published: false })}>
        Persistir borrador
      </button>
    </div>
  ),
}))

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "vac-99" }),
  usePathname: () => "/portal-rrhh/vacantes/vac-99",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

import VacanteDetallePage from "@/app/portal-rrhh/vacantes/[id]/page"

const MIN_VACANCY = {
  id: "vac-99",
  title: "Desarrollador",
  isActive: true,
  isVacancyDone: false,
  status: "activa",
}

describe("VacanteDetallePage create evaluation", () => {
  beforeEach(() => {
    fetchRecruiterVacancyByPathSegmentMock.mockReset()
    fetchRecruiterVacancyByPathSegmentMock.mockResolvedValue({
      id: "vac-99",
      publicSlug: null,
      vacancy: MIN_VACANCY,
    })
  })

  it("abre el modal Nueva evaluación al hacer click en Crear evaluación", async () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <VacanteDetallePage />
      </NextIntlClientProvider>,
    )

    const createButtons = await waitFor(() => {
      const buttons = screen.getAllByRole("button", {
        name: "Crear una evaluación técnica para esta vacante",
      })
      expect(buttons.length).toBeGreaterThan(0)
      return buttons
    })

    fireEvent.click(createButtons[0]!)

    expect(
      await screen.findByRole("dialog", { name: "Nueva evaluación" }),
    ).toBeInTheDocument()
  })

  it("pasa el id de la vacante al editor para crear y vincular", async () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <VacanteDetallePage />
      </NextIntlClientProvider>,
    )

    const createButtons = await waitFor(() => {
      const buttons = screen.getAllByRole("button", {
        name: "Crear una evaluación técnica para esta vacante",
      })
      expect(buttons.length).toBeGreaterThan(0)
      return buttons
    })

    fireEvent.click(createButtons[0]!)

    expect(await screen.findByTestId("editor-vacancy-id")).toHaveTextContent(
      "vac-99",
    )
  })

  it("avisa que la evaluación quedó vinculada cuando vuelve un linkId", async () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <VacanteDetallePage />
      </NextIntlClientProvider>,
    )

    const createButtons = await waitFor(() => {
      const buttons = screen.getAllByRole("button", {
        name: "Crear una evaluación técnica para esta vacante",
      })
      expect(buttons.length).toBeGreaterThan(0)
      return buttons
    })

    fireEvent.click(createButtons[0]!)
    fireEvent.click(
      await screen.findByRole("button", { name: "Crear y vincular" }),
    )

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Evaluación creada y vinculada a la vacante.",
    )
  })

  it("mantiene el aviso de borrador cuando no hubo vínculo", async () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <VacanteDetallePage />
      </NextIntlClientProvider>,
    )

    const createButtons = await waitFor(() => {
      const buttons = screen.getAllByRole("button", {
        name: "Crear una evaluación técnica para esta vacante",
      })
      expect(buttons.length).toBeGreaterThan(0)
      return buttons
    })

    fireEvent.click(createButtons[0]!)
    fireEvent.click(
      await screen.findByRole("button", { name: "Persistir borrador" }),
    )

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Evaluación creada.",
    )
  })
})
