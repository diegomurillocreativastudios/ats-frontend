import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"
import { AUTH_COOKIES } from "@/lib/auth"

const refreshBackendSessionMock = vi.fn()

vi.mock("@/lib/auth/refresh-session", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/auth/refresh-session")
  >("@/lib/auth/refresh-session")
  return {
    ...actual,
    refreshBackendSession: (...args: unknown[]) =>
      refreshBackendSessionMock(...args),
  }
})

import { GET as recoverSessionGet } from "@/app/api/auth/recover-session/route"

function recoverRequest(options: {
  cookies?: string
  secFetchSite?: string
  next?: string
  origin?: string
}): NextRequest {
  const url = new URL("https://app.example.com/api/auth/recover-session")
  if (options.next) url.searchParams.set("next", options.next)

  const headers = new Headers()
  if (options.cookies) headers.set("cookie", options.cookies)
  if (options.secFetchSite) headers.set("sec-fetch-site", options.secFetchSite)
  if (options.origin) headers.set("origin", options.origin)

  return new NextRequest(url, { headers })
}

function redirectPath(response: Response): string {
  const location = response.headers.get("location")
  if (!location) return ""
  return new URL(location).pathname
}

describe("GET /api/auth/recover-session", () => {
  beforeEach(() => {
    refreshBackendSessionMock.mockReset()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it("renueva y vuelve a seleccion-portal", async () => {
    refreshBackendSessionMock.mockResolvedValue({
      status: "renewed",
      tokens: {
        accessToken: "new-access",
        refreshToken: "new-refresh",
        expiresIn: 3600,
      },
    })

    const res = await recoverSessionGet(
      recoverRequest({
        cookies: `${AUTH_COOKIES.refresh}=old-refresh`,
        secFetchSite: "same-origin",
      })
    )

    expect(res.status).toBeGreaterThanOrEqual(300)
    expect(res.status).toBeLessThan(400)
    expect(redirectPath(res)).toBe("/seleccion-portal")

    const joined = (res.headers.getSetCookie?.() ?? []).join("\n")
    expect(joined).toContain("new-access")
    expect(joined).toContain(`${AUTH_COOKIES.sessionRecover}=`)
  })

  it("limpia cookies e ir a login cuando el refresh se rechaza", async () => {
    refreshBackendSessionMock.mockResolvedValue({
      status: "rejected",
      httpStatus: 401,
      message: "Sesión expirada",
    })

    const res = await recoverSessionGet(
      recoverRequest({
        cookies: `${AUTH_COOKIES.refresh}=dead`,
        secFetchSite: "same-origin",
      })
    )

    expect(redirectPath(res)).toBe("/auth/iniciar-sesion")
    const joined = (res.headers.getSetCookie?.() ?? []).join("\n")
    expect(joined).toContain(`${AUTH_COOKIES.access}=`)
    expect(joined).toContain(`${AUTH_COOKIES.refresh}=`)
  })

  it("va a servicio no disponible sin borrar cookies si el refresh no responde", async () => {
    refreshBackendSessionMock.mockResolvedValue({
      status: "unavailable",
      httpStatus: 500,
      message: "Error al renovar sesión",
    })

    const res = await recoverSessionGet(
      recoverRequest({
        cookies: `${AUTH_COOKIES.refresh}=still-valid`,
        secFetchSite: "same-origin",
      })
    )

    expect(redirectPath(res)).toBe("/auth/servicio-no-disponible")
    const joined = (res.headers.getSetCookie?.() ?? []).join("\n")
    expect(joined).not.toContain(`${AUTH_COOKIES.refresh}=`)
  })

  it("en un segundo intento limpia e ir a login", async () => {
    const res = await recoverSessionGet(
      recoverRequest({
        cookies: `${AUTH_COOKIES.sessionRecover}=1; ${AUTH_COOKIES.refresh}=x`,
        secFetchSite: "same-origin",
      })
    )

    expect(refreshBackendSessionMock).not.toHaveBeenCalled()
    expect(redirectPath(res)).toBe("/auth/iniciar-sesion")
  })

  it("cross-site no muta cookies", async () => {
    const res = await recoverSessionGet(
      recoverRequest({
        cookies: `${AUTH_COOKIES.refresh}=x`,
        secFetchSite: "cross-site",
      })
    )

    expect(refreshBackendSessionMock).not.toHaveBeenCalled()
    expect(redirectPath(res)).toBe("/seleccion-portal")
    expect(res.headers.getSetCookie?.() ?? []).toHaveLength(0)
  })
})
