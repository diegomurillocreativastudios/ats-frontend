import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { AUTH_COOKIES } from "@/lib/auth"
import { PORTAL_SELECTION_PATH } from "@/lib/portal-access"
import { proxy } from "../../proxy"

function requestWithToken(
  path: string,
  roleInCookie: string | null = null
): NextRequest {
  const cookies = [`${AUTH_COOKIES.access}=token`]
  if (roleInCookie) {
    cookies.push(
      `${AUTH_COOKIES.user}=${encodeURIComponent(
        JSON.stringify({ role: roleInCookie })
      )}`
    )
  }
  return new NextRequest(`https://dev-applicantree-ats.vercel.app${path}`, {
    headers: { cookie: cookies.join("; ") },
  })
}

function requestWithoutToken(path: string): NextRequest {
  return new NextRequest(`https://dev-applicantree-ats.vercel.app${path}`)
}

function redirectPath(response: Response): string | null {
  const location = response.headers.get("location")
  if (!location) return null
  return new URL(location).pathname
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("proxy portal selection (no role from ats_user)", () => {
  it("sends authenticated / to portal selection regardless of cookie role", async () => {
    const res = await proxy(requestWithToken("/", "candidate"))
    expect(redirectPath(res)).toBe(PORTAL_SELECTION_PATH)
  })

  it("sends authenticated auth pages to portal selection", async () => {
    const res = await proxy(requestWithToken("/auth/iniciar-sesion", "admin"))
    expect(redirectPath(res)).toBe(PORTAL_SELECTION_PATH)
  })

  it("honors a safe from on auth pages, keeping its query", async () => {
    const res = await proxy(
      requestWithToken(
        "/auth/registrarse?from=%2Fportal-candidato%3Fpostulacion%3Dapp-1"
      )
    )
    const location = new URL(res.headers.get("location") ?? "")
    expect(location.pathname + location.search).toBe(
      "/portal-candidato?postulacion=app-1"
    )
  })

  it("ignores external or looping from values", async () => {
    for (const from of ["https://evil.com", "//evil.com", "/auth/iniciar-sesion", "/api/x"]) {
      const res = await proxy(
        requestWithToken(`/auth/iniciar-sesion?from=${encodeURIComponent(from)}`)
      )
      const location = new URL(res.headers.get("location") ?? "")
      expect(location.host).toBe("dev-applicantree-ats.vercel.app")
      expect(location.pathname).toBe(PORTAL_SELECTION_PATH)
    }
  })

  it("does not redirect portal selection by cookie role", async () => {
    const res = await proxy(requestWithToken(PORTAL_SELECTION_PATH, "candidate"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })

  it("does not cross-redirect candidate and recruiter portals by cookie", async () => {
    const asRecruiterOnCandidate = await proxy(
      requestWithToken("/portal-candidato", "recruiter")
    )
    expect(asRecruiterOnCandidate.status).toBeLessThan(300)
    expect(asRecruiterOnCandidate.headers.get("location")).toBeNull()

    const asCandidateOnRrhh = await proxy(
      requestWithToken("/portal-rrhh", "candidate")
    )
    expect(asCandidateOnRrhh.status).toBeLessThan(300)
    expect(asCandidateOnRrhh.headers.get("location")).toBeNull()
  })

  it("does not bounce servicio-no-disponible to portal selection when cookie exists", async () => {
    const res = await proxy(requestWithToken("/auth/servicio-no-disponible", "admin"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })
})

describe("proxy PORTAL_PRUEBAS gate", () => {
  it("con token y bandera apagada redirige /portal-pruebas a selección", async () => {
    vi.stubEnv("PORTAL_PRUEBAS", "false")

    expect(
      redirectPath(await proxy(requestWithToken("/portal-pruebas/evaluaciones", "admin"))),
    ).toBe(PORTAL_SELECTION_PATH)
  })

  it("con token y bandera true deja pasar /portal-pruebas", async () => {
    vi.stubEnv("PORTAL_PRUEBAS", "true")

    const res = await proxy(requestWithToken("/portal-pruebas", "admin"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })

  it("sin token sigue mandando /portal-pruebas al login", async () => {
    vi.stubEnv("PORTAL_PRUEBAS", "false")

    expect(redirectPath(await proxy(requestWithoutToken("/portal-pruebas")))).toBe(
      "/auth/iniciar-sesion",
    )
  })
})
