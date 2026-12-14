import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { VacancyPsychometricProfileSection } from "@/components/rrhh/psychometric-profile/vacancy-psychometric-profile-section"
import {
  normalizeVacancyPsychometricProfile,
  type VacancyPsychometricProfile,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"
import esMessages from "@/messages/es.json"

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  draft: vi.fn(),
  recommend: vi.fn(),
  remove: vi.fn(),
  stop: vi.fn(),
  autoAssign: vi.fn(),
  stages: vi.fn(),
  confirm: vi.fn(),
  suggest: vi.fn(),
}))

vi.mock("@/lib/api/recruiter-vacancy-psychometric-profile", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/recruiter-vacancy-psychometric-profile")>(
    "@/lib/api/recruiter-vacancy-psychometric-profile",
  )
  return {
    ...actual,
    getVacancyPsychometricProfile: mocks.get,
    requestPsychometricAiDraft: mocks.draft,
    requestPsychometricTestRecommendation: mocks.recommend,
    removePsychometricProfileTest: mocks.remove,
    deactivateVacancyAssessmentLink: mocks.stop,
    confirmPsychometricDraft: mocks.confirm,
  }
})

vi.mock("@/lib/api/recruiter-assessment-stage-send", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/recruiter-assessment-stage-send")>(
    "@/lib/api/recruiter-assessment-stage-send",
  )
  return { ...actual, setVacancyAssessmentAutoAssign: mocks.autoAssign }
})

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterStages: mocks.stages,
}))

vi.mock("@/lib/api/recruiter-assessment-ai-suggestions", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/recruiter-assessment-ai-suggestions")>(
    "@/lib/api/recruiter-assessment-ai-suggestions",
  )
  return { ...actual, requestAssessmentAiSuggestion: mocks.suggest }
})

const VACANCY = "v-1"

const STAGES = [
  { id: "s-int", name: "Entrevista", order: 3, orderIndex: 3, final: false, isHiredStage: false },
  { id: "s-scr", name: "Filtro", order: 1, orderIndex: 1, final: false, isHiredStage: false },
  { id: "s-hired", name: "Contratado", order: 5, orderIndex: 5, final: true, isHiredStage: true },
  { id: "s-rej", name: "Rechazado", order: 6, orderIndex: 6, final: true, isHiredStage: false },
]

const version = (over: Record<string, unknown> = {}) => ({
  id: "ver-1",
  version: 1,
  status: "draft",
  requestText: "responsable",
  description: "Buscamos una persona responsable.",
  traits: [{ key: "responsabilidad", name: "Responsabilidad", description: null, expectedLevels: ["high"], rationale: null }],
  outOfScope: [],
  isAiGenerated: true,
  concurrencyStamp: "stamp-1",
  ...over,
})

const test = (over: Record<string, unknown> = {}) => ({
  linkId: "l1",
  testId: "t1",
  testVersionId: "tv1",
  title: "Prueba de responsabilidad",
  itemCount: 24,
  durationMinutes: 10,
  maxAttempts: 1,
  isActive: true,
  autoAssign: false,
  sent: false,
  mappings: [],
  ...over,
})

function dto(over: Record<string, unknown> = {}): VacancyPsychometricProfile {
  const profile = normalizeVacancyPsychometricProfile({
    vacancyId: VACANCY,
    editable: true,
    draft: null,
    current: null,
    tests: [],
    uncoveredTraits: [],
    recommendation: null,
    testsReviewSuggested: false,
    ...over,
  })
  if (!profile) throw new Error("fixture inválido")
  return profile
}

function renderSection(props: { readOnly?: boolean; onTestsChanged?: () => void } = {}) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <VacancyPsychometricProfileSection vacancyId={VACANCY} {...props} />
    </NextIntlClientProvider>,
  )
}

const apiError = (status: number, body: unknown) => Object.assign(new Error("x"), { status, body })

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset()
  mocks.stages.mockResolvedValue(STAGES)
})

