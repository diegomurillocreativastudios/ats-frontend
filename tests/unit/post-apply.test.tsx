import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PostApplyNextSteps } from "@/components/public/post-apply-next-steps"
import { withAuthFrom } from "@/lib/auth/auth-from"
import {
  buildApplicationPortalHref,
  buildPostApplyRegisterHref,
  clearPostApplyEmail,
  readPostApplyEmail,
  savePostApplyEmail,
} from "@/lib/post-apply"
import deMessages from "@/messages/de.json"
import enMessages from "@/messages/en.json"
import esMessages from "@/messages/es.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

const copy = esMessages.PublicOpportunities.applicationForm.nextSteps

function renderSteps(props: React.ComponentProps<typeof PostApplyNextSteps>) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <PostApplyNextSteps {...props} />
    </NextIntlClientProvider>
  )
}

const href = (name: string) =>
  screen.getByRole("link", { name }).getAttribute("href")

afterEach(() => vi.unstubAllEnvs())

describe("enlaces post-aplicación", () => {
  it("abre el portal en la postulación, o en el inicio si no hay id", () => {
    expect(buildApplicationPortalHref("app-1")).toBe(
      "/portal-candidato?postulacion=app-1"
    )
    expect(buildApplicationPortalHref(null)).toBe("/portal-candidato")
  })

  it("codifica el destino completo dentro de from", () => {
    expect(buildPostApplyRegisterHref("app-1")).toBe(
      "/auth/registrarse?from=%2Fportal-candidato%3Fpostulacion%3Dapp-1"
    )
  })

  it("descarta destinos externos", () => {
    expect(withAuthFrom("/auth/registrarse", "//evil.com")).toBe("/auth/registrarse")
    expect(withAuthFrom("/auth/registrarse", null)).toBe("/auth/registrarse")
  })

  it("guarda y limpia el correo en la sesión del navegador", () => {
    savePostApplyEmail(" ana@example.com ")
    expect(readPostApplyEmail()).toBe("ana@example.com")
    clearPostApplyEmail()
    expect(readPostApplyEmail()).toBe("")
  })
})

describe("PostApplyNextSteps", () => {
  beforeEach(() => vi.stubEnv("NEXT_PUBLIC_POST_APPLY_ACCESS", "true"))

  it("con sesión lleva directo a la postulación", () => {
    renderSteps({ viewer: "candidate", applicationId: "app-1" })
    expect(href(copy.viewApplication)).toBe("/portal-candidato?postulacion=app-1")
    expect(screen.queryByRole("link", { name: copy.createAccess })).toBeNull()
  })

  it("sin sesión ofrece crear acceso e iniciar sesión con el mismo destino", () => {
    renderSteps({ viewer: "guest", applicationId: "app-1" })
    const from = "from=%2Fportal-candidato%3Fpostulacion%3Dapp-1"
    expect(href(copy.createAccess)).toBe(`/auth/registrarse?${from}`)
    expect(href(copy.signIn)).toBe(`/auth/iniciar-sesion?${from}`)
  })

  it("con la bandera apagada no ofrece crear acceso", () => {
    vi.stubEnv("NEXT_PUBLIC_POST_APPLY_ACCESS", "")
    renderSteps({ viewer: "guest" })
    expect(screen.queryByRole("link", { name: copy.createAccess })).toBeNull()
    expect(screen.getByText(copy.bodySignIn)).toBeInTheDocument()
    expect(href(copy.signIn)).toBe("/auth/iniciar-sesion?from=%2Fportal-candidato")
  })

  it("al personal solo le ofrece volver", () => {
    renderSteps({ viewer: "staff", applicationId: "app-1" })
    expect(screen.getAllByRole("link")).toHaveLength(1)
  })

  it("tiene las mismas claves en los cinco idiomas", () => {
    for (const messages of [enMessages, deMessages, frMessages, itMessages]) {
      expect(
        Object.keys(messages.PublicOpportunities.applicationForm.nextSteps)
      ).toEqual(Object.keys(copy))
      expect(messages.CandidatePortal.process.appliedOn).toContain("{date}")
    }
  })
})
