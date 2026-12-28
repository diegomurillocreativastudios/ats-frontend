import { NextResponse, type NextRequest } from "next/server"
import { authMessage, resolveAuthLocale } from "@/lib/auth/platform-auth-messages"
import { publicApiErrorBody } from "@/lib/security/public-api-error"
import { logServerError } from "@/lib/security/safe-server-log"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

const isDev = process.env.NODE_ENV === "development"

const ACCOUNT_MISSING_MESSAGE_RE =
  /not\s*found|no\s*(encontrad[oa]|existe)|email\s*not\s*found|cuenta\s*no\s*existe|user\s*not\s*found|does\s*not\s*exist/i

/**
 * Detecta respuestas del backend que revelan si el correo está registrado.
 * Solo normalizamos 404 y 400 de enumeración; 429/5xx y validación propia se reenvían.
 */
function isAccountMissingEnumeration(
  status: number,
  data: Record<string, unknown>,
): boolean {
  if (status === 404) return true
  if (status !== 400) return false

  if ("exists" in data || "success" in data) return true

  const raw = data.message ?? data.detail ?? data.Message
  const text = Array.isArray(raw) ? raw[0] : raw
  if (typeof text !== "string") return false
  return ACCOUNT_MISSING_MESSAGE_RE.test(text)
}

export async function POST(request: NextRequest) {
  const locale = await resolveAuthLocale()
  try {
    const body = await request.json()
    const email = typeof body.email === "string" ? body.email.trim() : ""

    if (!email) {
      return NextResponse.json(
        { message: authMessage("emailRequired", locale) },
        { status: 400 }
      )
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { message: authMessage("emailInvalid", locale) },
        { status: 400 }
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return NextResponse.json(
        {
          message: authMessage("serviceNotConfigured", locale),
        },
        { status: 503 }
      )
    }

    const res = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >

    if (isDev) {
      console.info("[forgot-password] backend HTTP", res.status)
    }

    if (!res.ok) {
      if (isAccountMissingEnumeration(res.status, data)) {
        return NextResponse.json({ message: authMessage("forgotUniform", locale) })
      }

      if (isDev) {
        logServerError("forgot-password", data)
      }

      const headers = new Headers()
      const retryAfter = res.headers.get("retry-after")
      if (retryAfter) headers.set("retry-after", retryAfter)
      return NextResponse.json(
        publicApiErrorBody(res.status, data, authMessage("forgotGeneric", locale)),
        { status: res.status, headers }
      )
    }

    const message =
      typeof data.message === "string"
        ? data.message
        : typeof data.Message === "string"
          ? data.Message
          : authMessage("forgotUniform", locale)

    return NextResponse.json({ message })
  } catch (err: unknown) {
    logServerError("forgot-password", err)
    return NextResponse.json(
      { message: authMessage("forgotGeneric", locale) },
      { status: 500 }
    )
  }
}
