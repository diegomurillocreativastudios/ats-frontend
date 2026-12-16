import { fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { IpipCopyEditor } from "@/components/pruebas/evaluations/ipip-copy-editor"
import * as ai from "@/lib/api/recruiter-assessment-ai-suggestions"
import * as vacancyLinks from "@/lib/api/recruiter-vacancy-assessments"
import * as tests from "@/lib/api/recruiter-assessments-tests"
import type { AssessmentTestDetailView } from "@/lib/api/recruiter-assessments-tests"
import { renderWithIntl } from "../helpers/render-with-intl"

const push = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
}))

vi.mock("@/components/ui/Snackbar", () => ({
  default: ({ open, message }: { open?: boolean; message?: string }) =>
    open ? <div role="status">{message}</div> : null,
}))

vi.mock("@/lib/api/recruiter-assessments-tests", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessments-tests")>()
  return {
    ...actual,
    updateAssessmentTest: vi.fn(),
    publishAssessmentTest: vi.fn(),
    openAssessmentTestDraft: vi.fn(),
    getAssessmentVersionSnapshot: vi.fn(),
  }
})

vi.mock("@/lib/api/recruiter-assessment-ai-suggestions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-assessment-ai-suggestions")>()
  return { ...actual, requestAssessmentAiSuggestion: vi.fn() }
})

vi.mock("@/lib/api/recruiter-vacancy-assessments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/recruiter-vacancy-assessments")>()
  return { ...actual, linkPublishedVersionToVacancy: vi.fn() }
})

const testsMocked = vi.mocked(tests)
const vacancyApi = vi.mocked(vacancyLinks)
const aiMocked = vi.mocked(ai)

const OFFICIAL = "Lee cada frase y responde con sinceridad."

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("api"), { status, body })
}

function detail(overrides: Partial<AssessmentTestDetailView["test"]> = {}): AssessmentTestDetailView {
  const draft = {
    id: "ver-1",
    testId: "t-1",
    versionNumber: 1,
    instructions: OFFICIAL,
    durationMinutes: 11,
    maxAttempts: 1,
    questionIds: ["q-1"],
  }
  return {
    test: {
      id: "t-1",
      title: "Responsabilidad",
      description: "",
      kind: "psychometric",
      lifecycleStatus: "draft",
      draftVersion: 1,
      createdAt: "",
      isContentLocked: true,
      sourceIpipInstrumentVersionId: "iv-1",
      ipipOfficialInstructions: OFFICIAL,
      minimumDurationMinutes: 11,
      ...overrides,
    },
    openDraft: draft,
    versions: [draft],
    currentQuestions: [
      {
        id: "q-1",
        kind: "likert",
        prompt: "Cumplo mis promesas.",
        scaleMin: 1,
        scaleMax: 5,
        dimension: "C",
        reversed: false,
      },
    ],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  testsMocked.updateAssessmentTest.mockResolvedValue(detail().test as never)
})

