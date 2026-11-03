import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasEvaluationsList } from "@/components/pruebas/evaluations/pruebas-evaluations-list"
import esMessages from "@/messages/es.json"
import type { AssessmentTestView } from "@/lib/api/recruiter-assessments-tests"
import { waitForDialogClosed } from "@/tests/helpers/wait-for-dialog-closed"

const listAssessmentTests = vi.fn()
const publishAssessmentTest = vi.fn()
const archiveAssessmentTest = vi.fn()
const deleteAssessmentTest = vi.fn()
const duplicateAssessmentTest = vi.fn()
const getAssessmentTestDetail = vi.fn()
const openAssessmentTestDraft = vi.fn()
const listRecruiterCompanies = vi.fn()

vi.mock("@/lib/api/recruiter-assessments-tests", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/recruiter-assessments-tests")
  >("@/lib/api/recruiter-assessments-tests")
  return {
    ...actual,
    listAssessmentTests: (...args: unknown[]) => listAssessmentTests(...args),
    publishAssessmentTest: (...args: unknown[]) => publishAssessmentTest(...args),
    archiveAssessmentTest: (...args: unknown[]) => archiveAssessmentTest(...args),
    deleteAssessmentTest: (...args: unknown[]) => deleteAssessmentTest(...args),
    duplicateAssessmentTest: (...args: unknown[]) =>
      duplicateAssessmentTest(...args),
    getAssessmentTestDetail: (...args: unknown[]) =>
      getAssessmentTestDetail(...args),
    openAssessmentTestDraft: (...args: unknown[]) =>
      openAssessmentTestDraft(...args),
  }
})

vi.mock("@/lib/api/recruiter-companies", () => ({
  listRecruiterCompanies: (...args: unknown[]) =>
    listRecruiterCompanies(...args),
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
  }),
}))

vi.mock("@/hooks/use-is-below-lg", () => ({
  useIsBelowLg: () => false,
}))

const sampleTests: AssessmentTestView[] = [
  {
    id: "t-draft",
    title: "Borrador de comunicación",
    description: "Draft",
    kind: "technical",
    lifecycleStatus: "draft",
    draftVersion: 0,
    createdAt: "2026-10-01T00:00:00Z",
  },
  {
    id: "t-pub-tech",
    title: "Prueba técnica publicada",
    description: "Published technical",
    kind: "technical",
    lifecycleStatus: "published",
    draftVersion: 1,
    createdAt: "2026-09-15T00:00:00Z",
  },
  {
    id: "t-arch",
    title: "Prueba técnica archivada",
    description: "Archived technical",
    kind: "technical",
    lifecycleStatus: "archived",
    draftVersion: 0,
    createdAt: "2026-09-10T00:00:00Z",
  },
  {
    id: "t-pub",
    title: "Razonamiento lógico",
    description: "Published",
    kind: "psychometric",
    lifecycleStatus: "published",
    draftVersion: 1,
    createdAt: "2026-09-01T00:00:00Z",
  },
]

