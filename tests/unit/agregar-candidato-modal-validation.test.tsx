import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, screen, waitFor, within } from "@testing-library/react"

import AgregarCandidatoModal from "@/components/candidato/AgregarCandidatoModal"
import { apiClient } from "@/lib/api"
import enMessages from "@/messages/en.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"
import { renderWithIntl } from "@/tests/helpers/render-with-intl"

vi.mock("@/lib/api", () => ({
  apiClient: { postFormData: vi.fn() },
}))

vi.mock("@/lib/api/identity-document-types", () => ({
  listIdentityDocumentTypes: vi.fn(async () => [
    { id: "doc-type-1", name: "DUI" },
  ]),
}))

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({ user: null, loading: false }),
}))

async function stageStaffCvAndOpenReview(fileName = "cv-candidato.pdf") {
  const input = document.querySelector(
    'input[type="file"]',
  ) as HTMLInputElement
  const file = new File(["%PDF-1.7\nbody"], fileName, {
    type: "application/pdf",
  })
  fireEvent.change(input, { target: { files: [file] } })
  expect(await screen.findByText(fileName)).toBeInTheDocument()
  fireEvent.click(screen.getByRole("button", { name: "Validar" }))
  expect(
    await screen.findByRole("heading", { name: "Validar currículums" }),
  ).toBeInTheDocument()
  return file
}

async function confirmStaffReview(count = 1) {
  const label =
    count === 1 ? "Procesar 1 currículum" : `Procesar ${count} currículums`
  fireEvent.click(await screen.findByRole("button", { name: label }))
}

describe("AgregarCandidatoModal CV required validation", () => {
  it("muestra que el CV es obligatorio al pulsar Validar sin archivo", async () => {
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )

    const processButton = await screen.findByRole("button", { name: "Validar" })
    expect(processButton).toBeEnabled()

    fireEvent.click(processButton)

    expect(
      await screen.findAllByText(
        "El CV del candidato es un campo obligatorio.",
      ),
    ).toHaveLength(1)
    expect(screen.getByRole("alert")).toHaveTextContent(
      "El CV del candidato es un campo obligatorio.",
    )
  })

  it("quita el error de CV obligatorio al subir un PDF", async () => {
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )

    fireEvent.click(await screen.findByRole("button", { name: "Validar" }))
    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("El CV del candidato es un campo obligatorio.")

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement
    const file = new File(["%PDF"], "cv-candidato.pdf", {
      type: "application/pdf",
    })
    fireEvent.change(input, { target: { files: [file] } })
    expect(await screen.findByText("cv-candidato.pdf")).toBeInTheDocument()

    await waitFor(() => {
      expect(
        screen.queryByText("El CV del candidato es un campo obligatorio."),
      ).not.toBeInTheDocument()
    })
  })

  it("muestra que el CV propio es obligatorio en la variante self", async () => {
    renderWithIntl(
      <AgregarCandidatoModal variant="self" isOpen onClose={vi.fn()} />,
    )

    fireEvent.click(
      await screen.findByRole("button", { name: "Guardar información" }),
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tu CV es un campo obligatorio.",
    )
  })

  it("abre la revisión y no llama a la API al cancelar con Volver", async () => {
    const postFormData = vi.mocked(apiClient.postFormData)
    postFormData.mockReset()
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })
    await stageStaffCvAndOpenReview()

    fireEvent.click(screen.getByRole("button", { name: "Volver" }))

    expect(
      await screen.findByRole("heading", { name: "Agregar candidato" }),
    ).toBeInTheDocument()
    expect(postFormData).not.toHaveBeenCalled()
  })
})

