/**
 * Consentimiento general de la toma (T2800). El backend solo dice si se exige y con qué versión;
 * el texto lo arma el front con lo que ya trae el payload (tipo de prueba, tiempo límite, cámara).
 */

export interface AssessmentConsentSettings {
  required: boolean
  textVersion: string
}

export interface AssessmentConsent {
  accepted: true
  textVersion: string
}

export type ConsentControlKey =
  | "webcam"
  | "tab"
  | "clipboard"
  | "questionTime"
  | "autosave"
  | "timeLimit"

function rec(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** `null` si el backend no manda el bloque: la toma sigue como antes, sin pantalla de consentimiento. */
export function normalizeConsentSettings(raw: unknown): AssessmentConsentSettings | null {
  const r = rec(raw)
  if (!r) return null
  return {
    required: r.required === true,
    textVersion: typeof r.textVersion === "string" ? r.textVersion : "",
  }
}

export function buildConsent(settings: AssessmentConsentSettings): AssessmentConsent {
  return { accepted: true, textVersion: settings.textVersion }
}

/** `true` si hay que mostrar la pantalla de consentimiento antes de iniciar. */
export function isConsentRequired(settings: AssessmentConsentSettings | null): boolean {
  return settings?.required === true
}

/** 409 `consent_required` (también cuando la versión del texto ya no coincide). */
export function isConsentRequiredError(error: unknown): boolean {
  const body = rec(rec(error)?.body)
  return body?.code === "consent_required"
}

/** Controles activos a listar: solo los que aplican a esta prueba. */
export function consentControlKeys(options: {
  hasWebcam: boolean
  hasTimeLimit: boolean
}): ConsentControlKey[] {
  const keys: ConsentControlKey[] = []
  if (options.hasWebcam) keys.push("webcam")
  keys.push("tab", "clipboard", "questionTime", "autosave")
  if (options.hasTimeLimit) keys.push("timeLimit")
  return keys
}
