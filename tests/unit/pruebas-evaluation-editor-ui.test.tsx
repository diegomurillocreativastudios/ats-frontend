import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationEditor } from "@/components/pruebas/evaluations/pruebas-evaluation-editor"
import esMessages from "@/messages/es.json"
import type { AssessmentTestDetailView } from "@/lib/api/recruiter-assessments-tests"

const createAssessmentTest = vi.fn()
const updateAssessmentTest = vi.fn()
const getAssessmentTestDetail = vi.fn()
const createAssessmentQuestion = vi.fn()
const openAssessmentTestDraft = vi.fn()
const publishAssessmentTest = vi.fn()
const deleteAssessmentQuestion = vi.fn()
const reorderAssessmentQuestions = vi.fn()
const getAssessmentVersionSnapshot = vi.fn()
const listRecruiterCompanies = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-tests", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-tests")
  >("@/lib/api/recruiter-assessments-tests")
  return {
    ...actual,
    createAssessmentTest: (...args: unknown[]) => createAssessmentTest(...args),
    updateAssessmentTest: (...args: unknown[]) => updateAssessmentTest(...args),
    getAssessmentTestDetail: (...args: unknown[]) =>
      getAssessmentTestDetail(...args),
    createAssessmentQuestion: (...args: unknown[]) =>
      createAssessmentQuestion(...args),
    openAssessmentTestDraft: (...args: unknown[]) =>
      openAssessmentTestDraft(...args),
    publishAssessmentTest: (...args: unknown[]) =>
      publishAssessmentTest(...args),
    deleteAssessmentQuestion: (...args: unknown[]) =>
      deleteAssessmentQuestion(...args),
    reorderAssessmentQuestions: (...args: unknown[]) =>
      reorderAssessmentQuestions(...args),
    getAssessmentVersionSnapshot: (...args: unknown[]) =>
      getAssessmentVersionSnapshot(...args),
  }
})

const replaceMock = vi.fn()
const pushMock = vi.fn()

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterCompanies: (...args: unknown[]) => listRecruiterCompanies(...args),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
  }),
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
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

function choiceQuestion(id: string, prompt: string) {
  return {
    id,
    kind: "single_choice" as const,
    prompt,
    options: [
      { id: `${id}-a`, label: "A" },
      { id: `${id}-b`, label: "B" },
    ],
    correctOptionId: `${id}-a`,
    points: 1,
  }
}

function openDraftDetail(
  questions: AssessmentTestDetailView["currentQuestions"],
): AssessmentTestDetailView {
  const questionIds = questions.map((question) => question.id)
  const version = {
    id: "vd",
    testId: "t-draft",
    versionNumber: 1,
    instructions: "Lee",
    durationMinutes: 45,
    maxAttempts: 1,
    questionIds,
  }
  return {
    test: {
      id: "t-draft",
      title: "Borrador",
      description: "Desc",
      kind: "technical",
      lifecycleStatus: "draft",
      draftVersion: 1,
      createdAt: "2026-10-01T00:00:00Z",
    },
    openDraft: version,
    versions: [version],
    currentQuestions: questions,
  }
}

function publishedDetail(): AssessmentTestDetailView {
  return {
    test: {
      id: "t-pub",
      title: "Razonamiento lógico",
      description: "Desc",
      kind: "technical",
      lifecycleStatus: "published",
      draftVersion: 1,
      createdAt: "2026-09-01T00:00:00Z",
    },
    openDraft: null,
    versions: [
      {
        id: "v1",
        testId: "t-pub",
        versionNumber: 1,
        instructions: "Lee",
        durationMinutes: 45,
        maxAttempts: 1,
        publishedAt: "2026-09-01T00:00:00Z",
        questionIds: ["q1"],
      },
    ],
    currentQuestions: [
      {
        id: "q1",
        kind: "single_choice",
        prompt: "Q1",
        options: [
          { id: "a", label: "A" },
          { id: "b", label: "B" },
        ],
        correctOptionId: "a",
        points: 1,
      },
    ],
  }
}

