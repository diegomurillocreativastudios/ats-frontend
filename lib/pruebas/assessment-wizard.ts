import type {
  CompetencyDifficultyMix,
  WizardCompetency,
  WizardDifficulty,
  WizardDraftStatus,
  WizardFieldError,
} from "@/lib/api/recruiter-assessment-wizard"

/** Pasos del wizard (ATS-PR-003). Los dos primeros los valida el backend; el 3 genera, el 4 publica. */
export const WIZARD_STEPS = ["context", "configuration", "summary", "review", "application"] as const
export type WizardStepId = (typeof WIZARD_STEPS)[number]

/** Espera tras la última tecla antes de guardar en servidor (CA-F6). */
export const AUTOSAVE_DELAY_MS = 800

/** Máximo de `generationNotes`; el backend lo valida con `AssessmentGeneration:GenerationNotesMaxLength` (ATS-PR-004 CA-15). */
export const GENERATION_NOTES_MAX_LENGTH = 1000

const MAX_SUGGESTED_COMPETENCIES = 4
const WEIGHT_TOLERANCE = 0.01

/** Paso en el que se retoma un borrador. */
export function initialStepForDraft(draft: { status: WizardDraftStatus; currentStep: number }): WizardStepId {
  if (draft.status === "Published") return "application"
  if (draft.status === "Confirmed") return "review"
  return WIZARD_STEPS[Math.min(Math.max(draft.currentStep, 1), 3) - 1]
}

/** Errores del backend (`context.*`, `configuration.*`) que pertenecen a un paso, por campo. */
export function fieldErrorsForStep(errors: readonly WizardFieldError[], step: WizardStepId): Record<string, string> {
  const prefix =
    step === "context"
      ? "context."
      : step === "configuration"
        ? "configuration."
        : step === "application"
          ? "application."
          : null
  if (!prefix) return {}
  const result: Record<string, string> = {}
  for (const error of errors) {
    if (!error.field.startsWith(prefix)) continue
    const field = error.field.slice(prefix.length)
    result[field] ??= error.message
  }
  return result
}

export const WIZARD_FIELD_ERROR_KEYS = [
  "name",
  "roleTitle",
  "area",
  "seniority",
  "language",
  "competencies",
  "allowedQuestionTypes",
  "questionCount",
  "difficulty",
  "theoryPercent",
  "durationMinutes",
  "maxAttempts",
  "validityDays",
  "passingScorePercent",
  "instructions",
  "generationNotes",
  "competencyDifficultyMix",
  "autoAssignStageId",
] as const

export type WizardFieldErrorKey = (typeof WIZARD_FIELD_ERROR_KEYS)[number]

const KNOWN_FIELD_ERROR_KEYS = new Set<string>(WIZARD_FIELD_ERROR_KEYS)
const COMPETENCY_DIFFICULTY_MIX_FIELD = /^competencies\[\d+\]\.difficultyMix$/

/** Traduce errores de campo conocidos del backend y conserva el mensaje original como respaldo. */
export function localizeFieldErrors(
  errors: Record<string, string>,
  translate: (key: WizardFieldErrorKey) => string,
): Record<string, string> {
  const localized: Record<string, string> = {}
  for (const [field, fallback] of Object.entries(errors)) {
    if (KNOWN_FIELD_ERROR_KEYS.has(field)) {
      localized[field] = translate(field as WizardFieldErrorKey)
    } else if (COMPETENCY_DIFFICULTY_MIX_FIELD.test(field)) {
      localized[field] = translate("competencyDifficultyMix")
    } else {
      localized[field] = fallback
    }
  }
  return localized
}

export function weightTotal(competencies: readonly { weight: number }[]): number {
  return Math.round(competencies.reduce((sum, item) => sum + (Number(item.weight) || 0), 0) * 1000) / 1000
}

export function isWeightTotalValid(competencies: readonly { weight: number }[]): boolean {
  return competencies.length > 0 && Math.abs(weightTotal(competencies) - 100) <= WEIGHT_TOLERANCE
}

export function difficultyMixTotal(mix: CompetencyDifficultyMix): number {
  return (Number(mix.easyPercent) || 0) + (Number(mix.mediumPercent) || 0) + (Number(mix.hardPercent) || 0)
}

export function isDifficultyMixValid(mix: CompetencyDifficultyMix | null | undefined): boolean {
  if (!mix) return true
  const values = [mix.easyPercent, mix.mediumPercent, mix.hardPercent]
  if (values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return false
  return difficultyMixTotal(mix) === 100
}

export function defaultDifficultyMixFor(difficulty: WizardDifficulty | null | undefined): CompetencyDifficultyMix {
  if (difficulty === "Easy") return { easyPercent: 100, mediumPercent: 0, hardPercent: 0 }
  if (difficulty === "Hard") return { easyPercent: 0, mediumPercent: 0, hardPercent: 100 }
  return { easyPercent: 0, mediumPercent: 100, hardPercent: 0 }
}

export function findInvalidDifficultyMixFields(competencies: readonly WizardCompetency[]): string[] {
  const fields: string[] = []
  competencies.forEach((competency, index) => {
    if (!isDifficultyMixValid(competency.difficultyMix)) {
      fields.push(`competencies[${index}].difficultyMix`)
    }
  })
  return fields
}

export interface SuggestedCompetency {
  key: string
  name: string
  weight: number
  fromRequirements: true
}

function toKey(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "competencia"
  )
}

/**
 * Competencias propuestas a partir de los requisitos de la vacante: hasta 4, con pesos enteros que suman 100.
 * El reclutador puede cambiarlas; la UI las marca como "de los requisitos".
 */
export function suggestCompetencies(requirements: string | null | undefined): SuggestedCompetency[] {
  const names = (requirements ?? "")
    .split(/[,;\n]/)
    // "SQL Server (Intermedio)": the level stays in the requirements text, not in the competency name.
    .map((item) => item.replace(/\s*\([^()]*\)\s*$/, "").trim())
    .filter((item, index, all) => item.length > 0 && all.indexOf(item) === index)
    .slice(0, MAX_SUGGESTED_COMPETENCIES)
  if (names.length === 0) return []

  const base = Math.floor(100 / names.length)
  const remainder = 100 - base * names.length
  const used = new Set<string>()
  return names.map((name, index) => {
    let key = toKey(name)
    while (used.has(key)) key = `${key}-${index}`
    used.add(key)
    return { key, name, weight: base + (index < remainder ? 1 : 0), fromRequirements: true }
  })
}

/** ATS-PR-004 CA-F4: la cantidad mínima de preguntas es una por competencia. */
export function minimumQuestionCount(competencies: readonly unknown[]): number {
  return competencies.length
}

/** ATS-PR-004 CA-F4: true cuando hay una cantidad escrita menor que el número de competencias. */
export function isBelowMinimumQuestions(questionCount: number | null | undefined, competencies: readonly unknown[]): boolean {
  return typeof questionCount === "number" && competencies.length > 0 && questionCount < minimumQuestionCount(competencies)
}

/** ATS-PR-004 CA-F5: generación parcial (menos preguntas que las pedidas), o null si no aplica. */
export function partialGeneration(
  generated: number,
  requested: number | null | undefined,
): { generated: number; requested: number } | null {
  return typeof requested === "number" && generated < requested ? { generated, requested } : null
}
