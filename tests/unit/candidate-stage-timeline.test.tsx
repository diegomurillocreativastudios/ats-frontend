import { describe, it, expect } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import MyPostulationsCard from "@/components/candidato/MyPostulationsCard"
import ProcessTrackingCard from "@/components/candidato/ProcessTrackingCard"
import type {
  ApplicationStage,
  CandidatePortalApplicationRow,
} from "@/lib/candidate-dashboard"
import { translateStageStatus } from "@/lib/candidate-portal-translations"
import { locales } from "@/i18n/routing"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import itMessages from "@/messages/it.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"

const NAMES = ["Applied", "Screening", "Interview", "Technical", "Offer"]

function buildStages(statuses: ApplicationStage["status"][]): ApplicationStage[] {
  return statuses.map((status, i) => ({
    id: `st-${i + 1}`,
    name: NAMES[i] ?? "Rejected",
    order: i + 1,
    status,
  }))
}

function buildRow(
  overrides: Partial<CandidatePortalApplicationRow>,
): CandidatePortalApplicationRow {
  return {
    id: "app-1",
    jobTitle: "Desarrollador .NET",
    companyLine: "Acme",
    statusLabel: "Active",
    progressCurrent: 1,
    totalStages: 5,
    stages: [],
    canWithdraw: false,
    ...overrides,
  }
}

function renderEs(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

/** Tarjeta de una etapa de la fila (excluye el bloque superior con el mismo nombre). */
function stageCard(name: string): HTMLElement {
  const el = screen
    .getAllByText(name)
    .map((n) => n.closest("div.flex-col.rounded-lg.border"))
    .find((c): c is HTMLElement => c !== null)
  if (!el) throw new Error(`stage card not found: ${name}`)
  return el
}

const justApplied = buildRow({
  currentStageId: "st-1",
  currentStageName: "Applied",
  progressCurrent: 1,
  stages: buildStages(["current", "pending", "pending", "pending", "pending"]),
})

const midway = buildRow({
  currentStageId: "st-3",
  currentStageName: "Interview",
  progressCurrent: 3,
  stages: buildStages(["completed", "completed", "current", "pending", "pending"]),
})

const hired = buildRow({
  statusLabel: "Hired",
  currentStageId: "st-5",
  currentStageName: "Offer",
  progressCurrent: 5,
  stages: buildStages([
    "completed",
    "completed",
    "completed",
    "completed",
    "completed",
  ]),
})

const rejected = buildRow({
  statusLabel: "Rejected",
  currentStageId: "st-2",
  currentStageName: "Screening",
  progressCurrent: 2,
  stages: buildStages([
    "completed",
    "completed",
    "skipped",
    "skipped",
    "skipped",
    "rejected",
  ]),
})

const unknownStage = buildRow({
  currentStageId: undefined,
  currentStageName: undefined,
  progressCurrent: 0,
  stages: buildStages(["pending", "pending", "pending", "pending", "pending"]),
})

describe("ProcessTrackingCard · timeline de etapas", () => {
  it("recién postulado: primera etapa en curso y 'Etapa 1 de 5'", () => {
    renderEs(<ProcessTrackingCard application={justApplied} />)
    expect(screen.getByText("Etapa 1 de 5")).toBeInTheDocument()
    expect(stageCard("Applied")).toHaveTextContent("En curso")
    expect(screen.getAllByText("Pendiente")).toHaveLength(4)
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20")
  })

  it("etapa intermedia: anteriores completadas, actual en curso, resto pendiente", () => {
    renderEs(<ProcessTrackingCard application={midway} />)
    expect(screen.getByText("Etapa 3 de 5")).toBeInTheDocument()
    expect(screen.getAllByText("Completada")).toHaveLength(2)
    expect(stageCard("Interview")).toHaveTextContent("En curso")
    expect(screen.getAllByText("En curso")).toHaveLength(1)
    expect(screen.getAllByText("Pendiente")).toHaveLength(2)
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "60")
  })

  it("contratado: todo completado con check y barra al 100%", () => {
    const { container } = renderEs(<ProcessTrackingCard application={hired} />)
    expect(screen.getByText("Etapa 5 de 5")).toBeInTheDocument()
    expect(screen.getAllByText("Completada")).toHaveLength(5)
    expect(screen.queryByText("En curso")).not.toBeInTheDocument()
    expect(screen.queryByText("Pendiente")).not.toBeInTheDocument()
    expect(container.querySelectorAll("svg.lucide-check")).toHaveLength(5)
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100")
  })

  it("rechazado tras Screening: skipped atenuadas, rechazo en rojo al final, 'Etapa 2 de 5' y barra < 100%", () => {
    renderEs(<ProcessTrackingCard application={rejected} />)
    expect(screen.getByText("Etapa 2 de 5")).toBeInTheDocument()
    expect(screen.getAllByText("Completada")).toHaveLength(2)

    for (const name of ["Interview", "Technical", "Oferta"]) {
      const c = stageCard(name)
      expect(c).toHaveTextContent("No alcanzada")
      expect(c).not.toHaveTextContent("Pendiente")
    }
    expect(screen.queryByText("Pendiente")).not.toBeInTheDocument()
    expect(screen.queryByText("En curso")).not.toBeInTheDocument()

    const rejectedCard = stageCard("No seleccionado")
    expect(rejectedCard.className).toMatch(/red/)
    expect(rejectedCard).toHaveTextContent("Rechazada")
    expect(rejectedCard.querySelector("svg.lucide-x")).not.toBeNull()

    // la etapa de rechazo es la última de la fila
    const row = rejectedCard.parentElement as HTMLElement
    expect(row.lastElementChild).toBe(rejectedCard)

    const now = Number(
      screen.getByRole("progressbar").getAttribute("aria-valuenow"),
    )
    expect(now).toBe(40)
    expect(now).toBeLessThan(100)
  })

  it("etapa desconocida: ninguna resaltada, sin bloque de etapa actual y barra al 0%", () => {
    renderEs(<ProcessTrackingCard application={unknownStage} />)
    expect(screen.getByText("Etapa 0 de 5")).toBeInTheDocument()
    expect(screen.queryByText("En curso")).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Actualmente estás en la etapa/),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText("Pendiente")).toHaveLength(5)
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
  })

  it("usa currentStageName en el bloque superior solo si viene", () => {
    renderEs(<ProcessTrackingCard application={midway} />)
    expect(screen.getByText(/Actualmente estás en la etapa/)).toBeInTheDocument()
  })

  it("mantiene 'próximamente' solo cuando stages está vacío (0/0)", () => {
    renderEs(
      <ProcessTrackingCard
        application={buildRow({ stages: [], progressCurrent: 0, totalStages: 0 })}
      />,
    )
    expect(
      screen.getByText("Las etapas del proceso se mostrarán aquí próximamente."),
    ).toBeInTheDocument()
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
  })

  it("no muta el arreglo de stages recibido", () => {
    const stages = buildStages(["completed", "current", "pending"]).reverse()
    const snapshot = stages.map((s) => s.id)
    renderEs(
      <ProcessTrackingCard
        application={buildRow({ stages, totalStages: 3, progressCurrent: 2 })}
      />,
    )
    expect(stages.map((s) => s.id)).toEqual(snapshot)
  })
})

