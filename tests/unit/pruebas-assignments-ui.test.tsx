import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasAssignmentsScreen } from "@/components/pruebas/assignments/pruebas-assignments-screen"
import esMessages from "@/messages/es.json"
import { waitForDialogClosed } from "@/tests/helpers/wait-for-dialog-closed"

const searchParamsGet = vi.fn<(key: string) => string | null>(() => null)

const getAssessmentLinksCatalog = vi.fn()
const listAssessmentTests = vi.fn()
const getEligibleCandidates = vi.fn()
const createAssessmentAssignments = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => ({
    get: searchParamsGet,
  }),
}))

vi.mock("@/lib/api/recruiter-assessments-links", () => ({
  getAssessmentLinksCatalog: (...args: unknown[]) =>
    getAssessmentLinksCatalog(...args),
}))

vi.mock("@/lib/api/recruiter-assessments-tests", () => ({
  listAssessmentTests: (...args: unknown[]) => listAssessmentTests(...args),
}))

vi.mock("@/lib/api/recruiter-assessments-assignments", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-assignments")
  >("@/lib/api/recruiter-assessments-assignments")
  return {
    ...actual,
    getEligibleCandidates: (...args: unknown[]) => getEligibleCandidates(...args),
    createAssessmentAssignments: (...args: unknown[]) =>
      createAssessmentAssignments(...args),
  }
})