describe("VacancyPsychometricProfileSection", () => {
  it("sin perfil muestra el campo de texto y pide la sugerencia con el texto escrito", async () => {
    mocks.get.mockResolvedValue(dto())
    mocks.draft.mockResolvedValue(dto({ draft: version() }))
    renderSection()

    const textarea = await screen.findByLabelText("¿Qué perfil psicométrico buscas para esta vacante?")
    const button = screen.getByRole("button", { name: "Sugerir perfil con IA" })
    expect(button).toBeDisabled()

    fireEvent.change(textarea, { target: { value: "  alto sentido de responsabilidad  " } })
    expect(button).toBeEnabled()
    fireEvent.click(button)

    await waitFor(() =>
      expect(mocks.draft).toHaveBeenCalledWith(VACANCY, { requestText: "alto sentido de responsabilidad", concurrencyStamp: null }),
    )
    expect(await screen.findByTestId("psychometric-draft-preview")).toBeInTheDocument()
    expect(screen.getByText("Sugerencia generada por IA; revísala antes de confirmar.")).toBeInTheDocument()
    expect(screen.getByText("Esperado: Alto")).toBeInTheDocument()
  })

  it("not_psychometric muestra el mensaje por código, lo que quedó fuera y conserva el texto", async () => {
    mocks.get.mockResolvedValue(dto())
    mocks.draft.mockRejectedValue(
      apiError(422, {
        error: "mensaje del back",
        code: "not_psychometric",
        outOfScope: [{ text: "que sepa Excel", reason: "Valídalo en la prueba técnica." }],
      }),
    )
    renderSection()

    const textarea = await screen.findByLabelText("¿Qué perfil psicométrico buscas para esta vacante?")
    fireEvent.change(textarea, { target: { value: "que sepa Excel" } })
    fireEvent.click(screen.getByRole("button", { name: "Sugerir perfil con IA" }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Este campo es solo para rasgos de personalidad")
    expect(alert).toHaveTextContent("que sepa Excel")
    expect(alert).not.toHaveTextContent("mensaje del back")
    expect(textarea).toHaveValue("que sepa Excel")
  })

  it("con 503 ai_unavailable ofrece reintentar", async () => {
    mocks.get.mockResolvedValue(dto())
    mocks.draft.mockRejectedValueOnce(apiError(503, { code: "ai_unavailable" })).mockResolvedValueOnce(dto({ draft: version() }))
    renderSection()

    fireEvent.change(await screen.findByLabelText("¿Qué perfil psicométrico buscas para esta vacante?"), {
      target: { value: "responsable" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Sugerir perfil con IA" }))

    expect(await screen.findByText("La IA no pudo responder. Intenta de nuevo.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    expect(await screen.findByTestId("psychometric-draft-preview")).toBeInTheDocument()
  })

  it("stale_profile recarga el estado actual", async () => {
    mocks.get.mockResolvedValueOnce(dto({ draft: version() })).mockResolvedValueOnce(dto({ draft: version({ version: 2 }) }))
    mocks.draft.mockRejectedValue(apiError(409, { code: "stale_profile" }))
    renderSection()

    fireEvent.click(await screen.findByRole("button", { name: "Regenerar" }))
    expect(await screen.findByText("Otra persona cambió el perfil. Mostramos la versión actual.")).toBeInTheDocument()
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
    expect(await screen.findByText("Vista previa del perfil (versión 2)")).toBeInTheDocument()
  })

  it("con perfil confirmado y pruebas: quitar solo si no se envió, dejar de enviar si ya se envió", async () => {
    mocks.get.mockResolvedValue(
      dto({
        current: version({ status: "confirmed" }),
        tests: [
          test({ linkId: "ready", testId: "a", title: "Lista" }),
          test({ linkId: "sent", testId: "b", title: "Enviada", sent: true }),
        ],
      }),
    )
    renderSection()

    expect(await screen.findByText("Lista")).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Quitar" })).toHaveLength(1)
    expect(screen.getAllByRole("button", { name: "Dejar de enviar a candidatos nuevos" })).toHaveLength(1)
    expect(screen.getByText("Lista para enviarse")).toBeInTheDocument()
    expect(screen.getByText("Ya enviada")).toBeInTheDocument()
  })

  it("cambiar el envío automático usa el endpoint existente y recarga", async () => {
    mocks.get.mockResolvedValue(dto({ current: version({ status: "confirmed" }), tests: [test()] }))
    mocks.autoAssign.mockResolvedValue({ linkId: "l1", autoAssign: true, autoAssignStageId: null, effectiveStage: null })
    renderSection()

    fireEvent.click(await screen.findByLabelText("Enviar automáticamente cuando el candidato entre a"))
    await waitFor(() => expect(mocks.autoAssign).toHaveBeenCalledWith(VACANCY, "l1", { autoAssign: true }))
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2))
  })

  it("elegir etapa manda autoAssign true con stageId y solo ofrece etapas elegibles", async () => {
    mocks.get.mockResolvedValue(dto({ current: version({ status: "confirmed" }), tests: [test({ autoAssign: true })] }))
    mocks.autoAssign.mockResolvedValue({ linkId: "l1", autoAssign: true, autoAssignStageId: "s-int", effectiveStage: { id: "s-int", name: "Entrevista" } })
    renderSection()

    const select = await screen.findByLabelText("Etapa de envío automático")
    await waitFor(() => expect(screen.getByRole("option", { name: "Entrevista" })).toBeInTheDocument())
    expect(screen.queryByRole("option", { name: "Contratado" })).not.toBeInTheDocument()
    expect(screen.queryByRole("option", { name: "Rechazado" })).not.toBeInTheDocument()
    fireEvent.change(select, { target: { value: "s-int" } })
    await waitFor(() =>
      expect(mocks.autoAssign).toHaveBeenCalledWith(VACANCY, "l1", { autoAssign: true, stageId: "s-int" }),
    )
  })

  it("testsReviewSuggested muestra la pregunta y 'Analizar de nuevo' pide la recomendación", async () => {
    mocks.get.mockResolvedValue(
      dto({ current: version({ status: "confirmed" }), tests: [test()], testsReviewSuggested: true }),
    )
    mocks.recommend.mockResolvedValue(dto({ current: version({ status: "confirmed" }), tests: [test()] }))
    renderSection()

    expect(await screen.findByText("El perfil cambió. ¿Quieres analizar de nuevo las pruebas recomendadas?")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Analizar de nuevo" }))
    await waitFor(() => expect(mocks.recommend).toHaveBeenCalledWith(VACANCY))
    await waitFor(() =>
      expect(screen.queryByText("El perfil cambió. ¿Quieres analizar de nuevo las pruebas recomendadas?")).not.toBeInTheDocument(),
    )
  })

  it("'Ahora no' oculta el aviso sin llamar a la IA", async () => {
    mocks.get.mockResolvedValue(
      dto({ current: version({ status: "confirmed" }), tests: [test()], testsReviewSuggested: true }),
    )
    renderSection()

    fireEvent.click(await screen.findByRole("button", { name: "Ahora no" }))
    expect(screen.queryByText(/El perfil cambió/)).not.toBeInTheDocument()
    expect(mocks.recommend).not.toHaveBeenCalled()
  })

  it("avisa los rasgos que ninguna prueba mide", async () => {
    mocks.get.mockResolvedValue(
      dto({
        current: version({ status: "confirmed" }),
        tests: [test()],
        uncoveredTraits: [{ traitKey: "calma", traitName: "Calma bajo presión" }],
      }),
    )
    renderSection()
    expect(await screen.findByText("La comparación no incluirá: Calma bajo presión.")).toBeInTheDocument()
  })

  it("editable=false deja todo en solo lectura", async () => {
    mocks.get.mockResolvedValue(
      dto({ editable: false, current: version({ status: "confirmed" }), tests: [test(), test({ linkId: "s", testId: "s", sent: true })] }),
    )
    renderSection()

    expect(await screen.findByText(/solo lectura/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Quitar" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Recomendar pruebas" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Editar a mano" })).not.toBeInTheDocument()
  })

  it("la recomendación pide minutos mínimos y manda solo autoAssign en pruebas ya vinculadas", async () => {
    mocks.get.mockResolvedValue(
      dto({
        current: version({ status: "confirmed" }),
        recommendation: {
          profileVersion: 1,
          summary: "Una prueba.",
          tests: [
            { testId: "n", title: "Nueva", isTemplate: true, state: "available", itemCount: 24, minimumMinutes: 6, minutes: 6, maxAttempts: 1, mappings: [] },
          ],
          uncovered: [],
          totalMinutes: 6,
          maxTotalMinutes: 45,
          exceedsMaxMinutes: false,
          generatedAtUtc: "2026-12-01T12:00:00Z",
        },
      }),
    )
    renderSection()

    fireEvent.click(await screen.findByRole("checkbox", { name: /Nueva/ }))
    const minutes = await screen.findByLabelText("Minutos")
    fireEvent.change(minutes, { target: { value: "3" } })
    expect(screen.getByText("Debe ser al menos 6 min.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Usar pruebas" })).toBeDisabled()

    fireEvent.change(minutes, { target: { value: "8" } })
    expect(screen.getByRole("button", { name: "Usar pruebas" })).toBeEnabled()
  })

  it("una prueba ya vinculada de la recomendación no se puede marcar", async () => {
    mocks.get.mockResolvedValue(
      dto({
        current: version({ status: "confirmed" }),
        tests: [test()],
        recommendation: {
          profileVersion: 1,
          summary: "Una prueba.",
          tests: [
            { testId: "t1", title: "Vinculada", isTemplate: true, state: "linked", linkId: "l1", itemCount: 24, minimumMinutes: 6, minutes: 6, maxAttempts: 1, mappings: [] },
          ],
          uncovered: [],
          totalMinutes: 6,
          maxTotalMinutes: 45,
          exceedsMaxMinutes: false,
          generatedAtUtc: "2026-12-01T12:00:00Z",
        },
      }),
    )
    renderSection()

    expect(await screen.findByRole("checkbox", { name: /Vinculada/ })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Usar pruebas" })).toBeDisabled()
  })

  it("avisa a la pantalla cuando cambian las pruebas vinculadas", async () => {
    const onTestsChanged = vi.fn()
    mocks.get
      .mockResolvedValueOnce(dto({ current: version({ status: "confirmed" }), tests: [test()] }))
      .mockResolvedValueOnce(dto({ current: version({ status: "confirmed" }), tests: [test({ autoAssign: true }), test({ linkId: "l2", testId: "t2", title: "Otra" })] }))
    mocks.autoAssign.mockResolvedValue({ linkId: "l1", autoAssign: true, autoAssignStageId: null, effectiveStage: null })
    renderSection({ onTestsChanged })

    fireEvent.click(await screen.findByLabelText("Enviar automáticamente cuando el candidato entre a"))
    await waitFor(() => expect(onTestsChanged).toHaveBeenCalledTimes(1))
  })

  it("redacta la introducción con IA sobre una plantilla y la usa en el campo", async () => {
    mocks.get.mockResolvedValue(
      dto({
        current: version({ status: "confirmed" }),
        recommendation: {
          profileVersion: 1,
          summary: "Una prueba.",
          tests: [
            { testId: "n", title: "Nueva", isTemplate: true, state: "available", itemCount: 24, minimumMinutes: 6, minutes: 6, maxAttempts: 1, mappings: [] },
          ],
          uncovered: [],
          totalMinutes: 6,
          maxTotalMinutes: 45,
          exceedsMaxMinutes: false,
          generatedAtUtc: "2026-12-01T12:00:00Z",
        },
      }),
    )
    mocks.suggest.mockResolvedValueOnce({ instructionsIntro: "Gracias por postularte." }).mockResolvedValueOnce({ instructionsIntro: "Texto más largo." })
    renderSection()

    fireEvent.click(await screen.findByRole("checkbox", { name: /Nueva/ }))
    fireEvent.click(await screen.findByRole("button", { name: "Redactar con IA" }))
    await waitFor(() =>
      expect(mocks.suggest).toHaveBeenCalledWith("n", { vacancyId: VACANCY, fields: ["instructionsIntro"] }),
    )
    expect(await screen.findByText("Gracias por postularte.")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Más largo" }))
    await waitFor(() =>
      expect(mocks.suggest).toHaveBeenLastCalledWith("n", {
        vacancyId: VACANCY,
        fields: ["instructionsIntro"],
        adjust: { mode: "longer", currentText: "Gracias por postularte." },
      }),
    )
    fireEvent.click(await screen.findByRole("button", { name: "Usar este texto" }))
    expect(screen.getByLabelText(/Introducción para el candidato/)).toHaveValue("Texto más largo.")
  })
})
