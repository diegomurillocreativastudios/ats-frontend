import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"
import {
  CandidateNotFoundError,
  type CandidateApplicationHistoryItem,
} from "@/lib/api/candidate-application-history"
import { CandidateApplicationHistory } from "@/components/candidatos/candidate-application-history"

const fetchMock = vi.fn()

vi.mock("@/lib/api/candidate-application-history", async (orig) => {
  const actual = await orig<typeof import("@/lib/api/candidate-application-history")>()
  return {
    ...actual,
    getCandidateApplicationHistory: (...args: unknown[]) => fetchMock(...args),
  }
})

function makeItem(
  over: Partial<CandidateApplicationHistoryItem> = {}
): CandidateApplicationHistoryItem {
  return {
    applicationId: "app-1",
    vacancyId: "vac-1",
    vacancyTitle: "Desarrolladora Senior",
    companyId: "co-1",
    companyName: "Acme",
    stageId: "st-1",
    stageName: "Entrevista técnica",
    statusId: "ss-1",
    statusName: "En proceso",
    isWithdrawn: false,
    isDiscarded: false,
    isHired: false,
    source: "Recruiter",
    matchScore: 82,
    appliedAt: "2026-01-01T10:00:00Z",
    updatedAt: "2026-01-02T10:00:00Z",
    hiredAtUtc: null,
    ...over,
  }
}

function renderHistory(props: { currentVacancyId?: string | null } = {}) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <CandidateApplicationHistory candidateId="cand-1" {...props} />
    </NextIntlClientProvider>
  )
}

describe("CandidateApplicationHistory", () => {
  beforeEach(() => {
    fetchMock.mockReset()
  })

  it("muestra el skeleton mientras carga", () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    renderHistory()
    expect(screen.getByTestId("loading-skeleton")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith("cand-1")
  })

  it("muestra el estado vacío con []", async () => {
    fetchMock.mockResolvedValue([])
    renderHistory()
    expect(
      await screen.findByText("Este candidato no ha aplicado a ninguna vacante")
    ).toBeInTheDocument()
    expect(screen.getByTestId("empty-state")).toBeInTheDocument()
  })

  it("muestra el error y Reintentar vuelve a llamar", async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error("net")))
    fetchMock.mockResolvedValueOnce([makeItem()])
    renderHistory()
    expect(await screen.findByTestId("error-state")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByText("Desarrolladora Senior")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("distingue 404 (sin acceso) de un error genérico y no ofrece reintentar", async () => {
    fetchMock.mockImplementation(() => Promise.reject(new CandidateNotFoundError()))
    renderHistory()
    expect(
      await screen.findByText(/No se encontró el candidato o no tienes acceso/)
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull()
  })

  it("pinta una fila por aplicación en el orden recibido y el contador", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ applicationId: "a", vacancyId: "v-a", vacancyTitle: "Primera" }),
      makeItem({ applicationId: "b", vacancyId: "v-b", vacancyTitle: "Segunda" }),
      makeItem({ applicationId: "c", vacancyId: "v-c", vacancyTitle: "Tercera" }),
    ])
    renderHistory()
    await screen.findByText("3 aplicaciones")
    const rows = screen.getAllByTestId("application-history-row")
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => within(r).getByRole("link").textContent)).toEqual([
      "Primera",
      "Segunda",
      "Tercera",
    ])
  })

  it("cuenta en singular", async () => {
    fetchMock.mockResolvedValue([makeItem()])
    renderHistory()
    expect(await screen.findByText("1 aplicación")).toBeInTheDocument()
  })

  it.each([
    [{ isHired: true, hiredAtUtc: "2026-02-01T00:00:00Z" }, "hired", "Contratado"],
    [{ isWithdrawn: true }, "withdrawn", "Retirado"],
    [{ isDiscarded: true }, "discarded", "Descartado"],
    [{}, "normal", "En proceso"],
  ] as const)("pinta el badge correcto (%j)", async (over, kind, label) => {
    fetchMock.mockResolvedValue([makeItem(over)])
    renderHistory()
    const badge = (await screen.findAllByTestId("application-status-badge"))[0]
    expect(badge).toHaveAttribute("data-kind", kind)
    expect(badge).toHaveTextContent(label)
  })

  it("prioriza Retirado > Descartado > Contratado cuando coinciden flags", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ isHired: true, isDiscarded: true }),
    ])
    renderHistory()
    const badge = (await screen.findAllByTestId("application-status-badge"))[0]
    expect(badge).toHaveAttribute("data-kind", "discarded")
  })

  it("no muestra badge de contratado si hiredAtUtc existe pero isHired es false", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ isHired: false, hiredAtUtc: "2026-02-01T00:00:00Z" }),
    ])
    renderHistory()
    const badge = (await screen.findAllByTestId("application-status-badge"))[0]
    expect(badge).toHaveAttribute("data-kind", "normal")
    expect(screen.queryByText("Contratado")).toBeNull()
    expect(screen.getAllByText(/Fue contratado el/).length).toBeGreaterThan(0)
  })

  it("el enlace de la vacante apunta al detalle", async () => {
    fetchMock.mockResolvedValue([makeItem({ vacancyId: "v 9" })])
    renderHistory()
    const link = (await screen.findAllByRole("link", { name: "Desarrolladora Senior" }))[0]
    expect(link).toHaveAttribute("href", "/portal-rrhh/vacantes/v%209")
  })

  it("muestra el match como '82 %' y '—' cuando es 0", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ applicationId: "a", matchScore: 82 }),
      makeItem({ applicationId: "b", matchScore: 0 }),
    ])
    renderHistory()
    await screen.findByText("2 aplicaciones")
    const rows = screen.getAllByTestId("application-history-row")
    expect(within(rows[0]).getByTestId("application-match")).toHaveTextContent("82 %")
    expect(within(rows[1]).getByTestId("application-match")).toHaveTextContent("—")
  })

  it("traduce el origen y muestra el texto crudo si es desconocido", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ applicationId: "a", source: "Recruiter" }),
      makeItem({ applicationId: "b", source: "Personal" }),
      makeItem({ applicationId: "c", source: "PersonalAppliance" }),
      makeItem({ applicationId: "d", source: "Mystery" as never }),
    ])
    renderHistory()
    await screen.findByText("4 aplicaciones")
    const origins = screen
      .getAllByTestId("application-source")
      .map((e) => e.textContent)
    expect(origins).toEqual([
      "Reclutador",
      "Aplicó él mismo",
      "Aplicó él mismo",
      "Mystery",
    ])
  })

  it("marca la vacante actual", async () => {
    fetchMock.mockResolvedValue([
      makeItem({ applicationId: "a", vacancyId: "v-a" }),
      makeItem({ applicationId: "b", vacancyId: "v-b" }),
    ])
    renderHistory({ currentVacancyId: "v-b" })
    await screen.findByText("2 aplicaciones")
    const rows = screen.getAllByTestId("application-history-row")
    expect(within(rows[0]).queryByText("Vacante actual")).toBeNull()
    expect(within(rows[1]).getByText("Vacante actual")).toBeInTheDocument()
  })
})

describe("i18n del historial de aplicaciones", () => {
  const locales = { es: esMessages, en: enMessages, de: deMessages, fr: frMessages, it: itMessages }
  it.each(Object.entries(locales))("%s tiene las mismas claves que es", (_l, msgs) => {
    const pick = (m: unknown) =>
      Object.keys(
        (m as { RecruiterPortal: { candidateApplicationHistory: object } }).RecruiterPortal
          .candidateApplicationHistory
      ).sort()
    expect(pick(msgs)).toEqual(pick(esMessages))
  })
})

