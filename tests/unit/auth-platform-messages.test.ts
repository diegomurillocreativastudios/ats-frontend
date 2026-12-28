import { afterEach, describe, expect, it, vi } from "vitest"

import { isExistingAccountEnumeration } from "@/lib/auth/register-otp"
import { authMessage } from "@/lib/auth/platform-auth-messages"

vi.mock("@/lib/resolve-platform-locale", () => ({
  resolvePlatformLocale: vi.fn(async () => "en"),
}))

describe("auth messages follow the environment locale", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("en español conserva los mensajes actuales", () => {
    expect(authMessage("loginFailed", "es")).toBe("Correo o contraseña incorrectos.")
    expect(authMessage("otpRequestUniform", "es")).toBe(
      "Si el correo es válido, te enviamos un código.",
    )
    expect(authMessage("forgotUniform", "es")).toBe(
      "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña.",
    )
  })

  it("en inglés no revela si la cuenta existe", () => {
    const login = authMessage("loginFailed", "en")
    const forgot = authMessage("forgotUniform", "en")
    const otp = authMessage("otpRequestUniform", "en")
    expect(login.toLowerCase()).not.toMatch(/exist|not found|unknown/)
    expect(forgot.toLowerCase()).toContain("if an account exists")
    expect(otp.toLowerCase()).toContain("if the email is valid")
  })

  it("ACCOUNT_ENUMERATION_RE detecta revelaciones en español y en inglés", () => {
    expect(
      isExistingAccountEnumeration(400, { message: "El correo ya está registrado" }),
    ).toBe(true)
    expect(
      isExistingAccountEnumeration(400, { message: "This email is already registered" }),
    ).toBe(true)
    expect(
      isExistingAccountEnumeration(400, {
        message: "Could not complete registration. Check the details and try again.",
      }),
    ).toBe(false)
  })

  it("POST /api/auth/login usa inglés cuando el ambiente está en inglés", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        headers: { get: () => null },
        json: async () => ({}),
      }),
    )
    const { POST } = await import("@/app/api/auth/login/route")
    const { NextRequest } = await import("next/server")
    const res = await POST(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "a@b.c", password: "x" }),
        headers: { "Content-Type": "application/json" },
      }),
    )
    const body = (await res.json()) as { message: string }
    expect(body.message).toBe("Incorrect email or password.")
  })
})