const ACTIVE_LINK = {
  id: "link-analista-razonamiento",
  testVersionId: "ver-razonamiento-v1",
  testId: "test-razonamiento",
  testTitle: "Razonamiento lógico",
  versionNumber: 1,
  vacancyId: "vac-analista-datos",
  vacancyTitle: "Analista de datos",
  companyId: "co-applican-demo",
  companyName: "Applican Demo",
  active: true,
  linkedAt: "2026-09-20T10:00:00.000Z",
}

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  searchParamsGet.mockReturnValue(null)
  getAssessmentLinksCatalog.mockResolvedValue({
    versions: [
      {
        id: ACTIVE_LINK.testVersionId,
        testId: ACTIVE_LINK.testId,
        testTitle: ACTIVE_LINK.testTitle,
        versionNumber: 1,
      },
    ],
    vacancies: [],
    links: [
      ACTIVE_LINK,
      {
        ...ACTIVE_LINK,
        id: "link-psico-inactive",
        testId: "test-psico",
        testTitle: "Perfil de dimensiones",
        testVersionId: "ver-psico-v1",
        active: false,
      },
    ],
  })
  listAssessmentTests.mockResolvedValue([
    {
      id: "test-razonamiento",
      title: "Razonamiento lógico",
      kind: "technical",
      lifecycleStatus: "published",
    },
    {
      id: "test-psico",
      title: "Perfil de dimensiones",
      kind: "psychometric",
      lifecycleStatus: "published",
    },
  ])
  getEligibleCandidates.mockResolvedValue({
    linkId: ACTIVE_LINK.id,
    vacancyId: ACTIVE_LINK.vacancyId,
    vacancyTitle: ACTIVE_LINK.vacancyTitle,
    testVersionId: ACTIVE_LINK.testVersionId,
    testTitle: ACTIVE_LINK.testTitle,
    versionNumber: 1,
    candidates: [
      {
        applicationId: "app-sofia",
        candidateProfileId: "cand-sofia",
        fullName: "Sofía Ruiz",
        email: "sofia.ruiz@example.com",
        stageId: "stage-evaluation",
        stageName: "Evaluación",
        isEligible: true,
        reason: null,
      },
      {
        applicationId: "app-nora",
        candidateProfileId: "cand-nora",
        fullName: "Nora Gil",
        email: "nora.gil@example.com",
        stageId: "stage-evaluation",
        stageName: "Evaluación",
        isEligible: true,
        reason: null,
      },
      {
        applicationId: "app-maria",
        candidateProfileId: "cand-maria",
        fullName: "María López",
        email: "maria.lopez@example.com",
        stageId: "stage-evaluation",
        stageName: "Evaluación",
        isEligible: false,
        reason: "duplicate_assignment",
      },
    ],
  })
  createAssessmentAssignments.mockResolvedValue({
    assignments: [
      {
        id: "asg-sofia",
        applicationId: "app-sofia",
        testVersionId: ACTIVE_LINK.testVersionId,
        status: "pending",
        assignedAt: "2026-10-13T18:00:00.000Z",
        expiresAt: "2026-10-27T18:00:00.000Z",
        allowedAttempts: 1,
      },
    ],
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

async function openActiveTechnicalLinkModal() {
  await waitFor(() => {
    expect(screen.getAllByTestId("assignment-link-row").length).toBeGreaterThan(0)
  })
  const openButtons = screen.getAllByTestId(`assignment-open-${ACTIVE_LINK.id}`)
  fireEvent.click(openButtons[0]!)
  await waitFor(() => {
    expect(screen.getAllByTestId("assignment-candidate-row").length).toBeGreaterThan(0)
  })
}

describe("PruebasAssignmentsScreen UI (API)", () => {
  it("lists technical and psychometric links and opens the assign modal", async () => {
    renderWithIntl(<PruebasAssignmentsScreen />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Asignaciones" }),
      ).toBeInTheDocument()
    })

    const linkRows = screen.getAllByTestId("assignment-link-row")
    const linkIds = new Set(
      linkRows.map((row) => row.getAttribute("data-link-id")),
    )
    expect(linkIds).toEqual(
      new Set([ACTIVE_LINK.id, "link-psico-inactive"]),
    )
    expect(screen.getAllByText("Razonamiento lógico").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Perfil de dimensiones").length).toBeGreaterThan(
      0,
    )

    await openActiveTechnicalLinkModal()
    expect(getEligibleCandidates).toHaveBeenCalledWith(ACTIVE_LINK.id)
    expect(
      screen.getByRole("heading", { name: "Nueva asignación" }),
    ).toBeInTheDocument()
    expect(screen.getByTestId("assignments-expires")).toBeInTheDocument()
  })

  it("assigns Sofía via POST and refreshes eligible candidates", async () => {
    getEligibleCandidates
      .mockResolvedValueOnce({
        linkId: ACTIVE_LINK.id,
        vacancyId: ACTIVE_LINK.vacancyId,
        vacancyTitle: ACTIVE_LINK.vacancyTitle,
        testVersionId: ACTIVE_LINK.testVersionId,
        testTitle: ACTIVE_LINK.testTitle,
        versionNumber: 1,
        candidates: [
          {
            applicationId: "app-sofia",
            candidateProfileId: "cand-sofia",
            fullName: "Sofía Ruiz",
            email: "sofia.ruiz@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: true,
            reason: null,
          },
          {
            applicationId: "app-nora",
            candidateProfileId: "cand-nora",
            fullName: "Nora Gil",
            email: "nora.gil@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: true,
            reason: null,
          },
          {
            applicationId: "app-maria",
            candidateProfileId: "cand-maria",
            fullName: "María López",
            email: "maria.lopez@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: false,
            reason: "duplicate_assignment",
          },
        ],
      })
      .mockResolvedValueOnce({
        linkId: ACTIVE_LINK.id,
        vacancyId: ACTIVE_LINK.vacancyId,
        vacancyTitle: ACTIVE_LINK.vacancyTitle,
        testVersionId: ACTIVE_LINK.testVersionId,
        testTitle: ACTIVE_LINK.testTitle,
        versionNumber: 1,
        candidates: [
          {
            applicationId: "app-sofia",
            candidateProfileId: "cand-sofia",
            fullName: "Sofía Ruiz",
            email: "sofia.ruiz@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: false,
            reason: "duplicate_assignment",
          },
          {
            applicationId: "app-nora",
            candidateProfileId: "cand-nora",
            fullName: "Nora Gil",
            email: "nora.gil@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: true,
            reason: null,
          },
          {
            applicationId: "app-maria",
            candidateProfileId: "cand-maria",
            fullName: "María López",
            email: "maria.lopez@example.com",
            stageId: "stage-evaluation",
            stageName: "Evaluación",
            isEligible: false,
            reason: "duplicate_assignment",
          },
        ],
      })

    renderWithIntl(<PruebasAssignmentsScreen />)
    await openActiveTechnicalLinkModal()

    expect(screen.getByTestId("assignment-check-app-sofia")).not.toBeDisabled()
    expect(screen.getByTestId("assignment-check-app-nora")).not.toBeDisabled()
    expect(screen.getByTestId("assignment-check-app-maria")).toBeDisabled()

    fireEvent.click(screen.getByTestId("assignment-check-app-sofia"))
    fireEvent.click(screen.getByTestId("assignments-submit"))

    const dialog = await screen.findByRole("dialog", {
      name: "Confirmar asignación",
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Asignar" }))

    await waitFor(() => {
      expect(createAssessmentAssignments).toHaveBeenCalledWith(
        expect.objectContaining({
          linkId: ACTIVE_LINK.id,
          applicationIds: ["app-sofia"],
          allowedAttempts: 1,
        }),
      )
    })
    await waitFor(() => {
      expect(screen.getByText(/asignación creada/i)).toBeInTheDocument()
    })
    await waitForDialogClosed("Confirmar asignación")
    expect(getEligibleCandidates).toHaveBeenCalledTimes(2)

    const sofiaRow = screen
      .getAllByTestId("assignment-candidate-row")
      .find((row) => row.getAttribute("data-application-id") === "app-sofia")
    expect(sofiaRow?.getAttribute("data-eligible")).toBe("false")
  })

  it("shows Volver for a safe returnTo when the catalog is empty", async () => {
    searchParamsGet.mockImplementation((key: string) =>
      key === "returnTo" ? "/portal-rrhh/vacantes" : null,
    )
    getAssessmentLinksCatalog.mockResolvedValue({
      versions: [],
      vacancies: [],
      links: [],
    })
    listAssessmentTests.mockResolvedValue([])

    renderWithIntl(<PruebasAssignmentsScreen />)

    await waitFor(() => {
      expect(screen.getByTestId("assignments-back-to-rrhh")).toHaveAttribute(
        "href",
        "/portal-rrhh/vacantes",
      )
    })
    expect(
      screen.getByRole("heading", { name: "Sin vínculos técnicos" }),
    ).toBeInTheDocument()
  })

  it("hides Volver when returnTo is unsafe even if the catalog is empty", async () => {
    searchParamsGet.mockImplementation((key: string) =>
      key === "returnTo" ? "https://evil.example/x" : null,
    )
    getAssessmentLinksCatalog.mockResolvedValue({
      versions: [],
      vacancies: [],
      links: [],
    })
    listAssessmentTests.mockResolvedValue([])

    renderWithIntl(<PruebasAssignmentsScreen />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Sin vínculos técnicos" }),
      ).toBeInTheDocument()
    })
    expect(
      screen.queryByTestId("assignments-back-to-rrhh"),
    ).not.toBeInTheDocument()
  })
})
