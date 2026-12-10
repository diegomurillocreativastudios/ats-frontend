import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import esMessages from "@/messages/es.json"
import { PublishVacancyOnLinkedInButton } from "@/components/rrhh/publish-vacancy-on-linkedin-button"
import {
  getLinkedInVacancySharePreview,
  publishVacancyOnLinkedIn,
  type LinkedInSharePreviewOutcome,
  type PublishVacancyOnLinkedInOutcome,
} from "@/lib/api/linkedin-vacancy-share"
import { waitForDialogClosed } from "@/tests/helpers/wait-for-dialog-closed"

vi.mock("@/lib/api/linkedin-vacancy-share", () => ({
  getLinkedInVacancySharePreview: vi.fn(),
  publishVacancyOnLinkedIn: vi.fn(),
}))

const mockPreview = vi.mocked(getLinkedInVacancySharePreview)
const mockPublish = vi.mocked(publishVacancyOnLinkedIn)
const VACANCY_GUID = "11111111-2222-3333-4444-555555555555"

const READY_PREVIEW: LinkedInSharePreviewOutcome = {
  kind: "ready",
  preview: {
    commentary: "¡Estamos contratando! Analista QA — Creativa Studios\n\nPostúlate hoy.",
    publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
    articleTitle: "Analista QA",
    articleDescription: "Descripción breve de la vacante.",
    characterCount: 68,
    maxCommentaryLength: 3000,
    publishable: true,
    blockReason: null,
  },
}

function renderButton(
  props: Partial<Parameters<typeof PublishVacancyOnLinkedInButton>[0]> = {}
) {
  const onOutcome = props.onOutcome ?? vi.fn()
  const navigate = props.navigate ?? vi.fn()
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PublishVacancyOnLinkedInButton
        vacancyId={VACANCY_GUID}
        label="Publicar en LinkedIn"
        ariaLabel="Publicar esta vacante en LinkedIn"
        onOutcome={onOutcome}
        navigate={navigate}
        {...props}
      />
    </NextIntlClientProvider>
  )
  return { onOutcome, navigate }
}