describe("MyPostulationsCard · progreso por contrato", () => {
  function inCard(apps: CandidatePortalApplicationRow[]) {
    renderEs(<MyPostulationsCard applications={apps} loading={false} />)
    return within(screen.getByRole("button"))
  }

  it("recién postulado: 'Etapa 1 de 5' y 20%", () => {
    const q = inCard([justApplied])
    expect(q.getByText("Etapa 1 de 5")).toBeInTheDocument()
    expect(q.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20")
  })

  it("etapa intermedia: 'Etapa 3 de 5' y 60%", () => {
    const q = inCard([midway])
    expect(q.getByText("Etapa 3 de 5")).toBeInTheDocument()
    expect(q.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "60")
  })

  it("contratado: barra al 100%", () => {
    const q = inCard([hired])
    expect(q.getByText("Etapa 5 de 5")).toBeInTheDocument()
    expect(q.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "100")
  })

  it("rechazado: 'Etapa 2 de 5' y barra por debajo del 100%", () => {
    const q = inCard([rejected])
    expect(q.getByText("Etapa 2 de 5")).toBeInTheDocument()
    const now = Number(q.getByRole("progressbar").getAttribute("aria-valuenow"))
    expect(now).toBe(40)
    expect(now).toBeLessThan(100)
  })

  it("etapa desconocida: 'Etapa 0 de 5' y barra al 0%", () => {
    const q = inCard([unknownStage])
    expect(q.getByText("Etapa 0 de 5")).toBeInTheDocument()
    expect(q.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
  })
})

describe("i18n de estados skipped / rejected", () => {
  const all = {
    es: esMessages,
    en: enMessages,
    it: itMessages,
    de: deMessages,
    fr: frMessages,
  } as Record<string, any>

  it("las 5 locales definen stageRejected y stageSkipped distintos entre sí y de stagePending", () => {
    for (const locale of locales) {
      const p = all[locale].CandidatePortal.process
      expect(p.stageRejected, locale).toBeTruthy()
      expect(p.stageSkipped, locale).toBeTruthy()
      expect(p.stageRejected, locale).not.toBe(p.stagePending)
      expect(p.stageSkipped, locale).not.toBe(p.stagePending)
      expect(p.stageSkipped, locale).not.toBe(p.stageRejected)
    }
  })

  it("translateStageStatus cubre skipped y rejected", () => {
    expect(translateStageStatus("skipped")).not.toBe("skipped")
    expect(translateStageStatus("rejected")).not.toBe("rejected")
  })
})
