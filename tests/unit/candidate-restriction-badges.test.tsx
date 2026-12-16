import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"

/**
 * docs/candidate-restrictions.md (ats-backend) — etiquetas y avisos: CA-40, CA-41, CA-43, CA-44.
 */

vi.mock("@/lib/api/candidate-restrictions", () => ({
  listActiveRestrictionReasons: vi.fn(async () => []),
  createCandidateRestriction: vi.fn(),
  restrictCandidatesBulk: vi.fn(),
  revokeCandidateRestriction: vi.fn(),
  readRestrictionErrorCode: vi.fn(() => null),
}))

import { CandidateRestrictionBadges } from "@/components/rrhh/restrictions/CandidateRestrictionBadges"
import { CandidateRestrictionPanel } from "@/components/rrhh/restrictions/CandidateRestrictionPanel"
import { CalendarEventChip } from "@/components/portal-admin/interviews/calendar-event-chip"
import type { AdminCalendarEvent } from "@/lib/api/admin-interviews-calendar"

function withIntl(node: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {node}
    </NextIntlClientProvider>,
  )
}

const contrato = {
  restrictionId: "r-2",
  reasonName: "Contrato vigente",
  effect: "Label" as const,
  endsOn: "2027-03-31",
  createdByUserId: "u-1",
  createdAt: "2026-12-01T15:00:00Z",
}

describe("CA-40: etiqueta No disponible", () => {
  it("muestra la fecha en dd/mm/aaaa y el motivo en el texto accesible", () => {
    withIntl(<CandidateRestrictionBadges restriction={contrato} possibleRestrictionMatch={false} />)

    const badge = screen.getByText("No disponible hasta 31/03/2027")
    expect(badge.closest("[aria-label]")).toHaveAttribute(
      "aria-label",
      "No disponible hasta 31/03/2027. Motivo: Contrato vigente",
    )
  })

  it("sin fecha dice solo No disponible", () => {
    withIntl(<CandidateRestrictionBadges restriction={{ ...contrato, endsOn: null }} possibleRestrictionMatch={false} />)
    expect(screen.getByText("No disponible")).toBeInTheDocument()
  })

  it("sin restricción ni coincidencia no pinta nada", () => {
    const { container } = withIntl(<CandidateRestrictionBadges restriction={null} possibleRestrictionMatch={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe("CA-41: posible coincidencia", () => {
  it("muestra la marca que lleva a la revisión", () => {
    withIntl(<CandidateRestrictionBadges restriction={null} possibleRestrictionMatch />)
    const link = screen.getByRole("link", { name: "Posible coincidencia con candidato restringido" })
    expect(link).toHaveAttribute("href", "/portal-rrhh/candidatos/restringidos?vista=coincidencias")
  })
})

describe("CA-43 / CA-38: ficha del candidato", () => {
  it("candidato oculto: aviso con motivo, autor, fecha y la acción Quitar restricción", () => {
    withIntl(
      <CandidateRestrictionPanel
        candidateId="c-1"
        candidateName="Ana Pérez"
        restriction={{ ...contrato, reasonName: "Conducta", effect: "Hide", endsOn: null }}
        createdByName="Rita Reclutadora"
        onChanged={vi.fn()}
      />,
    )
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("Candidato restringido")
    expect(alert).toHaveTextContent("Conducta")
    expect(alert).toHaveTextContent("Rita Reclutadora")
    expect(alert).toHaveTextContent("01/12/2026")
    expect(screen.getByRole("button", { name: "Quitar restricción" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Restringir" })).not.toBeInTheDocument()
  })

  it("candidato sin restricción: ofrece Restringir y abre el modal", async () => {
    withIntl(
      <CandidateRestrictionPanel candidateId="c-1" candidateName="Ana Pérez" restriction={null} onChanged={vi.fn()} />,
    )
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Restringir" }))
    expect(await screen.findByRole("dialog", { name: "Restringir candidato" })).toBeInTheDocument()
  })
})

describe("CA-44: aviso en el calendario de entrevistas", () => {
  const baseEvent = {
    id: "i-1",
    startUtc: "2026-12-12T15:00:00Z",
    endUtc: "2026-12-12T15:45:00Z",
    status: "Scheduled",
    candidate: { id: "c-1", name: "Ana Pérez", email: null },
    vacancy: { id: "v-1", title: "Dev", companyName: "Acme" },
    recruiter: { id: "u-1", userName: "rita" },
  } as unknown as AdminCalendarEvent

  it("muestra el aviso si el candidato está restringido", () => {
    withIntl(
      <CalendarEventChip
        event={{ ...baseEvent, candidate: { ...baseEvent.candidate, restriction: { ...contrato, effect: "Hide" } } } as AdminCalendarEvent}
      />,
    )
    expect(screen.getByText("Candidato restringido: cancela la entrevista si corresponde")).toBeInTheDocument()
  })

  it("no lo muestra si no lo está", () => {
    withIntl(<CalendarEventChip event={baseEvent} />)
    expect(screen.queryByText("Candidato restringido: cancela la entrevista si corresponde")).not.toBeInTheDocument()
  })
})
