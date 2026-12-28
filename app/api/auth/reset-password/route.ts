import { NextResponse, type NextRequest } from "next/server"
import { authMessage, resolveAuthLocale } from "@/lib/auth/platform-auth-messages"
import { publicApiErrorBody } from "@/lib/security/public-api-error"
import { logServerError } from "@/lib/security/safe-server-log"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

export async function POST(request: NextRequest) {
  const locale = await resolveAuthLocale()
  try {
    const body = await request.json()
    const token =
      typeof body.token === "string" ? body.token.trim() : ""
    const password =
      typeof body.password === "string" ? body.password : ""

    if (!token) {
      return NextResponse.json(
        {
          message: authMessage("resetTokenRequired", locale),
        },
        { status: 400 }
      )
    }

    if (!password) {
      return NextResponse.json(
        { message: authMessage("passwordRequired", locale) },
        { status: 400 }
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return NextResponse.json(
        {
          message: authMessage("resetNotConfigured", locale),
        },
        { status: 503 }
      )
    }

    const res = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, token }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >

    if (!res.ok) {
      const headers = new Headers()
      const retryAfter = res.headers.get("retry-after")
      if (retryAfter) headers.set("retry-after", retryAfter)
      return NextResponse.json(
        publicApiErrorBody(res.status, data, authMessage("resetGeneric", locale)),
        { status: res.status, headers }
      )
    }

    return NextResponse.json({
      ok: true,
      ...data,
    })
  } catch (err: unknown) {
    logServerError("reset-password", err)
    return NextResponse.json(
      { message: authMessage("resetGeneric", locale) },
      { status: 500 }
    )
  }
}