describe("AgregarCandidatoModal outputLanguage", () => {
  const postFormData = vi.mocked(apiClient.postFormData)

  beforeEach(() => {
    postFormData.mockReset()
    Element.prototype.scrollIntoView = vi.fn()
  })

  function getLastFormData(): FormData {
    return postFormData.mock.calls.at(-1)?.[1] as FormData
  }

  it("envía outputLanguage=ES con la interfaz en español", async () => {
    postFormData.mockResolvedValue({})
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })

    await stageStaffCvAndOpenReview()
    await confirmStaffReview()

    await waitFor(() =>
      expect(postFormData).toHaveBeenCalledWith(
        "/Ingest/upload",
        expect.any(FormData),
      ),
    )
    const formData = getLastFormData()
    expect(formData.get("EntityType")).toBe("Candidate")
    expect(formData.get("outputLanguage")).toBe("ES")
  })

  it("envía el código del idioma activo de la interfaz", async () => {
    postFormData.mockResolvedValue({})
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
      { locale: "en" },
    )
    const submitName = enMessages.CandidatePortal.documents.modal.recruiter.submit
    await screen.findByRole("button", { name: submitName })

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement
    fireEvent.change(input, {
      target: {
        files: [
          new File(["%PDF-1.7\nbody"], "cv.pdf", { type: "application/pdf" }),
        ],
      },
    })
    expect(await screen.findByText("cv.pdf")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: submitName }))
    const confirmName =
      enMessages.DocumentPrevalidation.review.confirmRecruiterOne
    fireEvent.click(await screen.findByRole("button", { name: confirmName }))

    await waitFor(() => expect(postFormData).toHaveBeenCalled())
    expect(getLastFormData().get("outputLanguage")).toBe("EN")
  })

  it("prioriza el mensaje localizado del 422 CV_OUTPUT_LANGUAGE_MISMATCH", async () => {
    postFormData.mockRejectedValue(
      Object.assign(
        new Error("CV output could not be produced in the requested language."),
        {
          status: 422,
          body: {
            message:
              "CV output could not be produced in the requested language.",
            code: "CV_OUTPUT_LANGUAGE_MISMATCH",
            outputLanguage: "ES",
          },
        },
      ),
    )
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })

    await stageStaffCvAndOpenReview()
    await confirmStaffReview()

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No pudimos procesar tu CV en el idioma seleccionado. Intenta de nuevo.",
    )
  })

  it("prioriza el mensaje localizado del 400 errors.outputLanguage sin code", async () => {
    postFormData.mockRejectedValue(
      Object.assign(new Error("Solicitud fallida (400)"), {
        status: 400,
        body: {
          errors: {
            outputLanguage: [
              "outputLanguage must be one of: ES, EN, IT, FR, DE.",
            ],
          },
        },
      }),
    )
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })

    await stageStaffCvAndOpenReview()
    await confirmStaffReview()

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(
      "El idioma de la aplicación no es compatible",
    )
    expect(alert).not.toHaveTextContent("must be one of")
  })

  it("ignora un segundo clic de confirmación mientras envía", async () => {
    let resolveUpload: ((value: unknown) => void) | undefined
    postFormData.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpload = resolve
        }),
    )
    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })
    await stageStaffCvAndOpenReview()

    const confirm = await screen.findByRole("button", {
      name: "Procesar 1 currículum",
    })
    fireEvent.click(confirm)
    fireEvent.click(confirm)

    await waitFor(() => expect(postFormData).toHaveBeenCalledTimes(1))
    resolveUpload?.({})
    await waitFor(() => expect(postFormData).toHaveBeenCalledTimes(1))
  })

  it("continúa el lote de RRHH cuando un archivo falla", async () => {
    postFormData
      .mockRejectedValueOnce(
        Object.assign(new Error("fail"), { status: 500, body: {} }),
      )
      .mockResolvedValueOnce({})

    renderWithIntl(
      <AgregarCandidatoModal variant="recruiter" isOpen onClose={vi.fn()} />,
    )
    await screen.findByRole("button", { name: "Validar" })

    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement
    fireEvent.change(input, {
      target: {
        files: [
          new File(["%PDF-1.7\none"], "one.pdf", { type: "application/pdf" }),
          new File(["%PDF-1.7\ntwo"], "two.pdf", { type: "application/pdf" }),
        ],
      },
    })
    expect(await screen.findByText("one.pdf")).toBeInTheDocument()
    expect(await screen.findByText("two.pdf")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Validar" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Procesar 2 currículums" }),
    )

    await waitFor(() => expect(postFormData).toHaveBeenCalledTimes(2))
    expect(
      await screen.findByRole("heading", { name: "Resultado del procesamiento" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Algunos archivos no se pudieron procesar/)).toBeInTheDocument()
  })
})

describe("AgregarCandidatoModal self single POST", () => {
  const postFormData = vi.mocked(apiClient.postFormData)

  beforeEach(() => {
    postFormData.mockReset()
    postFormData.mockResolvedValue({})
    Element.prototype.scrollIntoView = vi.fn()
  })

  it("envía CV e identidad en un solo POST tras confirmar", async () => {
    renderWithIntl(
      <AgregarCandidatoModal variant="self" isOpen onClose={vi.fn()} />,
    )

    await screen.findByRole("button", { name: "Guardar información" })

    const fileInputs = document.querySelectorAll(
      'input[type="file"]',
    ) as NodeListOf<HTMLInputElement>
    fireEvent.change(fileInputs[0]!, {
      target: {
        files: [
          new File(["%PDF-1.7\ncv"], "mi-cv.pdf", { type: "application/pdf" }),
        ],
      },
    })
    fireEvent.change(fileInputs[1]!, {
      target: {
        files: [
          new File(["%PDF-1.7\nid"], "dui.pdf", { type: "application/pdf" }),
        ],
      },
    })
    expect(await screen.findByText("mi-cv.pdf")).toBeInTheDocument()
    expect(await screen.findByText("dui.pdf")).toBeInTheDocument()

    const select = screen.getByLabelText("Tipo de documento de identidad")
    fireEvent.change(select, { target: { value: "doc-type-1" } })

    fireEvent.click(screen.getByRole("button", { name: "Guardar información" }))

    expect(
      await screen.findByRole("heading", {
        name: "Validar documentos de mi perfil",
      }),
    ).toBeInTheDocument()

    const dialog = screen.getByRole("dialog")
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Guardar información" }),
    )

    await waitFor(() => expect(postFormData).toHaveBeenCalledTimes(1))
    const formData = postFormData.mock.calls[0]![1] as FormData
    expect(formData.get("EntityType")).toBe("Candidate")
    expect(formData.get("CvFile")).toBeInstanceOf(File)
    expect(formData.get("IdentityDocumentFile")).toBeInstanceOf(File)
    expect(formData.get("IdentityDocumentTypeId")).toBe("doc-type-1")
  })
})
