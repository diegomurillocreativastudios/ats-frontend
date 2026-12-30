import { afterEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import IniciarSesion from "@/app/auth/iniciar-sesion/page"
import deMessages from "@/messages/de.json"
import enMessages from "@/messages/en.json"
import esMessages from "@/messages/es.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/auth/iniciar-sesion",
  useSearchParams: () => new URLSearchParams(),
}))

const FROM = "%2Fportal-candidato%3Fpostulacion%3Dapp-1"
const CALLBACK_QUERY = "?error=linkedin_sso_failed&reason=account_needs_activation"
const messagesByLocale = {
  es: esMessages,
  en: enMessages,
  de: deMessages,
  fr: frMessages,
  it: itMessages,
}
type TestLocale = keyof typeof messagesByLocale

function renderLogin(search: string, locale: TestLocale = "es") {
  window.history.replaceState({}, "", `/auth/iniciar-sesion${search}`)
  return render(
    <NextIntlClientProvider locale={locale} messages={messagesByLocale[locale]}>
      <IniciarSesion />
    </NextIntlClientProvider>
  )
}

describe("Aviso de activación en el inicio de sesión", () => {
  afterEach(() => window.history.replaceState({}, "", "/"))

  it.each(Object.keys(messagesByLocale) as TestLocale[])(
    "muestra el texto y el enlace al registro en %s",
    (locale) => {
      renderLogin(`${CALLBACK_QUERY}&from=${FROM}`, locale)
      const { sso } = messagesByLocale[locale].Auth

      const notice = screen.getByRole("alert")
      expect(notice).toHaveTextContent(sso.errors.account_needs_activation)
      expect(
        within(notice).getByRole("link", { name: sso.createAccess })
      ).toHaveAttribute("href", `/auth/registrarse?from=${FROM}`)
    }
  )

  it("sigue visible al escribir y limpia la URL sin perder from", () => {
    renderLogin(`${CALLBACK_QUERY}&from=${FROM}`)

    fireEvent.change(screen.getByTestId("auth-login-email"), {
      target: { name: "email", value: "ana@example.com" },
    })

    expect(screen.getByTestId("auth-login-activation-notice")).toBeInTheDocument()
    expect(window.location.search).toBe(`?from=${FROM}`)
    // Un solo mensaje: el aviso reemplaza al Snackbar.
    expect(
      screen.getAllByText(esMessages.Auth.sso.errors.account_needs_activation)
    ).toHaveLength(1)
  })

  it.each(["", "&from=https%3A%2F%2Fevil.example"])(
    "enlaza al registro sin destino cuando from es %j",
    (from) => {
      renderLogin(`${CALLBACK_QUERY}${from}`)

      expect(
        screen.getByRole("link", { name: esMessages.Auth.sso.createAccess })
      ).toHaveAttribute("href", "/auth/registrarse")
    }
  )

  it("account_exists sigue mostrando solo el mensaje temporal", () => {
    renderLogin("?error=linkedin_sso_failed&reason=account_exists")

    expect(
      screen.getByText(esMessages.Auth.sso.errors.account_exists)
    ).toBeInTheDocument()
    expect(
      screen.queryByTestId("auth-login-activation-notice")
    ).not.toBeInTheDocument()
  })
})
