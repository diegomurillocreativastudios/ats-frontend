import { describe, expect, it } from "vitest"
import {
  isApplicationWithdrawn,
  isApplicationWithdrawnError,
  readApplicationWithdrawnMessage,
  readWithdrawnAtUtc,
} from "@/lib/rrhh/application-withdrawal"

function apiError(status: number, body: unknown) {
  return Object.assign(new Error("Solicitud fallida"), { status, body })
}

describe("isApplicationWithdrawn", () => {
  it("decide solo por statusKey, no por el nombre del estado", () => {
    expect(isApplicationWithdrawn({ statusKey: "Withdrawn", applicationStatus: "Concluido" })).toBe(true)
    expect(isApplicationWithdrawn({ StatusKey: "withdrawn" })).toBe(true)
    expect(isApplicationWithdrawn({ statusKey: "Active", applicationStatus: "Withdrawn" })).toBe(false)
    expect(isApplicationWithdrawn({ statusKey: "Closed" })).toBe(false)
    expect(isApplicationWithdrawn({ applicationStatus: "Concluido" })).toBe(false)
    expect(isApplicationWithdrawn(null)).toBe(false)
  })
})

describe("readWithdrawnAtUtc", () => {
  it("devuelve el ISO válido o null", () => {
    expect(readWithdrawnAtUtc({ withdrawnAtUtc: "2026-11-20T15:30:00Z" })).toBe(
      "2026-11-20T15:30:00Z"
    )
    expect(readWithdrawnAtUtc({ withdrawnAtUtc: null })).toBeNull()
    expect(readWithdrawnAtUtc({ withdrawnAtUtc: "no-es-fecha" })).toBeNull()
    expect(readWithdrawnAtUtc({})).toBeNull()
  })
})

describe("isApplicationWithdrawnError / readApplicationWithdrawnMessage", () => {
  const message = "El candidato retiró esta postulación."

  it("reconoce el 409 con code APPLICATION_WITHDRAWN y lee message exacto", () => {
    const err = apiError(409, { code: "APPLICATION_WITHDRAWN", message, detail: "x" })
    expect(isApplicationWithdrawnError(err)).toBe(true)
    expect(readApplicationWithdrawnMessage(err)).toBe(message)
  })

  it("no confunde otros 409 ni errores sin body", () => {
    expect(isApplicationWithdrawnError(apiError(409, { code: "INTERVIEW_NOT_DONE" }))).toBe(false)
    expect(isApplicationWithdrawnError(apiError(409, "texto plano"))).toBe(false)
    expect(isApplicationWithdrawnError(new TypeError("Failed to fetch"))).toBe(false)
    expect(readApplicationWithdrawnMessage(apiError(409, "texto plano"))).toBeNull()
  })
})
