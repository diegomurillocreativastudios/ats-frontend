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
const listReusableQuestions = vi.fn()
const updateAssessmentQuestion = vi.fn()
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
    listReusableQuestions: (...args: unknown[]) =>
      listReusableQuestions(...args),
    updateAssessmentQuestion: (...args: unknown[]) =>
      updateAssessmentQuestion(...args),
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

const createAndLinkVacancyAssessment = vi.fn()

vi.mock("@/lib/api/recruiter-vacancy-assessments", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-vacancy-assessments")
  >("@/lib/api/recruiter-vacancy-assessments")
  return {
    ...actual,
    createAndLinkVacancyAssessment: (...args: unknown[]) =>
      createAndLinkVacancyAssessment(...args),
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
    vacancyId?: string
    onRequestClose?: () => void
    onPersisted?: (notice: {
      published: boolean
      linkId?: string
      testVersionId?: string
    }) => void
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

async function createAndLinkFromHere() {
  for (let step = 0; step < 4; step += 1) {
    if (screen.queryByRole("button", { name: "Crear y vincular" })) break
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  }
  fireEvent.click(
    await screen.findByRole("button", { name: "Crear y vincular" }),
  )
}

async function fillWizardWithOneQuestion() {
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Fundamentos de JavaScript" },
  })
  fireEvent.change(screen.getByLabelText("Descripción"), {
    target: { value: "Evaluación técnica básica." },
  })
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  const instructions = await screen.findByLabelText("Instrucciones")
  fireEvent.change(instructions, {
    target: { value: "Responde las preguntas." },
  })
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
  await screen.findByText("Preguntas de la evaluación")
  fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
  const questionDialog = await screen.findByRole("dialog", {
    name: "Agregar pregunta",
  })
  fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
    target: { value: "¿Listo?" },
  })
  fireEvent.change(
    within(questionDialog).getByLabelText("Texto de la opción 1"),
    { target: { value: "Sí" } },
  )
  fireEvent.change(
    within(questionDialog).getByLabelText("Texto de la opción 2"),
    { target: { value: "No" } },
  )
  fireEvent.click(
    within(questionDialog).getByRole("button", { name: "Guardar" }),
  )
  await screen.findByText("¿Listo?")
}

