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
  it("sends authenticated / to portal selection regardless of cookie role", () => {
    const res = proxy(requestWithToken("/", "candidate"))
    expect(redirectPath(res)).toBe(PORTAL_SELECTION_PATH)
  })

  it("sends authenticated auth pages to portal selection", () => {
    const res = proxy(requestWithToken("/auth/iniciar-sesion", "admin"))
    expect(redirectPath(res)).toBe(PORTAL_SELECTION_PATH)
  })

  it("does not redirect portal selection by cookie role", () => {
    const res = proxy(requestWithToken(PORTAL_SELECTION_PATH, "candidate"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })

  it("does not cross-redirect candidate and recruiter portals by cookie", () => {
    const asRecruiterOnCandidate = proxy(
      requestWithToken("/portal-candidato", "recruiter")
    )
    expect(asRecruiterOnCandidate.status).toBeLessThan(300)
    expect(asRecruiterOnCandidate.headers.get("location")).toBeNull()

    const asCandidateOnRrhh = proxy(
      requestWithToken("/portal-rrhh", "candidate")
    )
    expect(asCandidateOnRrhh.status).toBeLessThan(300)
    expect(asCandidateOnRrhh.headers.get("location")).toBeNull()
  })

  it("does not bounce servicio-no-disponible to portal selection when cookie exists", () => {
    const res = proxy(requestWithToken("/auth/servicio-no-disponible", "admin"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })
})

describe("proxy PORTAL_PRUEBAS gate", () => {
  it("con token y bandera apagada redirige /portal-pruebas y /pruebas a selección", () => {
    vi.stubEnv("PORTAL_PRUEBAS", "false")

    expect(
      redirectPath(proxy(requestWithToken("/portal-pruebas/evaluaciones", "admin"))),
    ).toBe(PORTAL_SELECTION_PATH)
    expect(
      redirectPath(proxy(requestWithToken("/pruebas/demo", "recruiter"))),
    ).toBe(PORTAL_SELECTION_PATH)
  })

  it("con token y bandera true deja pasar /portal-pruebas", () => {
    vi.stubEnv("PORTAL_PRUEBAS", "true")

    const res = proxy(requestWithToken("/portal-pruebas", "admin"))
    expect(res.status).toBeLessThan(300)
    expect(res.headers.get("location")).toBeNull()
  })

  it("sin token sigue mandando /portal-pruebas al login", () => {
    vi.stubEnv("PORTAL_PRUEBAS", "false")

    expect(redirectPath(proxy(requestWithoutToken("/portal-pruebas")))).toBe(
      "/auth/iniciar-sesion",
    )
  })
})
