import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { locales, type Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import itMessages from "@/messages/it.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import { TechnicalSheetModal } from "@/components/rrhh/technical-sheet/technical-sheet-modal"
import { TechnicalSheetPanel } from "@/components/rrhh/technical-sheet/technical-sheet-panel"
import {
  fetchTechnicalSheetDisplayCopy,
  fetchTechnicalSheetJson,
} from "@/lib/api/technical-sheet"
import { fetchTemplatesList } from "@/lib/templates/technical-sheet-template"

/**
 * Etapa 19 — i18n de TechnicalSheetModal / ficha técnica (UI estática sin traducir IA).
 */

vi.mock("@/lib/api/technical-sheet", () => ({
  fetchTechnicalSheetJson: vi.fn(),
  fetchTechnicalSheetDisplayCopy: vi.fn(async () => ({
    status: "cached",
    sourceHash: "test",
    fields: [],
  })),
  slugifyVacancyForFilename: vi.fn(() => "senior-backend"),
  downloadTechnicalSheetPdfFromNextRoute: vi.fn(),
  downloadCandidateProfileTechnicalSheetPdf: vi.fn(),
}))

vi.mock("@/lib/templates/technical-sheet-template", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/templates/technical-sheet-template")>()
  return {
    ...actual,
    fetchTemplatesList: vi.fn(),
  }
})

vi.mock("@/lib/technical-sheet/fetch-visible-logo-data-uri-client", () => ({
  fetchVisibleLogoDataUriClient: vi.fn(async () => ""),
}))

vi.mock("@/lib/technical-sheet/fetch-vacancy-company-brand-client", () => ({
  fetchVacancyCompanyBrandForTechnicalSheet: vi.fn(async () => null),
}))

vi.mock("@/lib/pdf/download-technical-sheet-preview-as-pdf", () => ({
  downloadTechnicalSheetPreviewAsPdf: vi.fn(),
}))

const messagesByLocale: Record<Locale, Record<string, unknown>> = {
  es: esMessages,
  en: enMessages,
  it: itMessages,
  de: deMessages,
  fr: frMessages,
}

function renderWithIntl(ui: React.ReactNode, locale: Locale) {
  return render(
    <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale]}>
      {ui}
    </NextIntlClientProvider>,
  )
}

const defaultProps = {
  vacancyId: "vac-1",
  candidateProfileId: "cp-abc12345",
  vacancyTitle: "Senior Backend Engineer",
  candidateLabel: "María García",
}

const aiPositiveReasons = "Strong leadership skills from Vertex AI"
const aiQualitativeReasoning = "Excellent cultural fit per qualitative AI analysis"
const matchTotalScore = "0.87"

