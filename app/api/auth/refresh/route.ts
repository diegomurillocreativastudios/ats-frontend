import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { AUTH_COOKIES } from "@/lib/auth"
import { clearAuthSessionCookies } from "@/lib/auth/clear-auth-session-cookies"
import {
  applyRefreshedSessionCookies,
  refreshBackendSession,
} from "@/lib/auth/refresh-session"
import { applyPrivateNoStore } from "@/lib/security/cache-headers"

export async function POST() {
  const isProd = process.env.NODE_ENV === "production"
  const cookieStore = await cookies()
  const refreshToken = cookieStore.get(AUTH_COOKIES.refresh)?.value
  const result = await refreshBackendSession(refreshToken)

  if (result.status === "renewed") {
    const response = applyPrivateNoStore(NextResponse.json({ success: true }))
    applyRefreshedSessionCookies(response, result.tokens, { isProd })
    return response
  }

  const response = applyPrivateNoStore(
    NextResponse.json(
      { message: result.message },
      { status: result.httpStatus }
    )
  )
  clearAuthSessionCookies(response, { isProd })
  return response
}
