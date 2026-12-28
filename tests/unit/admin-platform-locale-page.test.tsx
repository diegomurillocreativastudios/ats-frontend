import { describe, expect, it, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { AdminPlatformLocaleContent } from "@/components/portal-admin/AdminPlatformLocaleContent"
import esMessages from "@/messages/es.json"

const getPlatformLocale = vi.fn()
const updatePlatformLocale = vi.fn()

vi.mock("@/lib/api/admin-platform-locale", () => ({
  getPlatformLocale: (...args: unknown[]) => getPlatformLocale(...args),
  updatePlatformLocale: (...args: unknown[]) => updatePlatformLocale(...args),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

function renderPage() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AdminPlatformLocaleContent />
    </NextIntlClientProvider>,
  )
}

describe("Admin platform locale page", () => {
  beforeEach(() => {
    sessionStorage.clear()
    getPlatformLocale.mockReset()
    updatePlatformLocale.mockReset()
    getPlatformLocale.mockResolvedValue({
      locale: "es",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      isConfigured: false,
    })
    updatePlatformLocale.mockResolvedValue({
      locale: "en",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      untranslatedTexts: [],
    })
  })

  it("sin configurar muestra selector, Guardar y pide confirmación de una sola vez", async () => {
    renderPage()

    expect(await screen.findByRole("heading", { name: "Idioma del ambiente" })).toBeInTheDocument()
    expect(screen.getByLabelText("Idioma")).toBeInTheDocument()
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(screen.getByRole("option", { name: "Deutsch" })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Idioma"), { target: { value: "de" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))

    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent(/una sola vez/i)
    expect(dialog).toHaveTextContent(/no se puede cambiar/i)
    expect(dialog).toHaveTextContent(/todas las personas/i)
    expect(dialog).toHaveTextContent(/no se traduce/i)
    expect(updatePlatformLocale).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Confirmar" }))

    await waitFor(() => {
      expect(updatePlatformLocale).toHaveBeenCalledWith({ locale: "de" })
    })
  })

  it("configurado queda en solo lectura, sin selector ni botón Guardar", async () => {
    getPlatformLocale.mockResolvedValue({
      locale: "en",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      isConfigured: true,
    })
    renderPage()

    expect(await screen.findByText(/Idioma actual/i)).toBeInTheDocument()
    expect(screen.getByText(/no se puede cambiar/i)).toBeInTheDocument()
    expect(screen.queryByLabelText("Idioma")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument()
  })

  it("tras guardar muestra los textos que no se tradujeron", async () => {
    updatePlatformLocale.mockResolvedValue({
      locale: "en",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      untranslatedTexts: [
        { catalog: "stages", key: "applied", currentText: "Postulados custom" },
      ],
    })
    renderPage()

    expect(await screen.findByLabelText("Idioma")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Idioma"), { target: { value: "en" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }))

    const item = await screen.findByRole("listitem")
    expect(item).toHaveTextContent("Postulados custom")
    expect(item).toHaveTextContent(/stages/i)
  })

  it("tras recargar conserva los textos no traducidos de la misma pestaña", async () => {
    updatePlatformLocale.mockResolvedValue({
      locale: "en",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      untranslatedTexts: [
        { catalog: "stages", key: "applied", currentText: "Postulados custom" },
      ],
    })
    const first = renderPage()

    expect(await screen.findByLabelText("Idioma")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Idioma"), { target: { value: "en" } })
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }))
    expect(await screen.findByRole("listitem")).toHaveTextContent("Postulados custom")

    first.unmount()
    getPlatformLocale.mockResolvedValue({
      locale: "en",
      enabledLocales: ["es", "en", "de", "fr", "it"],
      isConfigured: true,
    })
    renderPage()

    expect(await screen.findByText(/Idioma actual/i)).toBeInTheDocument()
    expect(screen.getByRole("listitem")).toHaveTextContent("Postulados custom")
  })

  it("si llega un 409 muestra un mensaje claro y recarga el estado", async () => {
    const conflict = Object.assign(new Error("conflict"), { status: 409 })
    updatePlatformLocale.mockRejectedValue(conflict)
    getPlatformLocale
      .mockResolvedValueOnce({
        locale: "es",
        enabledLocales: ["es", "en", "de", "fr", "it"],
        isConfigured: false,
      })
      .mockResolvedValueOnce({
        locale: "en",
        enabledLocales: ["es", "en", "de", "fr", "it"],
        isConfigured: true,
      })

    renderPage()
    expect(await screen.findByLabelText("Idioma")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }))
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar" }))

    expect(
      await screen.findByText(/ya fue configurado|ya está configurado/i),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(getPlatformLocale).toHaveBeenCalledTimes(2)
    })
    expect(screen.queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument()
  })
})
