import { NextResponse } from "next/server"
import { AUTH_COOKIES } from "@/lib/auth"
import {
  generateCsrfToken,
  setCsrfCookie,
} from "@/lib/auth/csrf"
import { bffRouteMessage, resolveBffLocale } from "@/lib/bff-route-messages"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

export type RenewedSessionTokens = {
  accessToken: string
  refreshToken: string
  expiresIn: number
}

export type RefreshSessionResult =
  | { status: "renewed"; tokens: RenewedSessionTokens }
  | { status: "rejected"; httpStatus: number; message: string }
  | { status: "unavailable"; httpStatus: number; message: string }

/**
 * Calls the backend refresh endpoint. Does not touch cookies.
 */
export async function refreshBackendSession(
  refreshToken: string | null | undefined
): Promise<RefreshSessionResult> {
  const locale = await resolveBffLocale()
  const trimmed = refreshToken?.trim()
  if (!trimmed) {
    return {
      status: "rejected",
      httpStatus: 401,
      message: bffRouteMessage("refreshMissingToken", locale),
    }
  }

  const baseUrl = getServerBackendBaseUrl()
  if (!baseUrl) {
    return {
      status: "unavailable",
      httpStatus: 503,
      message: bffRouteMessage("serviceUnavailable", locale),
    }
  }

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: trimmed }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >

    if (!res.ok) {
      const message =
        (typeof data.message === "string" && data.message) ||
        (typeof data.detail === "string" && data.detail) ||
        bffRouteMessage("sessionExpired", locale)

      if (res.status === 401 || res.status === 403) {
        return {
          status: "rejected",
          httpStatus: res.status,
          message,
        }
      }

      return {
        status: "unavailable",
        httpStatus: res.status,
        message,
      }
    }

    const accessToken =
      (typeof data.accessToken === "string" && data.accessToken) ||
      (typeof data.token === "string" && data.token) ||
      null
    const newRefreshToken =
      (typeof data.refreshToken === "string" && data.refreshToken) || trimmed
    const expiresIn = Number(data.expiresIn) || 3600

    if (!accessToken) {
      return {
        status: "rejected",
        httpStatus: 502,
        message: bffRouteMessage("missingToken", locale),
      }
    }

    return {
      status: "renewed",
      tokens: {
        accessToken,
        refreshToken: newRefreshToken,
        expiresIn,
      },
    }
  } catch {
    return {
      status: "unavailable",
      httpStatus: 500,
      message: bffRouteMessage("refreshFailed", locale),
    }
  }
}

/**
 * Writes access, refresh, expires and CSRF cookies after a successful refresh.
 */
export function applyRefreshedSessionCookies(
  response: NextResponse,
  tokens: RenewedSessionTokens,
  options: { isProd?: boolean } = {}
): void {
  const isProd = options.isProd ?? process.env.NODE_ENV === "production"
  const expiresAt = Math.floor(Date.now() / 1000) + tokens.expiresIn

  response.cookies.set(AUTH_COOKIES.access, tokens.accessToken, {
    path: AUTH_COOKIES.path,
    maxAge: tokens.expiresIn,
    sameSite: "lax",
    secure: isProd,
    httpOnly: true,
  })

  response.cookies.set(AUTH_COOKIES.expires, String(expiresAt), {
    path: AUTH_COOKIES.path,
    maxAge: tokens.expiresIn,
    sameSite: "lax",
    secure: isProd,
    httpOnly: false,
  })

  response.cookies.set(AUTH_COOKIES.refresh, tokens.refreshToken, {
    path: AUTH_COOKIES.path,
    maxAge: 60 * 60 * 24 * 7,
    sameSite: "lax",
    secure: isProd,
    httpOnly: true,
  })

  setCsrfCookie(response, generateCsrfToken(), {
    maxAge: Math.max(tokens.expiresIn, 60 * 60 * 24 * 7),
    isProd,
  })
}
