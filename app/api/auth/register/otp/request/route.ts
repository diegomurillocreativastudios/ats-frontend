import { NextResponse, type NextRequest } from "next/server"
import {
  isValidRegisterEmail,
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
    const email = normalizeRegisterEmail(
      (body as Record<string, unknown>).email,
    )

    if (!email) {
      return jsonWithPrivateNoStore(
        { message: authMessage("emailRequired", locale) },
        { status: 400 },
      )
    }

    if (!isValidRegisterEmail(email)) {
      return jsonWithPrivateNoStore(
        { message: authMessage("emailInvalid", locale) },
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

    const res = await fetch(`${baseUrl}/auth/register/otp/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
    })

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

    if (!res.ok) {
      if (res.status === 429) {
        const headers = new Headers()
        const retryAfter = res.headers.get("retry-after")
        if (retryAfter) headers.set("retry-after", retryAfter)
        return applyPrivateNoStore(
          NextResponse.json(
            publicApiErrorBody(res.status, data, authMessage("otpRequestError", locale)),
            { status: 429, headers },
          ),
        )
      }

      if (res.status >= 500) {
        return jsonWithPrivateNoStore(
          publicApiErrorBody(res.status, data, authMessage("otpRequestError", locale)),
          { status: res.status },
        )
      }

      return jsonWithPrivateNoStore({ message: authMessage("otpRequestUniform", locale) })
    }

    return jsonWithPrivateNoStore({ message: authMessage("otpRequestUniform", locale) })
  } catch (err: unknown) {
    logServerError("register-otp-request", err)
    return jsonWithPrivateNoStore(
      { message: authMessage("otpRequestError", locale) },
      { status: 500 },
    )
  }
}