describe("TechnicalSheetModal i18n (Etapa 19)", () => {
  beforeEach(() => {
    vi.mocked(fetchTemplatesList).mockImplementation(() => new Promise(() => {}))
    vi.mocked(fetchTechnicalSheetJson).mockImplementation(() => new Promise(() => {}))
  })

  it("renderiza estado de carga en español", () => {
    renderWithIntl(
      <TechnicalSheetModal isOpen onClose={vi.fn()} {...defaultProps} />,
      "es",
    )
    expect(screen.getByText("Cargando ficha técnica…")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Ficha técnica" })).toBeInTheDocument()
    expect(screen.getByText("María García")).toBeInTheDocument()
  })

  it("renderiza estado de carga en inglés", () => {
    renderWithIntl(
      <TechnicalSheetModal isOpen onClose={vi.fn()} {...defaultProps} />,
      "en",
    )
    expect(screen.getByText("Loading technical sheet…")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Technical sheet" })).toBeInTheDocument()
    expect(screen.getByText("María García")).toBeInTheDocument()
  })
})

describe("TechnicalSheetPanel i18n (Etapa 19)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("en variant=page no usa ancho 90vw (evita solape con el sidebar del portal)", () => {
    vi.mocked(fetchTemplatesList).mockImplementation(() => new Promise(() => {}))
    vi.mocked(fetchTechnicalSheetJson).mockImplementation(() => new Promise(() => {}))

    const { container } = renderWithIntl(
      <TechnicalSheetPanel enabled variant="page" {...defaultProps} />,
      "es",
    )
    const region = container.querySelector('[role="region"]')
    expect(region).toBeTruthy()
    const className = region?.className ?? ""
    expect(className).not.toMatch(/w-\[90vw\]/)
    expect(className).toMatch(/\bw-full\b/)
    expect(className).toMatch(/\bmin-w-0\b/)
  })

  it("en variant=modal conserva la caja 90vw del diálogo", () => {
    vi.mocked(fetchTemplatesList).mockImplementation(() => new Promise(() => {}))
    vi.mocked(fetchTechnicalSheetJson).mockImplementation(() => new Promise(() => {}))

    const { container } = renderWithIntl(
      <TechnicalSheetPanel enabled variant="modal" {...defaultProps} />,
      "es",
    )
    const region = container.querySelector('[role="region"]')
    expect(region?.className ?? "").toMatch(/w-\[90vw\]/)
  })

  it("muestra error de plantilla ausente traducido en inglés", async () => {
    vi.mocked(fetchTemplatesList).mockResolvedValue([])
    vi.mocked(fetchTechnicalSheetJson).mockResolvedValue({})

    renderWithIntl(
      <TechnicalSheetPanel enabled {...defaultProps} />,
      "en",
    )

    expect(
      await screen.findByText(
        /There is no document template marked as a technical sheet/i,
      ),
    ).toBeInTheDocument()
  })

  it("con display-copy 429 deja la ficha abierta y un aviso de cupo legible", async () => {
    const quotaErr = Object.assign(new Error("quota"), { status: 429 })
    vi.mocked(fetchTechnicalSheetDisplayCopy).mockRejectedValue(quotaErr)
    vi.mocked(fetchTemplatesList).mockResolvedValue([
      {
        id: 1,
        type: "Document",
        name: "Ficha técnica CV",
        contentTemplate: JSON.stringify({
          version: 1,
          kind: "technical-sheet",
          sections: [
            {
              type: "paragraph",
              title: "Resumen",
              text: "{{candidate.profileSummary}}",
            },
          ],
        }),
        isTechnicalSheet: true,
        isReport: false,
      },
    ])
    vi.mocked(fetchTechnicalSheetJson).mockResolvedValue({
      candidate: {
        firstName: "CARLOS",
        lastName: "FLORES",
        profileSummary: "Perfil de prueba",
      },
    })

    renderWithIntl(<TechnicalSheetPanel enabled {...defaultProps} />, "es")

    expect(
      await screen.findByText(
        /Se alcanzó el cupo diario de corrección/i,
      ),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/RecruiterPortal\.technicalSheet\.proofread\.quota/i),
    ).not.toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByTitle("Ficha técnica")).toBeInTheDocument()
    })
    const iframe = screen.getByTitle("Ficha técnica") as HTMLIFrameElement
    await waitFor(() => {
      const doc = iframe.getAttribute("srcdoc") ?? ""
      expect(doc).toMatch(/Carlos/)
      expect(doc).not.toMatch(/CARLOS/)
    })
  })

  it("mantiene contenido de match/IA verbatim en el preview del iframe", async () => {
    const templateSchema = JSON.stringify({
      version: 1,
      kind: "technical-sheet",
      sections: [
        { type: "paragraph", title: "Match", text: "{{match.positiveReasons}}" },
        { type: "paragraph", title: "Qualitative", text: "{{match.qualitativeReasoning}}" },
        { type: "paragraph", title: "Score", text: "{{match.totalScore}}" },
        { type: "paragraph", title: "Candidate", text: "{{header.fullName}}" },
      ],
    })

    vi.mocked(fetchTemplatesList).mockResolvedValue([
      {
        id: 1,
        type: "Document",
        name: "Ficha técnica CV",
        contentTemplate: templateSchema,
        isTechnicalSheet: true,
        isReport: false,
      },
    ])
    vi.mocked(fetchTechnicalSheetJson).mockResolvedValue({
      firstName: "María",
      lastName: "García",
      match: {
        positiveReasons: aiPositiveReasons,
        qualitativeReasoning: aiQualitativeReasoning,
        totalScore: matchTotalScore,
      },
    })

    renderWithIntl(
      <TechnicalSheetPanel enabled {...defaultProps} />,
      "en",
    )

    await waitFor(() => {
      expect(screen.getByTitle("Technical sheet")).toBeInTheDocument()
    })

    const iframe = screen.getByTitle("Technical sheet") as HTMLIFrameElement
    await waitFor(() => {
      const doc = iframe.getAttribute("srcdoc") ?? ""
      expect(doc).toContain(aiPositiveReasons)
      expect(doc).toContain(aiQualitativeReasoning)
      expect(doc).toContain(matchTotalScore)
      expect(doc).toContain("María García")
    })
  })

  it("sustituye el subtítulo ALL CAPS por el nombre del sheet y notifica al padre", async () => {
    const onDisplayCopySaved = vi.fn()
    const templateSchema = JSON.stringify({
      version: 1,
      kind: "technical-sheet",
      sections: [
        {
          type: "paragraph",
          title: "Candidate",
          text: "{{header.fullName}}",
        },
      ],
    })

    vi.mocked(fetchTechnicalSheetDisplayCopy).mockResolvedValue({
      status: "cached",
      sourceHash: "hash-cached",
      fields: [
        { id: "candidate.firstName", text: "Eduardo" },
        { id: "candidate.lastName", text: "Rodriguez" },
      ],
    })
    vi.mocked(fetchTemplatesList).mockResolvedValue([
      {
        id: 1,
        type: "Document",
        name: "Ficha técnica CV",
        contentTemplate: templateSchema,
        isTechnicalSheet: true,
        isReport: false,
      },
    ])
    vi.mocked(fetchTechnicalSheetJson).mockResolvedValue({
      candidate: {
        firstName: "Eduardo",
        lastName: "Rodriguez",
      },
    })

    renderWithIntl(
      <TechnicalSheetPanel
        enabled
        {...defaultProps}
        candidateLabel="EDUARDO RODRIGUEZ"
        onDisplayCopySaved={onDisplayCopySaved}
      />,
      "es",
    )

    await waitFor(() => {
      expect(screen.getByText("Eduardo Rodriguez")).toBeInTheDocument()
    })
    expect(screen.queryByText("EDUARDO RODRIGUEZ")).not.toBeInTheDocument()
    await waitFor(() => {
      expect(onDisplayCopySaved).toHaveBeenCalled()
    })
  })
})

describe("RecruiterPortal.technicalSheet namespace parity (Etapa 19)", () => {
  it("expone technicalSheet en los 5 idiomas", () => {
    for (const locale of locales) {
      const portal = messagesByLocale[locale].RecruiterPortal as Record<string, unknown>
      expect(
        Object.keys(portal),
        `technicalSheet ausente en ${locale}.json`,
      ).toContain("technicalSheet")
    }
  })
})