describe("PublishVacancyOnLinkedInButton", () => {
  beforeEach(() => {
    mockPreview.mockReset()
    mockPublish.mockReset()
  })

  it("opens preview modal, displays read-only post, publishes on confirm, and closes on 200", async () => {
    mockPreview.mockResolvedValue(READY_PREVIEW)
    let resolvePublish!: (value: PublishVacancyOnLinkedInOutcome) => void
    mockPublish.mockReturnValue(
      new Promise<PublishVacancyOnLinkedInOutcome>((resolve) => {
        resolvePublish = resolve
      })
    )
    const { onOutcome, navigate } = renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    expect(mockPublish).not.toHaveBeenCalled()
    expect(mockPreview).toHaveBeenCalledWith(VACANCY_GUID)

    expect(await screen.findByText(/Analista QA — Creativa Studios/)).toBeInTheDocument()
    expect(screen.getByText("Analista QA")).toBeInTheDocument()
    expect(screen.getByText("Descripción breve de la vacante.")).toBeInTheDocument()
    expect(screen.getByText("app.applicantree.com")).toBeInTheDocument()
    expect(screen.getByText("68 / 3000 caracteres")).toBeInTheDocument()

    const confirmButton = screen.getByRole("button", {
      name: "Confirmar y publicar en LinkedIn",
    })
    fireEvent.click(confirmButton)

    expect(confirmButton).toBeDisabled()
    expect(mockPublish).toHaveBeenCalledWith(VACANCY_GUID, { republish: false })

    resolvePublish({
      kind: "published",
      postUrn: "urn:li:share:123",
      publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
    })

    await waitFor(() => {
      expect(onOutcome).toHaveBeenCalledWith({
        kind: "published",
        postUrn: "urn:li:share:123",
        publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
      })
    })
    await waitForDialogClosed()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("disables confirm and shows blockReason when preview is not publishable", async () => {
    mockPreview.mockResolvedValue({
      kind: "ready",
      preview: {
        ...READY_PREVIEW.preview,
        publishable: false,
        blockReason: "La vacante debe estar publicada para compartirla.",
      },
    })
    renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    expect(
      await screen.findByText("La vacante debe estar publicada para compartirla.")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Confirmar y publicar en LinkedIn" })
    ).toBeDisabled()
    expect(mockPublish).not.toHaveBeenCalled()
  })

  it("shows preview error with retry option when GET preview fails", async () => {
    mockPreview
      .mockResolvedValueOnce({ kind: "error", code: "not_configured" })
      .mockResolvedValueOnce(READY_PREVIEW)
    renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    expect(
      await screen.findByText("No se pudo cargar la vista previa")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Confirmar y publicar en LinkedIn" })
    ).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(await screen.findByText("Analista QA")).toBeInTheDocument()
    expect(mockPreview).toHaveBeenCalledTimes(2)
  })

  it("navigates to LinkedIn when POST returns authorization_required", async () => {
    mockPreview.mockResolvedValue(READY_PREVIEW)
    const authorizeUrl =
      "https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=test"
    mockPublish.mockResolvedValue({
      kind: "authorization_required",
      authorizeUrl,
    })
    const { onOutcome, navigate } = renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )
    const confirmButton = await screen.findByRole("button", {
      name: "Confirmar y publicar en LinkedIn",
    })
    fireEvent.click(confirmButton)

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(authorizeUrl)
    })
    expect(onOutcome).toHaveBeenCalledWith({
      kind: "authorization_required",
      authorizeUrl,
    })
  })

  it("requests confirmation on already_published and sends republish: true on the second click", async () => {
    mockPreview.mockResolvedValue(READY_PREVIEW)
    mockPublish
      .mockResolvedValueOnce({
        kind: "already_published",
        postUrn: "urn:li:share:111",
        publishedAtUtc: "2026-12-10T01:00:00Z",
      })
      .mockResolvedValueOnce({
        kind: "published",
        postUrn: "urn:li:share:222",
        publicUrl: "https://app.applicantree.com/portal-oportunidades/aq-6324",
      })
    const { onOutcome, navigate } = renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )
    const confirmButton = await screen.findByRole("button", {
      name: "Confirmar y publicar en LinkedIn",
    })

    fireEvent.click(confirmButton)
    await waitFor(() => {
      expect(onOutcome).toHaveBeenCalledWith({
        kind: "already_published",
        postUrn: "urn:li:share:111",
        publishedAtUtc: "2026-12-10T01:00:00Z",
      })
    })
    expect(mockPublish).toHaveBeenNthCalledWith(1, VACANCY_GUID, {
      republish: false,
    })

    const republishButton = screen.getByRole("button", {
      name: "Publicar nuevamente en LinkedIn",
    })
    fireEvent.click(republishButton)
    await waitFor(() => {
      expect(mockPublish).toHaveBeenNthCalledWith(2, VACANCY_GUID, {
        republish: true,
      })
    })
    await waitForDialogClosed()
    expect(navigate).not.toHaveBeenCalled()
  })

  it("shows POST API errors inside the modal without closing or navigating", async () => {
    mockPreview.mockResolvedValue(READY_PREVIEW)
    mockPublish.mockResolvedValue({
      kind: "error",
      code: "permission_not_approved",
    })
    const { onOutcome, navigate } = renderButton()

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )
    const confirmButton = await screen.findByRole("button", {
      name: "Confirmar y publicar en LinkedIn",
    })
    fireEvent.click(confirmButton)

    expect(
      await screen.findByText(
        "LinkedIn aún no aprobó el permiso de publicación para tu cuenta."
      )
    ).toBeInTheDocument()
    expect(onOutcome).toHaveBeenCalledWith({
      kind: "error",
      code: "permission_not_approved",
    })
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(navigate).not.toHaveBeenCalled()
  })
})
