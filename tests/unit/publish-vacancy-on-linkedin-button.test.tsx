import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { PublishVacancyOnLinkedInButton } from "@/components/rrhh/publish-vacancy-on-linkedin-button"

describe("PublishVacancyOnLinkedInButton", () => {
  const writeText = vi.fn()
  const openSpy = vi.fn()

  beforeEach(() => {
    writeText.mockReset()
    writeText.mockResolvedValue(undefined)
    Object.defineProperty(globalThis.navigator, "clipboard", {
      configurable: true,
      writable: true,
      value: { writeText },
    })
    openSpy.mockReset()
    openSpy.mockReturnValue({} as Window)
    vi.stubGlobal("open", openSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("starts the clipboard copy before opening LinkedIn and reports opened+copied", async () => {
    const callOrder: string[] = []
    const popup = { opener: {} as unknown } as Window
    openSpy.mockImplementation(() => {
      callOrder.push("open")
      return popup
    })
    writeText.mockImplementation(async () => {
      callOrder.push("copy")
    })
    const onResult = vi.fn()
    const shareUrl =
      "https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fats.example.com%2Fportal-oportunidades%2Fvac-1"
    const postText = "Rol\n\nPostúlate aquí:\nhttps://ats.example.com/portal-oportunidades/vac-1"

    render(
      <PublishVacancyOnLinkedInButton
        postText={postText}
        shareUrl={shareUrl}
        label="Publicar en LinkedIn"
        ariaLabel="Publicar esta vacante en LinkedIn"
        onResult={onResult}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith({ opened: true, copied: true })
    })

    expect(callOrder).toEqual(["copy", "open"])
    expect(openSpy).toHaveBeenCalledWith(shareUrl, "_blank")
    expect(popup.opener).toBeNull()
    expect(writeText).toHaveBeenCalledWith(postText)
  })

  it("reports opened=true when the tab opens even though window.open returns a window", async () => {
    const onResult = vi.fn()

    render(
      <PublishVacancyOnLinkedInButton
        postText="Texto"
        shareUrl="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fats.example.com"
        label="Publicar en LinkedIn"
        ariaLabel="Publicar esta vacante en LinkedIn"
        onResult={onResult}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith({ opened: true, copied: true })
    })
  })

  it("reports opened=true, copied=false when clipboard fails", async () => {
    writeText.mockRejectedValue(new Error("clipboard denied"))
    const onResult = vi.fn()

    render(
      <PublishVacancyOnLinkedInButton
        postText="Texto"
        shareUrl="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fats.example.com"
        label="Publicar en LinkedIn"
        ariaLabel="Publicar esta vacante en LinkedIn"
        onResult={onResult}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith({ opened: true, copied: false })
    })
  })

  it("reports opened=false, copied=true when browser blocks the popup", async () => {
    openSpy.mockReturnValue(null)
    const onResult = vi.fn()

    render(
      <PublishVacancyOnLinkedInButton
        postText="Texto"
        shareUrl="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fats.example.com"
        label="Publicar en LinkedIn"
        ariaLabel="Publicar esta vacante en LinkedIn"
        onResult={onResult}
      />
    )

    fireEvent.click(
      screen.getByRole("button", { name: "Publicar esta vacante en LinkedIn" })
    )

    await waitFor(() => {
      expect(onResult).toHaveBeenCalledWith({ opened: false, copied: true })
    })
  })
})