describe("IpipCopyEditor (T2857)", () => {
  it("shows the official block fixed and the questions read-only", () => {
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    expect(screen.getByText("Fuente oficial IPIP")).toBeInTheDocument()
    expect(screen.getByTestId("ipip-official-instructions")).toHaveTextContent(OFFICIAL)
    expect(screen.getByLabelText("Introducción")).toHaveValue("")
    expect(screen.getByText("Cumplo mis promesas.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /editar|eliminar|regenerar|agregar/i })).not.toBeInTheDocument()
  })

  it("saves intro + \\n\\n + official without locked fields", async () => {
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    fireEvent.change(screen.getByLabelText("Introducción"), { target: { value: "Hola." } })
    fireEvent.click(screen.getByRole("button", { name: /guardar cambios/i }))

    await waitFor(() => expect(testsMocked.updateAssessmentTest).toHaveBeenCalledTimes(1))
    const body = testsMocked.updateAssessmentTest.mock.calls[0]?.[1]
    expect(body).toMatchObject({ instructions: `Hola.\n\n${OFFICIAL}`, durationMinutes: 11 })
    expect(body).not.toHaveProperty("kind")
    expect(body).not.toHaveProperty("questions")
    expect(push).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/t-1")
  })

  it("blocks a duration below the minimum the backend sent", async () => {
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    fireEvent.change(screen.getByLabelText("Duración (minutos)"), { target: { value: "5" } })
    fireEvent.click(screen.getByRole("button", { name: /guardar cambios/i }))

    expect(await screen.findByText("La duración mínima es 11 minutos.")).toBeInTheDocument()
    expect(testsMocked.updateAssessmentTest).not.toHaveBeenCalled()
  })

  it("accepting an AI suggestion saves it with PATCH; discarding never calls the backend", async () => {
    aiMocked.requestAssessmentAiSuggestion.mockResolvedValue({
      description: "Mide la responsabilidad.",
      instructionsIntro: "Gracias por postular.",
      officialInstructions: OFFICIAL,
      instructions: `Gracias por postular.\n\n${OFFICIAL}`,
      model: null,
      promptVersion: "assessment-ipip-copy-v1",
    })
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    // Description only: the intro section stays untouched.
    fireEvent.click(screen.getByRole("button", { name: /sugerir descripción con ia/i }))
    expect(await screen.findAllByTestId("ipip-ai-suggestion")).toHaveLength(1)
    expect(screen.getByText("Mide la responsabilidad.")).toBeInTheDocument()
    expect(screen.queryByText("Gracias por postular.")).not.toBeInTheDocument()

    // Discard → no backend call.
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }))
    expect(testsMocked.updateAssessmentTest).not.toHaveBeenCalled()
    expect(screen.queryByTestId("ipip-ai-suggestion")).not.toBeInTheDocument()

    // Intro: ask, accept → PATCH with the joined instructions.
    fireEvent.click(screen.getByRole("button", { name: /sugerir introducción con ia/i }))
    expect(await screen.findByText("Gracias por postular.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }))
    await waitFor(() =>
      expect(testsMocked.updateAssessmentTest).toHaveBeenCalledWith("t-1", {
        instructions: `Gracias por postular.\n\n${OFFICIAL}`,
      }),
    )
    await waitFor(() => expect(screen.getByLabelText("Introducción")).toHaveValue("Gracias por postular."))
    expect(screen.queryByTestId("ipip-ai-suggestion")).not.toBeInTheDocument()
  })

  it("regenerates only the suggestion it belongs to", async () => {
    aiMocked.requestAssessmentAiSuggestion
      .mockResolvedValueOnce({
        description: "Primera versión.",
        instructionsIntro: "Intro 1.",
        officialInstructions: OFFICIAL,
        instructions: "",
        model: null,
        promptVersion: null,
      })
      .mockResolvedValueOnce({
        description: "Segunda versión.",
        instructionsIntro: "Intro 2.",
        officialInstructions: OFFICIAL,
        instructions: "",
        model: null,
        promptVersion: null,
      })
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    fireEvent.click(screen.getByRole("button", { name: /sugerir descripción con ia/i }))
    expect(await screen.findByText("Primera versión.")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /regenerar/i }))
    fireEvent.click(screen.getByRole("button", { name: "Nueva versión" }))

    expect(await screen.findByText("Segunda versión.")).toBeInTheDocument()
    expect(screen.queryByText("Primera versión.")).not.toBeInTheDocument()
    expect(screen.queryByText(/intro 2/i)).not.toBeInTheDocument()
    expect(aiMocked.requestAssessmentAiSuggestion).toHaveBeenLastCalledWith("t-1", {
      fields: ["description"],
    })
    expect(testsMocked.updateAssessmentTest).not.toHaveBeenCalled()
  })

  it("asks to shorten the text on screen", async () => {
    const reply = (description: string) => ({
      description,
      instructionsIntro: "",
      officialInstructions: OFFICIAL,
      instructions: "",
      model: null,
      promptVersion: null,
    })
    aiMocked.requestAssessmentAiSuggestion
      .mockResolvedValueOnce(reply("Un texto largo de bienvenida."))
      .mockResolvedValueOnce(reply("Bienvenida."))
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    fireEvent.click(screen.getByRole("button", { name: /sugerir descripción con ia/i }))
    expect(await screen.findByText("Un texto largo de bienvenida.")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: /regenerar/i }))
    fireEvent.click(screen.getByRole("button", { name: "Más corto" }))

    expect(await screen.findByText("Bienvenida.")).toBeInTheDocument()
    expect(aiMocked.requestAssessmentAiSuggestion).toHaveBeenLastCalledWith("t-1", {
      fields: ["description"],
      adjust: { mode: "shorter", currentText: "Un texto largo de bienvenida." },
    })
  })

  it("shows its own message with retry when the AI is unavailable", async () => {
    aiMocked.requestAssessmentAiSuggestion.mockRejectedValue(
      apiError(503, { code: "ai_unavailable", message: "Upstream timeout" }),
    )
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)

    fireEvent.click(screen.getByRole("button", { name: /sugerir introducción con ia/i }))

    expect(await screen.findByText("No pudimos generar la sugerencia. Intenta de nuevo.")).toBeInTheDocument()
    expect(screen.queryByText(/upstream timeout/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await waitFor(() => expect(aiMocked.requestAssessmentAiSuggestion).toHaveBeenCalledTimes(2))
  })

  it("asks to open a draft before editing a published copy", async () => {
    const published = detail({ lifecycleStatus: "published" })
    testsMocked.openAssessmentTestDraft.mockResolvedValue(detail())
    renderWithIntl(<IpipCopyEditor initialDetail={{ ...published, openDraft: null }} />)

    expect(screen.getByLabelText("Introducción")).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Abrir borrador" }))

    await waitFor(() => expect(testsMocked.openAssessmentTestDraft).toHaveBeenCalledWith("t-1"))
    await waitFor(() => expect(screen.getByLabelText("Introducción")).not.toBeDisabled())
  })
})

