import { afterEach, describe, expect, it, vi } from "vitest"

import {
  isPortalPruebasEnabled,
  isPortalPruebasPath,
} from "@/lib/pruebas/portal-flag"

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("isPortalPruebasEnabled", () => {
  it("enciende con true (cualquier mayúscula)", () => {
    vi.stubEnv("PORTAL_PRUEBAS", "true")
    expect(isPortalPruebasEnabled()).toBe(true)

    vi.stubEnv("PORTAL_PRUEBAS", "TRUE")
    expect(isPortalPruebasEnabled()).toBe(true)

    vi.stubEnv("PORTAL_PRUEBAS", " True ")
    expect(isPortalPruebasEnabled()).toBe(true)
  })

  it("apaga con false, vacío o ausente", () => {
    vi.stubEnv("PORTAL_PRUEBAS", "false")
    expect(isPortalPruebasEnabled()).toBe(false)

    vi.stubEnv("PORTAL_PRUEBAS", "")
    expect(isPortalPruebasEnabled()).toBe(false)

    vi.unstubAllEnvs()
    delete process.env.PORTAL_PRUEBAS
    expect(isPortalPruebasEnabled()).toBe(false)
  })
})

describe("isPortalPruebasPath", () => {
  it("reconoce /portal-pruebas y /pruebas con subrutas", () => {
    expect(isPortalPruebasPath("/portal-pruebas")).toBe(true)
    expect(isPortalPruebasPath("/portal-pruebas/evaluaciones")).toBe(true)
    expect(isPortalPruebasPath("/pruebas")).toBe(true)
    expect(isPortalPruebasPath("/pruebas/demo")).toBe(true)
  })

  it("no confunde otras rutas", () => {
    expect(isPortalPruebasPath("/portal-rrhh")).toBe(false)
    expect(isPortalPruebasPath("/portal-pruebass")).toBe(false)
    expect(isPortalPruebasPath("/pruebass")).toBe(false)
    expect(isPortalPruebasPath("/seleccion-portal")).toBe(false)
  })
})
