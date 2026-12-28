import { type NextRequest, NextResponse } from "next/server"
import {
  createAuthSessionResponse,
  extractBackendErrorMessage,
} from "@/lib/auth/server-auth-session"
import { authMessage, resolveAuthLocale } from "@/lib/auth/platform-auth-messages"
import {
  applyPrivateNoStore,
  jsonWithPrivateNoStore,
} from "@/lib/security/cache-headers"
import { logServerError } from "@/lib/security/safe-server-log"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

export async function POST(request: NextRequest) {
  const locale = await resolveAuthLocale()
  try {
    const body = await request.json()
    const { email, password } = body

    if (!email || !password) {
      return jsonWithPrivateNoStore(
        { message: authMessage("loginMissingFields", locale) },
        { status: 400 }
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    const res = await fetch(`${baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

    if (!res.ok) {
      const message = extractBackendErrorMessage(
        data,
        authMessage("loginFailed", locale)
      )
      const headers = new Headers()
      const retryAfter = res.headers.get("retry-after")
      if (retryAfter) headers.set("retry-after", retryAfter)
      return applyPrivateNoStore(
        NextResponse.json({ message }, { status: res.status, headers })
      )
    }

    return createAuthSessionResponse(baseUrl, data, {
      fallbackEmail: String(email || "").trim(),
    })
  } catch (err: unknown) {
    logServerError("auth-login", err)
    return jsonWithPrivateNoStore(
      { message: authMessage("loginGeneric", locale) },
      { status: 500 }
    )
  }
}