describe("IpipCopyEditor: publicar y vincular al guardar (viene de la biblioteca)", () => {
  it("guarda, publica y vincula la versión a la vacante", async () => {
    testsMocked.publishAssessmentTest.mockResolvedValue({ id: "ver-pub" } as never)
    vacancyApi.linkPublishedVersionToVacancy.mockResolvedValue(null)
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} linkVacancyId="vac-9" />)

    fireEvent.change(screen.getByLabelText("Duración (minutos)"), { target: { value: "20" } })
    fireEvent.click(screen.getByRole("button", { name: /guardar y publicar/i }))

    await waitFor(() => expect(push).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/t-1"))
    expect(testsMocked.updateAssessmentTest.mock.calls[0]?.[1]).not.toHaveProperty("questions")
    expect(testsMocked.publishAssessmentTest).toHaveBeenCalledWith("t-1")
    expect(vacancyApi.linkPublishedVersionToVacancy).toHaveBeenCalledWith("vac-9", "ver-pub")
  })

  it("si falla la publicación avisa y no navega", async () => {
    testsMocked.publishAssessmentTest.mockRejectedValue(apiError(500, {}))
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} linkVacancyId="vac-9" />)

    fireEvent.click(screen.getByRole("button", { name: /guardar y publicar/i }))

    expect(await screen.findByText(/no se pudo publicar y vincular/i)).toBeInTheDocument()
    expect(vacancyApi.linkPublishedVersionToVacancy).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it("sin vacante conserva el botón y el flujo de siempre", () => {
    renderWithIntl(<IpipCopyEditor initialDetail={detail()} />)
    expect(screen.getByRole("button", { name: /guardar cambios/i })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /guardar y publicar/i })).not.toBeInTheDocument()
  })
})

