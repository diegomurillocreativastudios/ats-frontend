import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import CandidatePortalHome from "@/components/candidato/candidate-portal-home"
import esMessages from "@/messages/es.json"

const row = (id: string, jobTitle: string, appliedAt?: string) => ({
  id,
  jobTitle,
  companyLine: "Acme",
  statusLabel: "Active",
  progressCurrent: 1,
  totalStages: 4,
  canWithdraw: false,
  appliedAt,
})

vi.mock("@/hooks/useCandidateDashboard", () => ({
  useCandidateDashboard: () => ({
    data: {
      greetingName: "Ana",
      stats: { activeApplications: 2, upcomingInterviews: 0, unreadMessages: 0 },
      applications: [
        row("app-1", "Analista"),
        row("app-2", "Diseñadora", "2026-12-28T15:04:05Z"),
      ],
      activities: [],
    },
    loading: false,
    error: null,
    refetch: vi.fn(),
  }),
}))
vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({ user: null, loading: false }),
}))
vi.mock("@/components/candidato/candidate-portal-shell", () => ({
  CandidatePortalShell: ({ children }: { children: React.ReactNode }) => (
    <main>{children}</main>
  ),
}))

function renderHome(initialApplicationId: string | null) {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <CandidatePortalHome initialApplicationId={initialApplicationId} />
    </NextIntlClientProvider>
  )
}

describe("portal candidato con ?postulacion=", () => {
  it("abre la postulación pedida y muestra cuándo se postuló", () => {
    renderHome("app-2")
    expect(screen.getByRole("heading", { name: "Diseñadora" })).toBeInTheDocument()
    expect(screen.getByText(/Postulaste el 28 de diciembre de 2026/)).toBeInTheDocument()
  })

  it("con un id ajeno abre la más reciente, sin error", () => {
    renderHome("de-otra-persona")
    expect(screen.getByRole("heading", { name: "Analista" })).toBeInTheDocument()
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("muestra un guion si el backend aún no envía evaluaciones pendientes", () => {
    renderHome(null)
    expect(screen.getByText("—")).toBeInTheDocument()
  })
})