function draftAfterClone(): AssessmentTestDetailView {
  const base = publishedDetail()
  return {
    test: { ...base.test, lifecycleStatus: "draft" },
    openDraft: {
      id: "vd",
      testId: "t-pub",
      versionNumber: 1,
      instructions: "Lee",
      durationMinutes: 45,
      maxAttempts: 1,
      questionIds: ["q1"],
    },
    versions: [
      ...base.versions,
      {
        id: "vd",
        testId: "t-pub",
        versionNumber: 1,
        instructions: "Lee",
        durationMinutes: 45,
        maxAttempts: 1,
        questionIds: ["q1"],
      },
    ],
    currentQuestions: base.currentQuestions,
  }
}

function renderEditor(
  props: {
    mode: "create" | "edit"
    testId?: string
    presentation?: "page" | "modal"
    onRequestClose?: () => void
    onPersisted?: (notice: { published: boolean }) => void
  } = { mode: "create" },
) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasEvaluationEditor {...props} />
    </NextIntlClientProvider>,
  )
}

async function saveFromHere() {
  for (let step = 0; step < 4; step += 1) {
    if (screen.queryByRole("button", { name: "Guardar" })) break
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  }
  fireEvent.click(await screen.findByRole("button", { name: "Guardar" }))
}

beforeEach(() => {
  replaceMock.mockReset()
  pushMock.mockReset()
  createAssessmentTest.mockReset()
  updateAssessmentTest.mockReset()
  getAssessmentTestDetail.mockReset()
  createAssessmentQuestion.mockReset()
  openAssessmentTestDraft.mockReset()
  publishAssessmentTest.mockReset()
  deleteAssessmentQuestion.mockReset()
  reorderAssessmentQuestions.mockReset()
  getAssessmentVersionSnapshot.mockReset()
  getAssessmentVersionSnapshot.mockResolvedValue({
    version: {
      id: "vd",
      testId: "t-new",
      versionNumber: 1,
      instructions: "",
      durationMinutes: 45,
      maxAttempts: 1,
      questionIds: [],
    },
    questions: [],
  })
  listRecruiterCompanies.mockReset()
  listRecruiterCompanies.mockResolvedValue([
    { id: "co-1", name: "Una", isActive: true },
  ])

  createAssessmentTest.mockImplementation(
    async (input: {
      title: string
      description: string
      instructions?: string
      durationMinutes?: number
      maxAttempts?: number
      questions?: Array<Record<string, unknown>>
    }) => {
      const posted = input.questions ?? []
      const currentQuestions = posted.map((question, index) => ({
        ...question,
        id: `srv-${index + 1}`,
        versionQuestionId: `vq-${index + 1}`,
      }))
      const openDraft = {
        id: "v-new",
        testId: "t-new",
        versionNumber: 1,
        instructions: input.instructions ?? "",
        durationMinutes: input.durationMinutes ?? 45,
        maxAttempts: input.maxAttempts ?? 1,
        questionIds: currentQuestions.map((question) => question.id),
      }
      return {
        test: {
          id: "t-new",
          title: input.title,
          description: input.description,
          kind: "technical",
          lifecycleStatus: "draft",
          draftVersion: 1,
          createdAt: "2026-10-14T00:00:00Z",
        },
        openDraft,
        versions: [openDraft],
        currentQuestions,
      }
    },
  )
  createAssessmentQuestion.mockImplementation(
    async (_testId: string, question: Record<string, unknown>) => ({
      ...question,
      id: "srv-extra",
      versionQuestionId: "vq-extra",
    }),
  )
  updateAssessmentTest.mockImplementation(
    async (
      id: string,
      input: {
        title?: string
        description?: string
        instructions?: string
        durationMinutes?: number
        maxAttempts?: number
        questions?: Array<{ id?: string; prompt?: string }>
        serverQuestionIds?: Set<string>
      },
    ) => {
      const known = input.serverQuestionIds ?? new Set<string>()
      const currentQuestions = (input.questions ?? []).map((question, index) => {
        const serverId =
          question.id && known.has(question.id) ? question.id : `srv-${index + 1}`
        return {
          ...question,
          id: serverId,
          versionQuestionId: `vq-${serverId}`,
        }
      })
      const openDraft = {
        id: "vd",
        testId: id,
        versionNumber: 1,
        instructions: input.instructions ?? "",
        durationMinutes: input.durationMinutes ?? 45,
        maxAttempts: input.maxAttempts ?? 1,
        questionIds: currentQuestions.map((question) => question.id),
      }
      return {
        test: {
          id,
          title: input.title ?? "Prueba técnica demo",
          description: input.description ?? "Descripción",
          kind: "technical" as const,
          lifecycleStatus: "draft" as const,
          draftVersion: 1,
          createdAt: "2026-10-14T00:00:00Z",
        },
        openDraft,
        versions: [openDraft],
        currentQuestions,
      }
    },
  )
  getAssessmentTestDetail.mockResolvedValue({
    test: {
      id: "t-new",
      title: "Prueba técnica demo",
      description: "Descripción",
      kind: "technical",
      lifecycleStatus: "draft",
      draftVersion: 0,
      createdAt: "2026-10-14T00:00:00Z",
    },
    openDraft: {
      id: "vd",
      testId: "t-new",
      versionNumber: 1,
      instructions: "Lee con calma.",
      durationMinutes: 45,
      maxAttempts: 1,
      questionIds: [],
    },
    versions: [],
    currentQuestions: [],
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("PruebasEvaluationEditor UI", () => {
  it("blocks next on empty info and saves a draft after filling required fields", async () => {
    renderEditor({ mode: "create" })

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Nueva evaluación" }),
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Escribe un nombre.")
    expect(alert).toHaveTextContent("Escribe una descripción.")
    expect(screen.getByLabelText("Nombre").closest("div")).not.toHaveTextContent(
      "Escribe un nombre.",
    )

    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Prueba técnica demo" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Descripción de demostración" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    await waitFor(() => {
      expect(screen.getByLabelText("Instrucciones")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Instrucciones"), {
      target: { value: "Lee con calma." },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    await waitFor(() => {
      expect(screen.getByText("Preguntas de la evaluación")).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))

    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Cuál es la capital de Francia?" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "París" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "Lyon" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))

    await waitFor(() => {
      expect(screen.getByText("¿Cuál es la capital de Francia?")).toBeInTheDocument()
    })
    expect(createAssessmentQuestion).not.toHaveBeenCalled()

    await saveFromHere()

    await waitFor(() => {
      expect(createAssessmentTest).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Prueba técnica demo",
          instructions: "Lee con calma.",
          questions: [
            expect.objectContaining({
              prompt: "¿Cuál es la capital de Francia?",
            }),
          ],
        }),
      )
    })
    expect(pushMock).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/t-new")
    expect(replaceMock).not.toHaveBeenCalled()
    expect(updateAssessmentTest).not.toHaveBeenCalled()
    expect(getAssessmentTestDetail).not.toHaveBeenCalled()
    expect(createAssessmentQuestion).not.toHaveBeenCalled()
    expect(createAssessmentTest.mock.calls[0]?.[0]).not.toHaveProperty(
      "ownerCompanyId",
    )

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
    await screen.findByText("Preguntas de la evaluación")

    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
    const secondDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(secondDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Cuál es la capital de España?" },
    })
    fireEvent.change(within(secondDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "Madrid" },
    })
    fireEvent.change(within(secondDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "Sevilla" },
    })
    fireEvent.click(within(secondDialog).getByRole("button", { name: "Guardar" }))

    await waitFor(() => {
      expect(screen.getByText("¿Cuál es la capital de España?")).toBeInTheDocument()
    })

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalledTimes(1)
    })
    expect(createAssessmentTest).toHaveBeenCalledTimes(1)
    expect(createAssessmentQuestion).not.toHaveBeenCalled()
    expect(getAssessmentTestDetail).not.toHaveBeenCalled()
    expect(reorderAssessmentQuestions).not.toHaveBeenCalled()
    const secondSave = updateAssessmentTest.mock.calls[0]?.[1] as {
      questions: Array<{ id: string; prompt: string }>
      serverQuestionIds: Set<string>
    }
    expect(secondSave.questions).toHaveLength(2)
    expect(secondSave.questions[0]?.prompt).toBe("¿Cuál es la capital de Francia?")
    expect(secondSave.serverQuestionIds.has(secondSave.questions[0]!.id)).toBe(
      true,
    )
    expect(secondSave.questions[1]?.prompt).toBe("¿Cuál es la capital de España?")
    expect(secondSave.serverQuestionIds.has(secondSave.questions[1]!.id)).toBe(
      false,
    )
  })

  it("shows the title, instructions label, and instructions text on preview", async () => {
    renderEditor({ mode: "create" })

    await waitFor(() => {
      expect(screen.getByLabelText("Nombre")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Prueba técnica demo" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Descripción de demostración" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    const instructions = await screen.findByLabelText("Instrucciones")
    fireEvent.change(instructions, { target: { value: "Lee con calma." } })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    await screen.findByText("Preguntas de la evaluación")
    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))

    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Cuál es la capital de Francia?" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "París" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "Lyon" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))

    await screen.findByText("¿Cuál es la capital de Francia?")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    expect(
      await screen.findByRole("heading", { name: "Prueba técnica demo" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Instrucciones")).toBeInTheDocument()
    expect(screen.getByText("Lee con calma.")).toBeInTheDocument()
    expect(screen.getByText("Lee con calma.")).not.toHaveTextContent(
      "Prueba técnica demo",
    )
  })

  it("sends the selected company when the recruiter has several", async () => {
    listRecruiterCompanies.mockResolvedValue([
      { id: "co-1", name: "Uno", isActive: true },
      { id: "co-2", name: "Dos", isActive: true },
    ])
    renderEditor({ mode: "create" })

    const company = await screen.findByLabelText("Empresa")
    expect(company).toHaveValue("co-1")
    fireEvent.change(company, { target: { value: "co-2" } })
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Con empresa" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Desc" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    const instructions = await screen.findByLabelText("Instrucciones")
    fireEvent.change(instructions, { target: { value: "Lee." } })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Preguntas de la evaluación")
    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Listo?" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "Sí" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "No" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("¿Listo?")
    await saveFromHere()

    await waitFor(() => {
      expect(createAssessmentTest).toHaveBeenCalledWith(
        expect.objectContaining({ ownerCompanyId: "co-2" }),
      )
    })
    expect(updateAssessmentTest).not.toHaveBeenCalled()
  })

  it("keeps form values when save fails", async () => {
    createAssessmentTest.mockRejectedValueOnce(new Error("boom"))
    renderEditor({ mode: "create" })

    await waitFor(() => {
      expect(screen.getByLabelText("Nombre")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Conservar título" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Conservar descripción" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    const instructions = await screen.findByLabelText("Instrucciones")
    fireEvent.change(instructions, { target: { value: "Lee." } })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Preguntas de la evaluación")
    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Listo?" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "Sí" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "No" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("¿Listo?")
    await saveFromHere()

    await waitFor(() => {
      expect(screen.getByText("boom")).toBeInTheDocument()
    })
    expect(screen.getByText("Conservar título")).toBeInTheDocument()
    expect(pushMock).not.toHaveBeenCalled()
    expect(replaceMock).not.toHaveBeenCalled()
  })

  it("keeps a modal draft on the list and reports that it was saved", async () => {
    const onPersisted = vi.fn()
    renderEditor({
      mode: "create",
      presentation: "modal",
      onPersisted,
    })

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "Nueva evaluación" }),
      ).toBeInTheDocument()
    })

    expect(screen.getByText(/Paso 1 de 5/)).toBeInTheDocument()
    expect(within(screen.getByRole("dialog")).getByRole("document")).toHaveClass(
      "h-[calc(100dvh-6rem)]",
      "max-w-[calc(100vw-6rem)]",
    )
    expect(screen.getByRole("button", { name: "Siguiente" })).toHaveClass(
      "bg-vo-purple",
    )
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Prueba técnica demo" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Descripción de demostración" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    const instructions = await screen.findByLabelText("Instrucciones")
    fireEvent.change(instructions, { target: { value: "Lee con calma." } })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Preguntas de la evaluación")
    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "¿Listo?" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "Sí" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "No" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("¿Listo?")
    await saveFromHere()

    await waitFor(() => {
      expect(onPersisted).toHaveBeenCalledWith({ published: false })
    })
    expect(replaceMock).not.toHaveBeenCalled()
    expect(pushMock).not.toHaveBeenCalled()
    expect(
      screen.getByRole("dialog", { name: "Nueva evaluación" }),
    ).toBeInTheDocument()
  })

  it("asks to clone when editing a published test", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(publishedDetail())
    openAssessmentTestDraft.mockResolvedValueOnce(draftAfterClone())

    renderEditor({ mode: "edit", testId: "t-pub" })

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", {
          name: /Crear borrador desde la versión publicada/i,
        }),
      ).toBeInTheDocument()
    })

    const dialog = screen.getByRole("dialog")
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Crear borrador" }),
    )

    await waitFor(() => {
      expect(openAssessmentTestDraft).toHaveBeenCalledWith("t-pub")
      expect(
        screen.getByText("Se creó un borrador a partir de la versión publicada."),
      ).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(screen.getByLabelText("Nombre")).toHaveValue("Razonamiento lógico")
    })
  })

  it("shows not found for archived evaluations", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce({
      test: {
        id: "t-arch",
        title: "Archived",
        description: "x",
        kind: "technical",
        lifecycleStatus: "archived",
        draftVersion: 1,
        createdAt: "2026-01-01T00:00:00Z",
      },
      openDraft: null,
      versions: [],
      currentQuestions: [],
    })

    renderEditor({ mode: "edit", testId: "t-arch" })

    await waitFor(() => {
      expect(screen.getByText("Evaluación no encontrada")).toBeInTheDocument()
    })
  })

  it("shows the saved prompt and enables edit when the detail has only ids", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce({
      test: {
        id: "t-edit",
        title: "Prueba 3",
        description: "Desc",
        kind: "technical",
        lifecycleStatus: "draft",
        draftVersion: 1,
        createdAt: "2026-10-01T00:00:00Z",
      },
      openDraft: {
        id: "vd",
        testId: "t-edit",
        versionNumber: 1,
        instructions: "Lee con calma.",
        durationMinutes: 45,
        maxAttempts: 1,
        questionIds: ["q-missing"],
      },
      versions: [
        {
          id: "vd",
          testId: "t-edit",
          versionNumber: 1,
          instructions: "Lee con calma.",
          durationMinutes: 45,
          maxAttempts: 1,
          questionIds: ["q-missing"],
        },
      ],
      currentQuestions: [],
    })
    getAssessmentVersionSnapshot.mockResolvedValueOnce({
      version: {
        id: "vd",
        testId: "t-edit",
        versionNumber: 1,
        instructions: "Lee con calma.",
        durationMinutes: 45,
        maxAttempts: 1,
        questionIds: ["q1"],
      },
      questions: [
        {
          id: "q1",
          kind: "single_choice",
          prompt: "Pregunta 1",
          options: [
            { id: "a", label: "Sí" },
            { id: "b", label: "No" },
          ],
          correctOptionId: "a",
          points: 1,
        },
      ],
    })

    renderEditor({ mode: "edit", testId: "t-edit" })

    await screen.findByLabelText("Nombre")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByLabelText("Instrucciones")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))

    expect(await screen.findByText("Pregunta 1")).toBeInTheDocument()
    expect(screen.queryByText("q-missing")).not.toBeInTheDocument()
    expect(screen.queryByText(/Incompatible/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Editar" })).toBeEnabled()
  })

  it("saves a published test in the modal with one patch", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(publishedDetail())
    openAssessmentTestDraft.mockResolvedValueOnce(draftAfterClone())

    renderEditor({
      mode: "edit",
      testId: "t-pub",
      presentation: "modal",
    })

    const dialog = await screen.findByRole("dialog", {
      name: "Editar evaluación",
    })
    expect(
      screen.queryByRole("dialog", {
        name: /Crear borrador desde la versión publicada/i,
      }),
    ).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue(
      "Razonamiento lógico",
    )
    expect(openAssessmentTestDraft).not.toHaveBeenCalled()

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalledWith(
        "t-pub",
        expect.objectContaining({
          title: "Razonamiento lógico",
          questions: [expect.objectContaining({ id: "q1", prompt: "Q1" })],
        }),
      )
    })
    const payload = updateAssessmentTest.mock.calls[0]?.[1] as {
      serverQuestionIds: Set<string>
    }
    expect(payload.serverQuestionIds.has("q1")).toBe(true)
    expect(openAssessmentTestDraft).not.toHaveBeenCalled()
    expect(replaceMock).not.toHaveBeenCalled()
    expect(pushMock).not.toHaveBeenCalled()
  })

  it("sends an edited prompt on save and does not skip it when publishing", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(
      openDraftDetail([choiceQuestion("q1", "Pregunta original")]),
    )

    renderEditor({ mode: "edit", testId: "t-draft" })

    await screen.findByLabelText("Nombre")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByLabelText("Instrucciones")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Pregunta original")

    fireEvent.click(screen.getByRole("button", { name: "Editar" }))
    const questionDialog = await screen.findByRole("dialog", { name: "Editar" })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "Pregunta editada" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("Pregunta editada")

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalled()
    })
    expect(publishAssessmentTest).not.toHaveBeenCalled()
    const payload = updateAssessmentTest.mock.calls[0]?.[1] as {
      questions: Array<{ id: string; prompt: string }>
      serverQuestionIds: Set<string>
    }
    expect(payload.questions[0]).toMatchObject({
      id: "q1",
      prompt: "Pregunta editada",
    })
    expect(payload.serverQuestionIds.has("q1")).toBe(true)
    expect(pushMock).toHaveBeenCalledWith("/portal-pruebas/evaluaciones/t-draft")
  })

  it("keeps a removed question local until save sends the remaining list", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(
      openDraftDetail([
        choiceQuestion("q1", "Primera"),
        choiceQuestion("q2", "Segunda"),
      ]),
    )

    renderEditor({ mode: "edit", testId: "t-draft" })

    await screen.findByLabelText("Nombre")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByLabelText("Instrucciones")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Primera")

    fireEvent.click(screen.getAllByRole("button", { name: "Quitar" })[0]!)
    expect(screen.queryByText("Primera")).not.toBeInTheDocument()
    expect(deleteAssessmentQuestion).not.toHaveBeenCalled()

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalled()
    })
    const payload = updateAssessmentTest.mock.calls[0]?.[1] as {
      questions: Array<{ id: string }>
    }
    expect(payload.questions.map((question) => question.id)).toEqual(["q2"])
    expect(deleteAssessmentQuestion).not.toHaveBeenCalled()
  })

  it("keeps a reorder local until save sends the new order", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(
      openDraftDetail([
        choiceQuestion("q1", "Primera"),
        choiceQuestion("q2", "Segunda"),
      ]),
    )

    renderEditor({ mode: "edit", testId: "t-draft" })

    await screen.findByLabelText("Nombre")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByLabelText("Instrucciones")
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Primera")

    fireEvent.click(screen.getAllByRole("button", { name: "Bajar" })[0]!)
    expect(reorderAssessmentQuestions).not.toHaveBeenCalled()

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalled()
    })
    const payload = updateAssessmentTest.mock.calls[0]?.[1] as {
      questions: Array<{ id: string }>
    }
    expect(payload.questions.map((question) => question.id)).toEqual([
      "q2",
      "q1",
    ])
    expect(reorderAssessmentQuestions).not.toHaveBeenCalled()
  })
})
