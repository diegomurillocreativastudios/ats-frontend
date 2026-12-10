import { describe, expect, it } from "vitest"
import {
  buildConsent,
  consentControlKeys,
  isConsentRequired,
  isConsentRequiredError,
  normalizeConsentSettings,
} from "@/lib/candidato/consent"
import { startBody } from "@/lib/candidato/webcam"

describe("consent settings", () => {
  it("normaliza el bloque del payload", () => {
    expect(normalizeConsentSettings({ required: true, textVersion: "v1" })).toEqual({
      required: true,
      textVersion: "v1",
    })
  })

  it("sin bloque no se pide consentimiento", () => {
    expect(normalizeConsentSettings(undefined)).toBeNull()
    expect(isConsentRequired(null)).toBe(false)
    expect(isConsentRequired({ required: false, textVersion: "v1" })).toBe(false)
    expect(isConsentRequired({ required: true, textVersion: "v1" })).toBe(true)
  })

  it("construye el consentimiento con la versión recibida", () => {
    expect(buildConsent({ required: true, textVersion: "v1" })).toEqual({ accepted: true, textVersion: "v1" })
  })
})

describe("consentControlKeys", () => {
  it("lista solo los controles que aplican", () => {
    expect(consentControlKeys({ hasWebcam: false, hasTimeLimit: false })).toEqual([
      "tab",
      "clipboard",
      "questionTime",
      "autosave",
    ])
    expect(consentControlKeys({ hasWebcam: true, hasTimeLimit: true })).toEqual([
      "webcam",
      "tab",
      "clipboard",
      "questionTime",
      "autosave",
      "timeLimit",
    ])
  })
})

describe("isConsentRequiredError", () => {
  it("detecta el código 409 del backend", () => {
    expect(isConsentRequiredError({ status: 409, body: { code: "consent_required" } })).toBe(true)
    expect(isConsentRequiredError({ status: 409, body: { code: "webcam_consent_required" } })).toBe(false)
    expect(isConsentRequiredError(null)).toBe(false)
  })
})

describe("startBody", () => {
  it("sin consentimientos sigue siendo {}", () => {
    expect(startBody(null)).toBe("{}")
  })

  it("manda consent y, solo con cámara, webcamConsent", () => {
    const consent = { accepted: true as const, textVersion: "v1" }
    expect(JSON.parse(startBody(null, consent))).toEqual({ consent })
    expect(JSON.parse(startBody(consent, consent))).toEqual({ consent, webcamConsent: consent })
  })
})
