import { NextResponse, type NextRequest } from "next/server"
import {
  isValidRegisterEmail,
  isValidRegisterOtpCode,
  normalizeRegisterEmail,
} from "@/lib/auth/register-otp"
import { authMessage, resolveAuthLocale } from "@/lib/auth/platform-auth-messages"
import { publicApiErrorBody } from "@/lib/security/public-api-error"
import {
  applyPrivateNoStore,
  jsonWithPrivateNoStore,
} from "@/lib/security/cache-headers"
import { logServerError } from "@/lib/security/safe-server-log"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"

export async function POST(request: NextRequest) {
  const locale = await resolveAuthLocale()
  try {
    const body = await request.json().catch(() => ({}))
    const payload = body as Record<string, unknown>
    const email = normalizeRegisterEmail(payload.email)
    const code = typeof payload.code === "string" ? payload.code.trim() : ""

    if (!email || !isValidRegisterEmail(email) || !isValidRegisterOtpCode(code)) {
      return jsonWithPrivateNoStore(
        { message: authMessage("otpGenericError", locale) },
        { status: 400 },
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return jsonWithPrivateNoStore(
        {
          message: authMessage("serviceNotConfigured", locale),
        },
        { status: 503 },
      )
    }

    const res = await fetch(`${baseUrl}/auth/register/otp/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

    if (!res.ok) {
      const headers = new Headers()
      const retryAfter = res.headers.get("retry-after")
      if (retryAfter) headers.set("retry-after", retryAfter)

      if (res.status === 401) {
        return applyPrivateNoStore(
          NextResponse.json(
            { message: authMessage("otpInvalidCode", locale) },
            { status: 401, headers },
          ),
        )
      }

      return applyPrivateNoStore(
        NextResponse.json(
          publicApiErrorBody(res.status, data, authMessage("otpGenericError", locale)),
          { status: res.status, headers },
        ),
      )
    }

    return jsonWithPrivateNoStore({ message: authMessage("otpCheckOk", locale) })
  } catch (err: unknown) {
    logServerError("register-otp-check", err)
    return jsonWithPrivateNoStore(
      { message: authMessage("otpGenericError", locale) },
      { status: 500 },
    )
  }
}
