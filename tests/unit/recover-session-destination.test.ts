import { describe, expect, it } from "vitest"
import { resolveRecoverSessionNext } from "@/lib/auth/recover-session-destination"

describe("resolveRecoverSessionNext", () => {
  it("defaults to portal selection", () => {
    expect(resolveRecoverSessionNext(null)).toBe("/seleccion-portal")
    expect(resolveRecoverSessionNext("https://evil.example/x")).toBe(
      "/seleccion-portal"
    )
  })

  it("rejects /api and /auth destinations", () => {
    expect(resolveRecoverSessionNext("/api/auth/me")).toBe("/seleccion-portal")
    expect(resolveRecoverSessionNext("/auth/iniciar-sesion")).toBe(
      "/seleccion-portal"
    )
  })

  it("keeps a safe portal path", () => {
    expect(resolveRecoverSessionNext("/portal-rrhh")).toBe("/portal-rrhh")
    expect(resolveRecoverSessionNext("/seleccion-portal?x=1")).toBe(
      "/seleccion-portal?x=1"
    )
  })
})