beforeEach(() => {
  replaceMock.mockReset()
  pushMock.mockReset()
  createAssessmentTest.mockReset()
  createAndLinkVacancyAssessment.mockReset()
  createAndLinkVacancyAssessment.mockResolvedValue({
    test: publishedDetail(),
    link: {
      id: "link-1",
      vacancyId: "vac-99",
      testVersionId: "ver-1",
      active: true,
      linkedAt: "2026-11-18T10:00:00.000Z",
    },
  })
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
  listReusableQuestions.mockReset()
  listReusableQuestions.mockResolvedValue([])
  updateAssessmentQuestion.mockReset()
  updateAssessmentQuestion.mockImplementation(
    async (
      _testId: string,
      questionId: string,
      question: Record<string, unknown>,
    ) => ({
      ...question,
      id: questionId,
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

  it("crea, publica y vincula en una sola llamada cuando viene de una vacante", async () => {
    const onPersisted = vi.fn()
    renderEditor({
      mode: "create",
      presentation: "modal",
      vacancyId: "vac-99",
      onPersisted,
    })

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "Nueva evaluación" }),
      ).toBeInTheDocument()
    })

    await fillWizardWithOneQuestion()
    await createAndLinkFromHere()

    await waitFor(() => {
      expect(createAndLinkVacancyAssessment).toHaveBeenCalledWith(
        "vac-99",
        expect.objectContaining({
          title: "Fundamentos de JavaScript",
          description: "Evaluación técnica básica.",
          instructions: "Responde las preguntas.",
        }),
      )
    })
    const [, input] = createAndLinkVacancyAssessment.mock.calls[0] as [
      string,
      { questions: unknown[] },
    ]
    expect(input.questions).toHaveLength(1)
    expect(createAssessmentTest).not.toHaveBeenCalled()
    expect(onPersisted).toHaveBeenCalledWith({
      published: true,
      linkId: "link-1",
      testVersionId: "ver-1",
    })
  })

  it("no pide empresa cuando la vacante la define", async () => {
    listRecruiterCompanies.mockResolvedValue([
      { id: "co-1", name: "Uno", isActive: true },
      { id: "co-2", name: "Dos", isActive: true },
    ])
    renderEditor({ mode: "create", presentation: "modal", vacancyId: "vac-99" })

    expect(await screen.findByLabelText("Nombre")).toBeInTheDocument()
    expect(screen.queryByLabelText("Empresa")).not.toBeInTheDocument()
  })

  it("avisa y no cierra cuando la vacante está cerrada", async () => {
    const onPersisted = vi.fn()
    const closed = new Error("vacancy_closed") as Error & {
      status: number
      body: unknown
    }
    closed.status = 400
    closed.body = { code: "vacancy_closed" }
    createAndLinkVacancyAssessment.mockRejectedValueOnce(closed)

    renderEditor({
      mode: "create",
      presentation: "modal",
      vacancyId: "vac-99",
      onPersisted,
    })

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "Nueva evaluación" }),
      ).toBeInTheDocument()
    })

    await fillWizardWithOneQuestion()
    await createAndLinkFromHere()

    expect(
      await screen.findByText("La vacante está cerrada y no se puede vincular."),
    ).toBeInTheDocument()
    expect(onPersisted).not.toHaveBeenCalled()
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
    expect(
      within(questionDialog).getByText(
        "Si otra evaluación usa esta pregunta, guardar crea una copia solo en este borrador. Las demás no cambian.",
      ),
    ).toBeInTheDocument()
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("Pregunta editada")
    expect(updateAssessmentQuestion).toHaveBeenCalledWith(
      "t-draft",
      "q1",
      expect.objectContaining({ prompt: "Pregunta editada" }),
    )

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

  it("links a catalog question on save and keeps the server prompt", async () => {
    listReusableQuestions.mockResolvedValue([
      {
        id: "cat-1",
        kind: "single_choice",
        prompt: "Del catálogo",
        options: [
          { id: "a", label: "Sí" },
          { id: "b", label: "No" },
        ],
        correctOptionId: "a",
        points: 4,
      },
      {
        id: "likert-1",
        kind: "likert",
        prompt: "Escala oculta",
        scaleMin: 1,
        scaleMax: 5,
        dimension: "Análisis",
        reversed: true,
      },
    ])
    createAssessmentTest.mockImplementationOnce(
      async (input: {
        title: string
        description: string
        instructions?: string
        durationMinutes?: number
        maxAttempts?: number
        questions?: Array<{ id?: string; prompt?: string }>
      }) => {
        const posted = input.questions ?? []
        const currentQuestions = posted.map((question, index) => ({
          ...question,
          id: question.id === "cat-1" ? "cat-1" : `srv-${index + 1}`,
          prompt:
            question.id === "cat-1" ? "Texto guardado" : question.prompt,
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

    renderEditor({ mode: "create" })
    fireEvent.change(await screen.findByLabelText("Nombre"), {
      target: { value: "Prueba técnica demo" },
    })
    fireEvent.change(screen.getByLabelText("Descripción"), {
      target: { value: "Descripción de demostración" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    fireEvent.change(await screen.findByLabelText("Instrucciones"), {
      target: { value: "Lee con calma." },
    })
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await screen.findByText("Preguntas de la evaluación")

    fireEvent.click(screen.getByRole("button", { name: "Añadir del catálogo" }))
    const catalog = await screen.findByRole("dialog", {
      name: "Banco disponible",
    })
    expect(listReusableQuestions).toHaveBeenCalledWith({})
    expect(
      within(catalog).getByText(
        "Elige una pregunta que ya existe. Se enlaza a esta evaluación; el banco no cambia.",
      ),
    ).toBeInTheDocument()
    expect(
      within(catalog).getByPlaceholderText("Texto de la pregunta"),
    ).toBeInTheDocument()
    expect(await within(catalog).findByText("Del catálogo")).toBeInTheDocument()
    const catalogRow = within(catalog).getByText("Del catálogo").closest("li")
    expect(catalogRow).not.toBeNull()
    expect(
      within(catalogRow as HTMLElement).getByText("Opción única"),
    ).toBeInTheDocument()
    expect(within(catalog).getByText("2 opciones · 4 pts")).toBeInTheDocument()
    expect(within(catalog).getByText("1 disponibles")).toBeInTheDocument()
    expect(within(catalog).queryByText("Escala oculta")).not.toBeInTheDocument()
    expect(createAssessmentQuestion).not.toHaveBeenCalled()

    fireEvent.change(within(catalog).getByLabelText("Tipo"), {
      target: { value: "open" },
    })
    expect(await within(catalog).findByText("Sin resultados")).toBeInTheDocument()
    expect(within(catalog).queryByText("Del catálogo")).not.toBeInTheDocument()
    expect(within(catalog).getByText("0 disponibles")).toBeInTheDocument()

    fireEvent.click(
      within(catalog).getByRole("button", { name: "Limpiar búsqueda" }),
    )
    expect(await within(catalog).findByText("Del catálogo")).toBeInTheDocument()

    fireEvent.click(
      within(catalog).getByRole("button", { name: "Añadir Del catálogo" }),
    )
    expect(await screen.findByText("Del catálogo")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Editar" })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }))
    const questionDialog = await screen.findByRole("dialog", {
      name: "Agregar pregunta",
    })
    fireEvent.change(within(questionDialog).getByLabelText("Enunciado"), {
      target: { value: "Pregunta nueva" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 1"), {
      target: { value: "Uno" },
    })
    fireEvent.change(within(questionDialog).getByLabelText("Texto de la opción 2"), {
      target: { value: "Dos" },
    })
    fireEvent.click(within(questionDialog).getByRole("button", { name: "Guardar" }))
    await screen.findByText("Pregunta nueva")
    expect(createAssessmentQuestion).not.toHaveBeenCalled()

    await saveFromHere()

    await waitFor(() => {
      expect(createAssessmentTest).toHaveBeenCalled()
    })
    const payload = createAssessmentTest.mock.calls[0]?.[0] as {
      questions: Array<{ id: string; prompt: string; points?: number }>
      linkQuestionIds: Set<string>
    }
    expect(payload.linkQuestionIds.has("cat-1")).toBe(true)
    expect(payload.questions[0]).toMatchObject({
      id: "cat-1",
      prompt: "Del catálogo",
      points: 1,
    })
    expect(payload.linkQuestionIds.has(payload.questions[1]!.id)).toBe(false)
    expect(payload.questions[1]?.prompt).toBe("Pregunta nueva")

    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
    fireEvent.click(screen.getByRole("button", { name: "Atrás" }))
    expect(await screen.findByText("Texto guardado")).toBeInTheDocument()
    expect(screen.queryByText("Del catálogo")).not.toBeInTheDocument()
  })

  it("keeps the new question id when editing a shared question", async () => {
    getAssessmentTestDetail.mockResolvedValueOnce(
      openDraftDetail([choiceQuestion("q1", "Pregunta original")]),
    )
    updateAssessmentQuestion.mockResolvedValueOnce({
      ...choiceQuestion("q-copy", "Pregunta copiada"),
    })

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

    expect(await screen.findByText("Pregunta copiada")).toBeInTheDocument()
    expect(
      await screen.findByText(
        "Se guardó una copia de la pregunta porque estaba en uso en una versión publicada.",
      ),
    ).toBeInTheDocument()

    await saveFromHere()

    await waitFor(() => {
      expect(updateAssessmentTest).toHaveBeenCalled()
    })
    const payload = updateAssessmentTest.mock.calls[0]?.[1] as {
      questions: Array<{ id: string; prompt: string }>
      serverQuestionIds: Set<string>
      linkQuestionIds: Set<string>
    }
    expect(payload.questions[0]).toMatchObject({
      id: "q-copy",
      prompt: "Pregunta copiada",
    })
    expect(payload.serverQuestionIds.has("q-copy")).toBe(true)
    expect(payload.serverQuestionIds.has("q1")).toBe(false)
    expect(payload.linkQuestionIds.has("q-copy")).toBe(true)
    expect(payload.linkQuestionIds.has("q1")).toBe(false)
  })
})
