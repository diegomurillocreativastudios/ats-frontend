import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { IpipInstrumentsList } from "@/components/pruebas/ipip/ipip-instruments-list"
import { IpipVersionDetailScreen } from "@/components/pruebas/ipip/ipip-version-detail"
import type {
  IpipInstrumentSummary,
  IpipInstrumentVersionDetail,
} from "@/lib/api/admin-ipip-instruments"
import esMessages from "@/messages/es.json"

const listIpipInstruments = vi.fn()
const getIpipInstrumentVersion = vi.fn()

vi.mock("@/lib/api/admin-ipip-instruments", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/admin-ipip-instruments")
  >("@/lib/api/admin-ipip-instruments")
  return {
    ...actual,
    listIpipInstruments: (...args: unknown[]) => listIpipInstruments(...args),
    getIpipInstrumentVersion: (...args: unknown[]) =>
      getIpipInstrumentVersion(...args),
  }
})

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string
    children: ReactNode
    className?: string
    "aria-label"?: string
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

const sampleInstrument: IpipInstrumentSummary = {
  id: "inst-1",
  code: "mini-ipip",
  name: "Mini-IPIP",
  latestPublishedVersionLabel: null,
  versionCount: 1,
}

const sampleDetail: IpipInstrumentVersionDetail = {
  id: "ver-1",
  versionLabel: "20-item-v1",
  status: "Published",
  scaleMin: 1,
  scaleMax: 5,
  instructions: "Indica qué tan preciso es cada enunciado.",
  scales: [
    {
      key: "extraversion",
      displayName: "Extraversión",
      sortOrder: 1,
      expectedItemCount: 2,
    },
    {
      key: "agreeableness",
      displayName: "Amabilidad",
      sortOrder: 2,
      expectedItemCount: 0,
    },
  ],
  items: [
    {
      itemCode: "E2",
      prompt: "No hablo mucho.",
      sortOrder: 2,
      scaleKey: "extraversion",
      reverseScored: true,
      weight: 1,
    },
    {
      itemCode: "E1",
      prompt: "Soy la vida de la fiesta.",
      sortOrder: 1,
      scaleKey: "extraversion",
      reverseScored: false,
      weight: 1,
    },
    {
      itemCode: "X9",
      prompt: "Ítem huérfano",
      sortOrder: 1,
      scaleKey: "missing-scale",
      reverseScored: false,
      weight: 1,
    },
  ],
}

function renderInstruments() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <IpipInstrumentsList />
    </NextIntlClientProvider>,
  )
}

function renderDetail() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <IpipVersionDetailScreen instrumentId="inst-1" versionId="ver-1" />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  listIpipInstruments.mockReset()
  getIpipInstrumentVersion.mockReset()
})

describe("IpipInstrumentsList", () => {
  it("muestra empty state cuando el catálogo está vacío", async () => {
    listIpipInstruments.mockResolvedValue([])
    renderInstruments()

    expect(
      await screen.findByRole("heading", { name: "Sin instrumentos" }),
    ).toBeInTheDocument()
    expect(screen.getByTestId("empty-state")).toBeInTheDocument()
  })

  it("muestra Sin publicar cuando latestPublishedVersionLabel es null", async () => {
    listIpipInstruments.mockResolvedValue([sampleInstrument])
    renderInstruments()

    expect(await screen.findByText("Mini-IPIP")).toBeInTheDocument()
    expect(screen.getByText("Sin publicar")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Ver versiones de Mini-IPIP" }),
    ).toHaveAttribute("href", "/portal-pruebas/catalogo-ipip/inst-1")
  })

  it("muestra error con reintento ante fallo de red", async () => {
    listIpipInstruments.mockRejectedValue(new Error("network"))
    renderInstruments()

    expect(
      await screen.findByRole("heading", {
        name: "No se pudo cargar el catálogo",
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Reintentar" }),
    ).toBeInTheDocument()
  })
})

describe("IpipVersionDetailScreen", () => {
  it("ordena ítems, marca Invertido y agrupa scaleKey desconocido", async () => {
    getIpipInstrumentVersion.mockResolvedValue(sampleDetail)
    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "20-item-v1" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Indica qué tan preciso es cada enunciado.")).toBeInTheDocument()
    expect(screen.getByText("Escala Likert 1–5")).toBeInTheDocument()
    expect(screen.getByTestId("ipip-item-reversed")).toHaveTextContent(
      "Invertido",
    )
    expect(screen.getByText("Sin escala")).toBeInTheDocument()

    const extraversionHeading = screen.getByRole("heading", {
      name: /Extraversión/,
    })
    const extraversionSection = extraversionHeading.parentElement
    expect(extraversionSection).not.toBeNull()
    const codes = within(extraversionSection as HTMLElement)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[0]?.textContent)
    expect(codes).toEqual(["E1", "E2"])

    expect(
      screen.getByRole("heading", { name: /Amabilidad/ }),
    ).toBeInTheDocument()
  })

  it("muestra 404 de versión con vuelta a versiones", async () => {
    const err = Object.assign(new Error("missing"), { status: 404 })
    getIpipInstrumentVersion.mockRejectedValue(err)
    renderDetail()

    expect(
      await screen.findByRole("heading", { name: "Versión no encontrada" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Volver a versiones" }),
    ).toHaveAttribute("href", "/portal-pruebas/catalogo-ipip/inst-1")
  })
})

describe("IpipInstrumentsList waitFor", () => {
  it("no inventa botones de importar o publicar", async () => {
    listIpipInstruments.mockResolvedValue([sampleInstrument])
    renderInstruments()
    await waitFor(() => {
      expect(screen.getByText("Mini-IPIP")).toBeInTheDocument()
    })
    expect(screen.queryByRole("button", { name: /importar/i })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /publicar/i })).not.toBeInTheDocument()
  })
})
