import {
  sortLevels,
  type ProfileAcceptedTest,
  type ProfileFitStatus,
  type ProfileTrait,
  type PsychometricExpectedLevel,
  type PsychometricProfileError,
  type PsychometricProfileFieldError,
  type RecommendedTestState,
  type VacancyPsychometricProfile,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"

/** Claves bajo `PsychometricProfile.errors` en `messages/*.json`. */
export type PsychometricProfileErrorKey =
  | "notFound"
  | "vacancyClosed"
  | "notPsychometric"
  | "staleProfile"
  | "noDraft"
  | "noConfirmedProfile"
  | "noCatalogTests"
  | "noRecommendation"
  | "testNotRecommended"
  | "testAlreadySent"
  | "stageInvalid"
  | "linkMissing"
  | "aiUnavailable"
  | "durationBelowMinimum"
  | "validation"
  | "generic"

const ROOT_CODE_TO_KEY: Readonly<Record<string, PsychometricProfileErrorKey>> = {
  not_found: "notFound",
  vacancy_closed: "vacancyClosed",
  not_psychometric: "notPsychometric",
  stale_profile: "staleProfile",
  no_draft: "noDraft",
  no_confirmed_profile: "noConfirmedProfile",
  no_catalog_tests: "noCatalogTests",
  no_recommendation: "noRecommendation",
  test_not_recommended: "testNotRecommended",
  test_already_sent: "testAlreadySent",
  stage_invalid: "stageInvalid",
  link_missing: "linkMissing",
  ai_unavailable: "aiUnavailable",
  ipip_duration_below_minimum: "durationBelowMinimum",
}

/** Mensaje general para un error de la raíz; sin código conocido → validación o genérico. */
export function profileErrorKey(error: PsychometricProfileError): PsychometricProfileErrorKey {
  if (error.code && ROOT_CODE_TO_KEY[error.code]) return ROOT_CODE_TO_KEY[error.code]
  if (error.fieldErrors.length > 0) return "validation"
  return "generic"
}

/** Errores que obligan a recargar el estado con el GET 3.1. */
export function profileErrorNeedsReload(error: PsychometricProfileError): boolean {
  return error.code === "stale_profile" || error.code === "not_found"
}

const FIELD_CODE_TO_KEY: Readonly<Record<string, string>> = {
  required: "required",
  too_long: "tooLong",
  too_many: "tooMany",
  invalid_key: "invalidKey",
  duplicated_key: "duplicatedKey",
  invalid_levels: "invalidLevels",
  test_not_recommended: "testNotRecommended",
  ipip_duration_below_minimum: "durationBelowMinimum",
}

/** Clave bajo `PsychometricProfile.fieldErrors`; códigos desconocidos → `invalid`. */
export function fieldErrorKey(fieldError: PsychometricProfileFieldError): string {
  return (fieldError.code && FIELD_CODE_TO_KEY[fieldError.code]) || "invalid"
}

/** Errores por campo indexados por la ruta exacta (`traits[0].name`, `description`…). */
export function indexFieldErrors(
  fieldErrors: readonly PsychometricProfileFieldError[],
): Map<string, PsychometricProfileFieldError> {
  const map = new Map<string, PsychometricProfileFieldError>()
  for (const fieldError of fieldErrors) {
    if (!map.has(fieldError.field)) map.set(fieldError.field, fieldError)
  }
  return map
}

export type LevelsDescription =
  | { kind: "single"; level: PsychometricExpectedLevel }
  | { kind: "range"; from: PsychometricExpectedLevel; to: PsychometricExpectedLevel }
  | { kind: "none" }

/** Un nivel → "Alto"; dos vecinos → "Medio a alto". */
export function describeLevels(levels: readonly PsychometricExpectedLevel[]): LevelsDescription {
  const sorted = sortLevels(levels)
  if (sorted.length === 1) return { kind: "single", level: sorted[0] }
  if (sorted.length === 2) return { kind: "range", from: sorted[0], to: sorted[1] }
  return { kind: "none" }
}

export type AcceptedTestStatus = "ready" | "sent" | "stopped" | "inactive"

/** Tabla `sent` × `isActive` del contrato. */
export function acceptedTestStatus(test: Pick<ProfileAcceptedTest, "sent" | "isActive">): AcceptedTestStatus {
  if (test.sent) return test.isActive ? "sent" : "stopped"
  return test.isActive ? "ready" : "inactive"
}

/** Quitar (3.8) solo si no se envió a nadie y sigue activa. */
export function canRemoveAcceptedTest(test: Pick<ProfileAcceptedTest, "sent" | "isActive">): boolean {
  return !test.sent && test.isActive
}

/** "Dejar de enviar a candidatos nuevos" (3.9): enviada y todavía activa. */
export function canStopSendingAcceptedTest(test: Pick<ProfileAcceptedTest, "sent" | "isActive">): boolean {
  return test.sent && test.isActive
}

/** El envío automático solo se cambia mientras la prueba está activa. */
export function canChangeAutoAssign(test: Pick<ProfileAcceptedTest, "isActive">): boolean {
  return test.isActive
}

/** En `linked` o `sent` el back solo aplica `autoAssign`. */
export function isAcceptConfigLocked(state: RecommendedTestState): boolean {
  return state !== "available"
}

export type ProfileScreenStage = "empty" | "draft" | "confirmed"

/** Qué pinta la pantalla: con borrador manda la vista previa; si no, el perfil vigente. */
export function profileScreenStage(profile: VacancyPsychometricProfile): ProfileScreenStage {
  if (profile.draft) return "draft"
  if (profile.current) return "confirmed"
  return "empty"
}

/** Lista editable de un borrador a un payload de PUT; descarta vacíos del cliente. */
export function emptyTrait(): ProfileTrait {
  return { key: "", name: "", description: null, expectedLevels: ["medium"], rationale: null }
}

/**
 * Verde de la marca para lo que cumple o supera lo esperado ("dentro" y "por encima"). Por debajo, en el límite
 * y sin medir quedan neutros (nunca rojo): la comparación no es aprobado/reprobado ni un puntaje.
 * El back ya resuelve "por encima/por debajo" por escala (en neuroticismo, estar abajo es favorable): el front solo usa `status`.
 */
export function profileFitStatusTone(status: ProfileFitStatus): string {
  switch (status) {
    case "inside":
    case "exceeds":
      return "border-vo-purple/40 bg-muted text-foreground"
    case "outside":
      return "border-slate-300 bg-white text-foreground"
    case "borderline":
      return "border-dashed border-slate-300 bg-white text-foreground"
    case "not_measured":
      return "border-slate-300 bg-white text-muted-foreground"
  }
}

/** Rasgos que cumplen lo esperado: dentro + por encima. */
export function profileFitMetCount(counts: { inside: number; exceeds: number }): number {
  return counts.inside + counts.exceeds
}
