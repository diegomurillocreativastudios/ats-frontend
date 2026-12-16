import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import type { ReactNode } from "react"

import esMessages from "@/messages/es.json"
import type { CandidateApplicationHistoryItem } from "@/lib/api/candidate-application-history"

const fetchMock = vi.fn()
let search = ""

vi.mock("next/navigation", () => ({
  useParams: () => ({ candidateId: "cand-77" }),
  useSearchParams: () => new URLSearchParams(search),
}))

vi.mock("@/components/rrhh/rrhh-portal-shell", () => ({
  RrhhPortalShell: ({
    children,
    breadcrumbTrail,
  }: {
    children: ReactNode
    breadcrumbTrail?: { label: string; href?: string }[] | null
  }) => (
    <div>
      <nav>
        {breadcrumbTrail?.map((b) =>
          b.href ? (
            <a key={b.label} href={b.href}>
              {b.label}
            </a>
          ) : (
            <span key={b.label}>{b.label}</span>
          )
        )}
      </nav>
      {children}
    </div>
  ),
}))

vi.mock("@/lib/api/candidate-application-history", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/candidate-application-history")>()
  return {
    ...actual,
    getCandidateApplicationHistory: (...args: unknown[]) => fetchMock(...args),
  }
})

import CandidateApplicationsPage from "@/app/portal-rrhh/candidatos/[candidateId]/aplicaciones/page"

const row: CandidateApplicationHistoryItem = {
  applicationId: "a1",
  vacancyId: "v-1",
  vacancyTitle: "Analista",
  companyId: "c",
  companyName: "Acme",
  stageId: "s",
  stageName: "Screening",
  statusId: "st",
  statusName: "En proceso",
  isWithdrawn: false,
  isDiscarded: false,
  isHired: false,
  source: "Recruiter",
  matchScore: 70,
  appliedAt: "2026-01-01T10:00:00Z",
  updatedAt: "2026-01-01T10:00:00Z",
  hiredAtUtc: null,
}

function renderPage() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <CandidateApplicationsPage />
    </NextIntlClientProvider>
  )
}

describe("página de historial de aplicaciones del candidato", () => {
  beforeEach(() => {
    fetchMock.mockReset()
    search = ""
  })

  it("carga el historial con el id de la URL y enlaza de vuelta al perfil", async () => {
    fetchMock.mockResolvedValue([row])
    renderPage()
    expect(await screen.findByText("Analista")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith("cand-77")
    expect(screen.getByRole("link", { name: "Perfil" })).toHaveAttribute(
      "href",
      "/portal-rrhh/candidatos/cand-77"
    )
    expect(screen.getByRole("heading", { name: "Historial de aplicaciones" })).toBeInTheDocument()
  })

  it("marca la vacante actual cuando llega ?vacancyId=", async () => {
    search = "vacancyId=v-1"
    fetchMock.mockResolvedValue([row])
    renderPage()
    expect(await screen.findByText("Vacante actual")).toBeInTheDocument()
  })
})
