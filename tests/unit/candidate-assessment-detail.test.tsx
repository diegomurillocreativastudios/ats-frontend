import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { CandidateAssessmentDetail } from "@/components/candidato/assessments/candidate-assessment-detail"
import type { CandidateAssessmentAssignmentDetail } from "@/lib/candidato/candidate-assessments"
import esMessages from "@/messages/es.json"

const getMyAssessmentAssignment = vi.fn()

vi.mock("@/lib/api/candidate-assessments", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/candidate-assessments")
  >("@/lib/api/candidate-assessments")
  return {
    ...actual,
    getMyAssessmentAssignment: (...args: unknown[]) =>
      getMyAssessmentAssignment(...args),
  }
})

vi.mock("@/components/candidato/candidate-portal-shell", () => ({
  CandidatePortalShell: ({ children }: { children: ReactNode }) => (
    <div data-testid="candidate-portal-shell">{children}</div>
  ),
}))

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string
    children: ReactNode
    className?: string
    target?: string
    rel?: string
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

function detail(
  overrides: Partial<CandidateAssessmentAssignmentDetail> = {},
): CandidateAssessmentAssignmentDetail {
  return {
    id: "asg-1",
    vacancyId: "vac-1",
    vacancyTitle: "Frontend Developer (React / TypeScript)",
    testTitle: "Frontend Developer",
    versionNumber: 1,
    status: "completed",
    expiresAt: "2026-11-26T18:20:00Z",
    allowedAttempts: 1,
    attemptsUsed: 1,
    instructions: "Realizar la prueba sin inteligencia artificial",
    durationMinutes: 10,
    description: "Esta es una prueba tecnica para la plaza de Frontend Developer.",
    ...overrides,
  }
}

function renderDetail(assignmentId = "asg-1") {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <CandidateAssessmentDetail assignmentId={assignmentId} />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  getMyAssessmentAssignment.mockReset()
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("CandidateAssessmentDetail", () => {
  it("shows the completed gate and hides the take link", async () => {
    getMyAssessmentAssignment.mockResolvedValue(detail({ status: "completed" }))

    renderDetail()

    expect(
      await screen.findByTestId("candidate-assessment-detail"),
    ).toBeInTheDocument()

    expect(
      screen.getByRole("status"),
    ).toHaveTextContent(
      "Ya enviaste esta evaluación. No podés volver a realizarla.",
    )
    expect(screen.queryByRole("link", { name: "Iniciar" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Continuar" })).not.toBeInTheDocument()

    const takeLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/evaluacion/"))
    expect(takeLinks).toHaveLength(0)
  })

  it("shows the start link for a pending assignment", async () => {
    getMyAssessmentAssignment.mockResolvedValue(
      detail({
        status: "pending",
        attemptsUsed: 0,
      }),
    )

    renderDetail()

    expect(
      await screen.findByTestId("candidate-assessment-detail"),
    ).toBeInTheDocument()

    const startLink = screen.getByRole("link", { name: "Iniciar" })
    expect(startLink).toHaveAttribute("href", "/evaluacion/asg-1")
    expect(startLink).toHaveAttribute("target", "_blank")
    expect(startLink).toHaveAttribute("rel", "opener")

    expect(screen.getByRole("status")).toHaveTextContent(
      "Podés iniciar esta evaluación cuando estés listo.",
    )
  })

  it("loads the assignment for the given id", async () => {
    getMyAssessmentAssignment.mockResolvedValue(detail({ status: "pending" }))

    renderDetail("asg-99")

    await waitFor(() => {
      expect(getMyAssessmentAssignment).toHaveBeenCalledWith("asg-99")
    })
  })
})