function renderList() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PruebasEvaluationsList />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  listAssessmentTests.mockReset()
  publishAssessmentTest.mockReset()
  archiveAssessmentTest.mockReset()
  deleteAssessmentTest.mockReset()
  duplicateAssessmentTest.mockReset()
  getAssessmentTestDetail.mockReset()
  openAssessmentTestDraft.mockReset()
  listRecruiterCompanies.mockReset()
  listAssessmentTests.mockResolvedValue(sampleTests)
  publishAssessmentTest.mockResolvedValue(null)
  archiveAssessmentTest.mockResolvedValue(sampleTests[0])
  deleteAssessmentTest.mockResolvedValue(undefined)
  duplicateAssessmentTest.mockResolvedValue(sampleTests[0])
  openAssessmentTestDraft.mockResolvedValue(null)
  listRecruiterCompanies.mockResolvedValue([
    { id: "co-1", name: "Una", isActive: true },
  ])
  getAssessmentTestDetail.mockImplementation(async (id: string) => {
    const test = sampleTests.find((item) => item.id === id) ?? sampleTests[0]!
    return {
      test,
      openDraft: null,
      versions: [
        {
          id: "v1",
          testId: test.id,
          versionNumber: 1,
          instructions: "Lee con calma.",
          durationMinutes: 30,
          maxAttempts: 1,
          publishedAt:
            test.lifecycleStatus === "published" ? test.createdAt : null,
          questionIds: [],
        },
      ],
      currentQuestions: [],
    }
  })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe("PruebasEvaluationsList UI", () => {
  it("renders lifecycle statuses only and seed titles", async () => {
    renderList()

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Evaluaciones" }),
      ).toBeInTheDocument()
    })

    expect(screen.getAllByText("Borrador de comunicación").length).toBeGreaterThan(
      0,
    )
    expect(screen.queryByText("Razonamiento lógico")).not.toBeInTheDocument()
    expect(screen.queryByLabelText("Categoría")).not.toBeInTheDocument()
    expect(listAssessmentTests).toHaveBeenCalledWith({ type: "technical" })

    const badges = screen.getAllByTestId("assessment-status-badge")
    const statuses = badges.map((badge) => badge.getAttribute("data-status"))
    expect(
      statuses.every(
        (status) =>
          status === "draft" ||
          status === "published" ||
          status === "archived",
      ),
    ).toBe(true)
    expect(statuses).not.toContain("in_progress")
  })

  it("opens Ver from the actions menu", async () => {
    renderList()

    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })

    const draftRow = screen
      .getAllByTestId("evaluation-row")
      .find((row) => row.getAttribute("data-lifecycle") === "draft")
    expect(draftRow).toBeTruthy()
    expect(
      within(draftRow!).queryByRole("link", { name: "Ver" }),
    ).not.toBeInTheDocument()

    fireEvent.click(
      within(draftRow!).getByRole("button", {
        name: /Abrir acciones de Borrador de comunicación/i,
      }),
    )

    const items = screen.getAllByRole("menuitem")
    expect(items[0]).toHaveAccessibleName("Ver")
    expect(items[0]).toHaveAttribute(
      "href",
      "/portal-pruebas/evaluaciones/t-draft",
    )
  })

  it("opens the create wizard in a dialog", async () => {
    renderList()

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Evaluaciones" }),
      ).toBeInTheDocument()
    })

    expect(
      screen.queryByRole("link", { name: "Nueva evaluación" }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Nueva evaluación" }))

    expect(
      await screen.findByRole("dialog", { name: "Nueva evaluación" }),
    ).toBeInTheDocument()
    expect(await screen.findByLabelText("Nombre")).toBeInTheDocument()
  })

  it("opens edit in the create wizard for draft and published evaluations", async () => {
    renderList()

    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })

    const archivedRow = screen
      .getAllByTestId("evaluation-row")
      .find((row) => row.getAttribute("data-lifecycle") === "archived")
    expect(archivedRow).toBeTruthy()
    fireEvent.click(
      within(archivedRow!).getByRole("button", {
        name: /Abrir acciones de Prueba técnica archivada/i,
      }),
    )
    expect(
      screen.getByRole("menuitem", { name: "Vista previa" }),
    ).toHaveAttribute(
      "href",
      "/portal-pruebas/evaluaciones/t-arch/vista-previa",
    )
    expect(
      screen.queryByRole("menuitem", { name: "Editar" }),
    ).not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: "Escape" })

    const draftRow = screen
      .getAllByTestId("evaluation-row")
      .find((row) => row.getAttribute("data-lifecycle") === "draft")
    expect(draftRow).toBeTruthy()
    fireEvent.click(
      within(draftRow!).getByRole("button", {
        name: /Abrir acciones de Borrador de comunicación/i,
      }),
    )
    const draftItems = screen.getAllByRole("menuitem")
    expect(draftItems[1]).toHaveAccessibleName("Vista previa")
    expect(draftItems[1]).toHaveAttribute(
      "href",
      "/portal-pruebas/evaluaciones/t-draft/vista-previa",
    )
    const draftEdit = screen.getByRole("menuitem", { name: "Editar" })
    expect(draftEdit).not.toHaveAttribute("href")
    fireEvent.click(draftEdit)

    let dialog = await screen.findByRole("dialog", { name: "Editar evaluación" })
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue(
      "Borrador de comunicación",
    )
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Cerrar modal" }),
    )
    await waitForDialogClosed()

    const publishedRow = screen
      .getAllByTestId("evaluation-row")
      .find((row) => row.getAttribute("data-lifecycle") === "published")
    expect(publishedRow).toBeTruthy()
    fireEvent.click(
      within(publishedRow!).getByRole("button", {
        name: /Abrir acciones de Prueba técnica publicada/i,
      }),
    )
    const publishedItems = screen.getAllByRole("menuitem")
    expect(publishedItems.map((item) => item.textContent)).toEqual([
      "Ver",
      "Vista previa",
      "Editar",
      "Duplicar",
      "Archivar",
      "Versiones",
      "Eliminar",
    ])
    expect(publishedItems[1]).toHaveAttribute(
      "href",
      "/portal-pruebas/evaluaciones/t-pub-tech/vista-previa",
    )
    expect(publishedItems[1]).toHaveAttribute("target", "_blank")
    expect(publishedItems[1]).toHaveAttribute("rel", "noopener noreferrer")
    expect(publishedItems[0]).not.toHaveAttribute("target", "_blank")
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))

    dialog = await screen.findByRole("dialog", { name: "Editar evaluación" })
    expect(within(dialog).getByLabelText("Nombre")).toHaveValue(
      "Prueba técnica publicada",
    )
    expect(openAssessmentTestDraft).not.toHaveBeenCalled()
  })

  it("publishes a draft after confirmation", async () => {
    listAssessmentTests
      .mockResolvedValueOnce(sampleTests)
      .mockResolvedValueOnce([
        { ...sampleTests[0]!, lifecycleStatus: "published" },
        sampleTests[1]!,
      ])

    renderList()

    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })

    const draftRow = screen
      .getAllByTestId("evaluation-row")
      .find((row) => row.getAttribute("data-lifecycle") === "draft")
    expect(draftRow).toBeTruthy()

    const openActions = within(draftRow!).getByRole("button", {
      name: /Abrir acciones de Borrador de comunicación/i,
    })
    fireEvent.click(openActions)

    fireEvent.click(screen.getByRole("menuitem", { name: "Publicar" }))

    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument()
    })
    const dialog = screen.getByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }))

    await waitFor(() => {
      expect(publishAssessmentTest).toHaveBeenCalledWith("t-draft")
      expect(screen.getByText("Evaluación publicada.")).toBeInTheDocument()
    })
  })

  async function openMenuAction(title: string, actionName: string) {
    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })
    const row = screen.getAllByTestId("evaluation-row").find((item) =>
      within(item).queryByRole("button", {
        name: new RegExp(`Abrir acciones de ${title}`, "i"),
      }),
    )
    expect(row).toBeTruthy()
    fireEvent.click(
      within(row!).getByRole("button", {
        name: new RegExp(`Abrir acciones de ${title}`, "i"),
      }),
    )
    fireEvent.click(screen.getByRole("menuitem", { name: actionName }))
    return screen.findByRole("dialog")
  }

  it("hides archive on a draft and archives a published evaluation", async () => {
    renderList()

    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })
    const draftRow = screen.getAllByTestId("evaluation-row").find((item) =>
      within(item).queryByRole("button", {
        name: /Abrir acciones de Borrador de comunicación/i,
      }),
    )
    expect(draftRow).toBeTruthy()
    fireEvent.click(
      within(draftRow!).getByRole("button", {
        name: /Abrir acciones de Borrador de comunicación/i,
      }),
    )
    expect(
      screen.queryByRole("menuitem", { name: "Archivar" }),
    ).not.toBeInTheDocument()
    fireEvent.keyDown(document, { key: "Escape" })

    const publishedDialog = await openMenuAction(
      "Prueba técnica publicada",
      "Archivar",
    )
    expect(
      within(publishedDialog).getByText(
        "La evaluación pasará a Archivada y se apagarán los vínculos que estaban activos.",
      ),
    ).toBeInTheDocument()
    fireEvent.click(
      within(publishedDialog).getByRole("button", { name: "Archivar" }),
    )

    await waitFor(() => {
      expect(archiveAssessmentTest).toHaveBeenCalledWith("t-pub-tech")
      expect(listAssessmentTests.mock.calls.length).toBeGreaterThanOrEqual(2)
    })
  })

  it("publishes an archived evaluation with the same publish call", async () => {
    renderList()

    const dialog = await openMenuAction("Prueba técnica archivada", "Publicar")
    expect(
      within(dialog).getByText(
        "Volverá a publicada. Si no hay borrador, se recupera la versión ya publicada y se reactivan los vínculos. Si hay borrador, se publica ese borrador.",
      ),
    ).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }))

    await waitFor(() => {
      expect(publishAssessmentTest).toHaveBeenCalledWith("t-arch")
      expect(screen.getByText("Evaluación publicada.")).toBeInTheDocument()
      expect(listAssessmentTests.mock.calls.length).toBeGreaterThanOrEqual(2)
    })
  })

  it("shows status-specific errors and keeps the dialog open", async () => {
    const withStatus = (status: number) =>
      Object.assign(new Error("x"), {
        status,
        body: { code: "test_archived", message: "Archived" },
      })

    archiveAssessmentTest.mockRejectedValueOnce(withStatus(404))
    renderList()
    let dialog = await openMenuAction("Prueba técnica publicada", "Archivar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Archivar" }))
    expect(
      await screen.findByText("No se encontró la evaluación."),
    ).toBeInTheDocument()
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))
    await waitForDialogClosed()

    archiveAssessmentTest.mockRejectedValueOnce(withStatus(409))
    dialog = await openMenuAction("Prueba técnica publicada", "Archivar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Archivar" }))
    expect(
      await screen.findByText("La evaluación ya está archivada."),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))
    await waitForDialogClosed()

    publishAssessmentTest.mockRejectedValueOnce(withStatus(409))
    dialog = await openMenuAction("Prueba técnica archivada", "Publicar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }))
    expect(
      await screen.findByText(
        "No se puede publicar: no está archivada y no tiene borrador.",
      ),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))
    await waitForDialogClosed()

    publishAssessmentTest.mockRejectedValueOnce(withStatus(400))
    dialog = await openMenuAction("Prueba técnica archivada", "Publicar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }))
    expect(
      await screen.findByText(
        "El borrador está incompleto. La evaluación sigue archivada y los vínculos no cambian.",
      ),
    ).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))
    await waitForDialogClosed()

    publishAssessmentTest.mockRejectedValueOnce(withStatus(400))
    dialog = await openMenuAction("Borrador de comunicación", "Publicar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Publicar" }))
    expect(await screen.findByText("El borrador está incompleto.")).toBeInTheDocument()
  })

  it("deletes draft, published, and archived evaluations, then reloads the list", async () => {
    renderList()

    const cases = [
      ["Borrador de comunicación", "t-draft"],
      ["Prueba técnica publicada", "t-pub-tech"],
      ["Prueba técnica archivada", "t-arch"],
    ] as const

    for (const [title, id] of cases) {
      const dialog = await openMenuAction(title, "Eliminar")
      expect(
        within(dialog).getByText(
          "Desaparecerá del listado, del detalle y del selector de versiones. El historial de candidatos se conserva. Los vínculos activos se apagan; publicar un archivo no los vuelve a activar.",
        ),
      ).toBeInTheDocument()
      fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }))

      await waitFor(() => {
        expect(deleteAssessmentTest).toHaveBeenCalledWith(id)
        expect(screen.getByText("Evaluación eliminada.")).toBeInTheDocument()
      })
      await waitForDialogClosed()
    }

    expect(listAssessmentTests.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it("keeps the dialog open when delete returns not found", async () => {
    deleteAssessmentTest.mockRejectedValueOnce(
      Object.assign(new Error("missing"), { status: 404 }),
    )
    renderList()

    const dialog = await openMenuAction("Borrador de comunicación", "Eliminar")
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }))

    expect(
      await screen.findByText("No se encontró la evaluación."),
    ).toBeInTheDocument()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(listAssessmentTests).toHaveBeenCalledTimes(1)
  })

  async function clickDuplicate(title: string) {
    await waitFor(() => {
      expect(screen.getAllByTestId("evaluation-row").length).toBeGreaterThan(0)
    })
    const row = screen.getAllByTestId("evaluation-row").find((item) =>
      within(item).queryByRole("button", {
        name: new RegExp(`Abrir acciones de ${title}`, "i"),
      }),
    )
    expect(row).toBeTruthy()
    fireEvent.click(
      within(row!).getByRole("button", {
        name: new RegExp(`Abrir acciones de ${title}`, "i"),
      }),
    )
    fireEvent.click(screen.getByRole("menuitem", { name: "Duplicar" }))
  }

  it("duplicates a draft, shows a toast, and reloads the list", async () => {
    renderList()
    await clickDuplicate("Borrador de comunicación")

    await waitFor(() => {
      expect(duplicateAssessmentTest).toHaveBeenCalledWith(
        "t-draft",
        "Copia de Borrador de comunicación",
      )
      expect(
        screen.getByText("Se creó una copia en borrador."),
      ).toBeInTheDocument()
      expect(listAssessmentTests.mock.calls.length).toBeGreaterThanOrEqual(2)
    })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("shows duplicate status errors in a toast without reloading", async () => {
    const withStatus = (status: number) =>
      Object.assign(new Error("x"), { status })

    duplicateAssessmentTest.mockRejectedValueOnce(withStatus(404))
    renderList()
    await clickDuplicate("Borrador de comunicación")
    expect(
      await screen.findByText("No se encontró la evaluación."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(listAssessmentTests).toHaveBeenCalledTimes(1)

    duplicateAssessmentTest.mockRejectedValueOnce(withStatus(400))
    await clickDuplicate("Borrador de comunicación")
    expect(
      await screen.findByText("El título de la copia no puede estar vacío."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(listAssessmentTests).toHaveBeenCalledTimes(1)

    duplicateAssessmentTest.mockRejectedValueOnce(withStatus(409))
    await clickDuplicate("Borrador de comunicación")
    expect(
      await screen.findByText(
        "No se puede duplicar: la evaluación no tiene ninguna versión que copiar.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(listAssessmentTests).toHaveBeenCalledTimes(1)
  })

  it("shows empty and error scenarios", async () => {
    listAssessmentTests.mockResolvedValueOnce([])
    const { unmount } = renderList()
    await waitFor(() => {
      expect(screen.getByText("Aún no hay evaluaciones")).toBeInTheDocument()
    })
    unmount()

    listAssessmentTests.mockRejectedValueOnce(new Error("boom"))
    renderList()
    await waitFor(() => {
      expect(screen.getByTestId("error-state")).toBeInTheDocument()
    })
  })
})
