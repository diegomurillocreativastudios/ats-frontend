import { NextResponse, type NextRequest } from "next/server"
import {
  AUTH_COOKIES,
  SESSION_RECOVER_COOKIE_MAX_AGE,
} from "@/lib/auth"
import { clearAuthSessionCookies } from "@/lib/auth/clear-auth-session-cookies"
import {
  getAllowedOrigins,
  resolveRequestOrigin,
} from "@/lib/auth/csrf"
import { resolveRecoverSessionNext } from "@/lib/auth/recover-session-destination"
import {
  applyRefreshedSessionCookies,
  refreshBackendSession,
} from "@/lib/auth/refresh-session"
import { applyPrivateNoStore } from "@/lib/security/cache-headers"

const LOGIN_PATH = "/auth/iniciar-sesion"
const SERVICE_UNAVAILABLE_PATH = "/auth/servicio-no-disponible"

function redirectPrivate(request: NextRequest, path: string): NextResponse {
  return applyPrivateNoStore(NextResponse.redirect(new URL(path, request.url)))
}

/**
 * Top-level navigation may refresh or clear cookies. Cross-site GETs are a no-op
 * redirect (no Set-Cookie) so they cannot mutate the session.
 */
function mayMutateSession(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase()
  if (secFetchSite === "same-origin" || secFetchSite === "none") {
    return true
  }
  if (secFetchSite === "cross-site" || secFetchSite === "same-site") {
    return false
  }

  const allowed = getAllowedOrigins(request.nextUrl.origin)
  const requestOrigin = resolveRequestOrigin(request)
  return Boolean(requestOrigin && allowed.has(requestOrigin))
}

export async function GET(request: NextRequest) {
  const isProd = process.env.NODE_ENV === "production"
  const nextPath = resolveRecoverSessionNext(
    request.nextUrl.searchParams.get("next")
  )

  if (!mayMutateSession(request)) {
    return redirectPrivate(request, nextPath)
  }

  const alreadyTried = Boolean(
    request.cookies.get(AUTH_COOKIES.sessionRecover)?.value
  )
  if (alreadyTried) {
    const response = redirectPrivate(request, LOGIN_PATH)
    clearAuthSessionCookies(response, { isProd })
    return response
  }

  const refreshToken = request.cookies.get(AUTH_COOKIES.refresh)?.value
  const result = await refreshBackendSession(refreshToken)

  if (result.status === "renewed") {
    const response = redirectPrivate(request, nextPath)
    applyRefreshedSessionCookies(response, result.tokens, { isProd })
    response.cookies.set(AUTH_COOKIES.sessionRecover, "1", {
      path: AUTH_COOKIES.path,
      maxAge: SESSION_RECOVER_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: isProd,
      httpOnly: true,
    })
    return response
  }

  if (result.status === "unavailable") {
    return redirectPrivate(request, SERVICE_UNAVAILABLE_PATH)
  }

  const response = redirectPrivate(request, LOGIN_PATH)
  clearAuthSessionCookies(response, { isProd })
  return response
}
