import { describe, expect, it } from "vitest"

import {
  acceptedTestStatus,
  canChangeAutoAssign,
  canRemoveAcceptedTest,
  canStopSendingAcceptedTest,
  describeLevels,
  fieldErrorKey,
  indexFieldErrors,
  isAcceptConfigLocked,
  profileErrorKey,
  profileErrorNeedsReload,
  profileFitMetCount,
  profileFitStatusTone,
  profileScreenStage,
} from "@/lib/pruebas/psychometric-profile"
import type {
  PsychometricProfileError,
  VacancyPsychometricProfile,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"

const error = (over: Partial<PsychometricProfileError> = {}): PsychometricProfileError => ({
  status: 400,
  code: null,
  message: null,
  fieldErrors: [],
  outOfScope: [],
  ...over,
})

describe("profileErrorKey", () => {
  it("traduce por código de la raíz", () => {
    expect(profileErrorKey(error({ code: "not_psychometric" }))).toBe("notPsychometric")
    expect(profileErrorKey(error({ code: "stale_profile" }))).toBe("staleProfile")
    expect(profileErrorKey(error({ code: "ai_unavailable" }))).toBe("aiUnavailable")
    expect(profileErrorKey(error({ code: "ipip_duration_below_minimum" }))).toBe("durationBelowMinimum")
  })

  it("sin código pero con errores por campo es validación", () => {
    expect(profileErrorKey(error({ fieldErrors: [{ field: "description", code: "required" }] }))).toBe("validation")
  })

  it("código desconocido sin campos es genérico", () => {
    expect(profileErrorKey(error({ code: "algo_nuevo" }))).toBe("generic")
    expect(profileErrorKey(error())).toBe("generic")
  })
})

describe("profileErrorNeedsReload", () => {
  it("recarga con stale_profile y not_found", () => {
    expect(profileErrorNeedsReload(error({ code: "stale_profile" }))).toBe(true)
    expect(profileErrorNeedsReload(error({ code: "not_found" }))).toBe(true)
    expect(profileErrorNeedsReload(error({ code: "no_draft" }))).toBe(false)
  })
})

describe("fieldErrorKey / indexFieldErrors", () => {
  it("mapea códigos conocidos y manda los desconocidos a invalid", () => {
    expect(fieldErrorKey({ field: "a", code: "too_long" })).toBe("tooLong")
    expect(fieldErrorKey({ field: "a", code: "invalid_levels" })).toBe("invalidLevels")
    expect(fieldErrorKey({ field: "a", code: "otro" })).toBe("invalid")
    expect(fieldErrorKey({ field: "a", code: null })).toBe("invalid")
  })

  it("indexa por ruta y conserva el primero", () => {
    const map = indexFieldErrors([
      { field: "traits[0].name", code: "required" },
      { field: "traits[0].name", code: "too_long" },
    ])
    expect(map.get("traits[0].name")?.code).toBe("required")
  })
})

describe("describeLevels", () => {
  it("distingue un nivel, un rango y vacío", () => {
    expect(describeLevels(["high"])).toEqual({ kind: "single", level: "high" })
    expect(describeLevels(["high", "medium"])).toEqual({ kind: "range", from: "medium", to: "high" })
    expect(describeLevels([])).toEqual({ kind: "none" })
  })
})

describe("estado de las pruebas aceptadas", () => {
  it("sigue la tabla sent × isActive del contrato", () => {
    expect(acceptedTestStatus({ sent: false, isActive: true })).toBe("ready")
    expect(acceptedTestStatus({ sent: true, isActive: true })).toBe("sent")
    expect(acceptedTestStatus({ sent: true, isActive: false })).toBe("stopped")
    expect(acceptedTestStatus({ sent: false, isActive: false })).toBe("inactive")
  })

  it("solo se quita una prueba activa que no se envió", () => {
    expect(canRemoveAcceptedTest({ sent: false, isActive: true })).toBe(true)
    expect(canRemoveAcceptedTest({ sent: true, isActive: true })).toBe(false)
    expect(canRemoveAcceptedTest({ sent: false, isActive: false })).toBe(false)
  })

  it("solo se deja de enviar una prueba enviada y activa", () => {
    expect(canStopSendingAcceptedTest({ sent: true, isActive: true })).toBe(true)
    expect(canStopSendingAcceptedTest({ sent: true, isActive: false })).toBe(false)
    expect(canStopSendingAcceptedTest({ sent: false, isActive: true })).toBe(false)
  })

  it("el envío automático solo cambia con la prueba activa", () => {
    expect(canChangeAutoAssign({ isActive: true })).toBe(true)
    expect(canChangeAutoAssign({ isActive: false })).toBe(false)
  })

  it("en linked o sent solo se aplica autoAssign", () => {
    expect(isAcceptConfigLocked("available")).toBe(false)
    expect(isAcceptConfigLocked("linked")).toBe(true)
    expect(isAcceptConfigLocked("sent")).toBe(true)
  })
})

describe("profileScreenStage", () => {
  const base = { draft: null, current: null } as unknown as VacancyPsychometricProfile
  const version = { id: "v" } as unknown as NonNullable<VacancyPsychometricProfile["draft"]>

  it("manda el borrador, luego el vigente, luego vacío", () => {
    expect(profileScreenStage(base)).toBe("empty")
    expect(profileScreenStage({ ...base, current: version })).toBe("confirmed")
    expect(profileScreenStage({ ...base, current: version, draft: version })).toBe("draft")
  })
})

describe("profileFitStatusTone", () => {
  it("'dentro' y 'por encima' van en verde de la marca", () => {
    expect(profileFitStatusTone("inside")).toMatch(/vo-purple/)
    expect(profileFitStatusTone("exceeds")).toBe(profileFitStatusTone("inside"))
  })

  it("por debajo, en el límite y sin medir quedan neutros, sin rojo ni colores de alerta", () => {
    for (const status of ["outside", "borderline", "not_measured"] as const) {
      expect(profileFitStatusTone(status)).not.toMatch(/green|red|emerald|rose|amber|orange|vo-purple|bg-muted/)
    }
  })
})

describe("profileFitMetCount", () => {
  it("suma dentro y por encima", () => {
    expect(profileFitMetCount({ inside: 3, exceeds: 1 })).toBe(4)
    expect(profileFitMetCount({ inside: 0, exceeds: 0 })).toBe(0)
  })
})
