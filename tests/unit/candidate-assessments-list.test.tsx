import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { CandidateAssessmentsList } from "@/components/candidato/assessments/candidate-assessments-list"
import type { CandidateAssessmentAssignmentSummary } from "@/lib/candidato/candidate-assessments"
import esMessages from "@/messages/es.json"

const listMyAssessmentAssignments = vi.fn()

vi.mock("@/lib/api/candidate-assessments", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/candidate-assessments")
  >("@/lib/api/candidate-assessments")
  return {
    ...actual,
    listMyAssessmentAssignments: (...args: unknown[]) =>
      listMyAssessmentAssignments(...args),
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

function summary(
  overrides: Partial<CandidateAssessmentAssignmentSummary> = {},
): CandidateAssessmentAssignmentSummary {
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
    ...overrides,
  }
}

function renderList() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <CandidateAssessmentsList />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  listMyAssessmentAssignments.mockReset()
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("CandidateAssessmentsList", () => {
  it("shows view detail as primary and hides start for a completed assignment", async () => {
    listMyAssessmentAssignments.mockResolvedValue([
      summary({ status: "completed" }),
    ])

    renderList()

    expect(
      await screen.findByTestId("candidate-assessment-card-asg-1"),
    ).toBeInTheDocument()

    const detailLink = screen.getByRole("link", { name: "Ver detalle" })
    expect(detailLink).toHaveAttribute(
      "href",
      "/portal-candidato/evaluaciones/asg-1",
    )
    expect(screen.queryByRole("link", { name: "Iniciar" })).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "Continuar" }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText("Evaluaciones vinculadas a esta vacante."),
    ).not.toBeInTheDocument()
  })

  it("shows start and a text view-detail link for a pending assignment", async () => {
    listMyAssessmentAssignments.mockResolvedValue([
      summary({
        status: "pending",
        attemptsUsed: 0,
      }),
    ])

    renderList()

    expect(
      await screen.findByTestId("candidate-assessment-card-asg-1"),
    ).toBeInTheDocument()

    const startLink = screen.getByRole("link", { name: "Iniciar" })
    expect(startLink).toHaveAttribute("href", "/evaluacion/asg-1")
    expect(startLink).toHaveAttribute("target", "_blank")
    expect(startLink).toHaveAttribute("rel", "opener")

    const detailLink = screen.getByRole("link", { name: "Ver detalle" })
    expect(detailLink).toHaveAttribute(
      "href",
      "/portal-candidato/evaluaciones/asg-1",
    )
  })
})
