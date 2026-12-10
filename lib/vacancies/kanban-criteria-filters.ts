/**
 * Criterios opcionales del tablero (kanban) de la vacante.
 * Fuente: `GET /api/recruiter/vacancies/{id}/applications` — el backend no oculta
 * tarjetas: las ordena por criterios cumplidos y devuelve `criteriaMatch` en cada una.
 */

export const KANBAN_EDUCATION_LEVELS = [
  "HighSchool",
  "Technical",
  "University",
  "Postgraduate",
  "Doctorate",
] as const
export type KanbanEducationLevel = (typeof KANBAN_EDUCATION_LEVELS)[number]

/** Valores aceptados por el backend (sin tildes, en minúsculas). */
export const KANBAN_LANGUAGE_VALUES = [
  "ingles",
  "espanol",
  "frances",
  "portugues",
  "aleman",
  "italiano",
  "japones",
  "coreano",
  "ruso",
  "arabe",
] as const

export const KANBAN_CRITERIA_KEYS = [
  "country",
  "salary",
  "score",
  "experience",
  "languages",
  "education",
] as const
export type KanbanCriterionKey = (typeof KANBAN_CRITERIA_KEYS)[number]

export interface KanbanCriteriaFilters {
  /** ISO 3166-1 alpha-2 en mayúsculas, o "". */
  countryCode: string
  salaryNearVacancy: boolean
  /** Porcentaje 0–100 como lo ve el usuario, o null. */
  minScorePercent: number | null
  minYearsExperience: number | null
  languages: string[]
  educationLevel: KanbanEducationLevel | ""
}

export const EMPTY_KANBAN_CRITERIA_FILTERS: KanbanCriteriaFilters = {
  countryCode: "",
  salaryNearVacancy: false,
  minScorePercent: null,
  minYearsExperience: null,
  languages: [],
  educationLevel: "",
}

export interface KanbanCriteriaMatch {
  matchedCount: number
  totalCount: number
  matchedCriteria: KanbanCriterionKey[]
}

function finiteOrNull(value: number | null): number | null {
  return value != null && Number.isFinite(value) ? value : null
}

/** Normaliza (recorta/valida) para que solo queden criterios realmente activos. */
export function normalizeKanbanCriteriaFilters(
  raw: Partial<KanbanCriteriaFilters>
): KanbanCriteriaFilters {
  const country = String(raw.countryCode ?? "").trim().toUpperCase()
  const score = finiteOrNull(raw.minScorePercent ?? null)
  const years = finiteOrNull(raw.minYearsExperience ?? null)
  const languages = Array.from(
    new Set(
      (raw.languages ?? [])
        .map((l) => String(l).trim().toLowerCase())
        .filter(Boolean)
    )
  )
  const education = KANBAN_EDUCATION_LEVELS.find(
    (level) => level === raw.educationLevel
  )
  return {
    countryCode: country,
    salaryNearVacancy: raw.salaryNearVacancy === true,
    minScorePercent: score,
    minYearsExperience: years,
    languages,
    educationLevel: education ?? "",
  }
}

export function countActiveKanbanCriteria(
  filters: KanbanCriteriaFilters
): number {
  const f = normalizeKanbanCriteriaFilters(filters)
  return (
    (f.countryCode ? 1 : 0) +
    (f.salaryNearVacancy ? 1 : 0) +
    (f.minScorePercent != null ? 1 : 0) +
    (f.minYearsExperience != null ? 1 : 0) +
    (f.languages.length > 0 ? 1 : 0) +
    (f.educationLevel ? 1 : 0)
  )
}

function trimNumber(n: number): string {
  return String(Math.round(n * 10000) / 10000)
}

/**
 * Query string del backend. Solo incluye criterios activos: nunca manda
 * `false`, vacíos ni `minScore=` en blanco. Sin criterios devuelve `""`.
 */
export function buildKanbanCriteriaSearchParams(
  filters: KanbanCriteriaFilters
): URLSearchParams {
  const f = normalizeKanbanCriteriaFilters(filters)
  const params = new URLSearchParams()
  if (f.countryCode) params.set("countryCode", f.countryCode)
  if (f.salaryNearVacancy) params.set("salaryNearVacancy", "true")
  if (f.minScorePercent != null) {
    const clamped = Math.min(100, Math.max(0, f.minScorePercent))
    params.set("minScore", trimNumber(clamped / 100))
  }
  if (f.minYearsExperience != null) {
    params.set(
      "minYearsExperience",
      trimNumber(Math.min(100, Math.max(0, f.minYearsExperience)))
    )
  }
  for (const language of f.languages) params.append("languages", language)
  if (f.educationLevel) params.set("educationLevel", f.educationLevel)
  return params
}

/** Clave estable para detectar cambios de filtros. */
export function kanbanCriteriaKey(filters: KanbanCriteriaFilters): string {
  return buildKanbanCriteriaSearchParams(filters).toString()
}

/* ----- Persistencia en la URL de la página (claves cortas `kf*`) ----- */

const URL_KEYS = {
  country: "kfCountry",
  salary: "kfSalary",
  score: "kfScore",
  years: "kfYears",
  languages: "kfLang",
  education: "kfEdu",
} as const

export const KANBAN_FILTER_URL_KEYS: readonly string[] = Object.values(URL_KEYS)

function parseNumber(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function readKanbanCriteriaFromUrl(
  search: Pick<URLSearchParams, "get">
): KanbanCriteriaFilters {
  return normalizeKanbanCriteriaFilters({
    countryCode: search.get(URL_KEYS.country) ?? "",
    salaryNearVacancy: search.get(URL_KEYS.salary) === "1",
    minScorePercent: parseNumber(search.get(URL_KEYS.score)),
    minYearsExperience: parseNumber(search.get(URL_KEYS.years)),
    languages: (search.get(URL_KEYS.languages) ?? "").split(","),
    educationLevel: (search.get(URL_KEYS.education) ??
      "") as KanbanEducationLevel,
  })
}

/** Devuelve una copia de `base` con los `kf*` reemplazados por `filters`. */
export function writeKanbanCriteriaToUrl(
  base: URLSearchParams,
  filters: KanbanCriteriaFilters
): URLSearchParams {
  const f = normalizeKanbanCriteriaFilters(filters)
  const next = new URLSearchParams(base.toString())
  for (const key of KANBAN_FILTER_URL_KEYS) next.delete(key)
  if (f.countryCode) next.set(URL_KEYS.country, f.countryCode)
  if (f.salaryNearVacancy) next.set(URL_KEYS.salary, "1")
  if (f.minScorePercent != null) next.set(URL_KEYS.score, trimNumber(f.minScorePercent))
  if (f.minYearsExperience != null) {
    next.set(URL_KEYS.years, trimNumber(f.minYearsExperience))
  }
  if (f.languages.length > 0) next.set(URL_KEYS.languages, f.languages.join(","))
  if (f.educationLevel) next.set(URL_KEYS.education, f.educationLevel)
  return next
}

/* ----- Lectura de `criteriaMatch` de una tarjeta ----- */

export function readCriteriaMatch(row: unknown): KanbanCriteriaMatch | null {
  if (row == null || typeof row !== "object") return null
  const raw = (row as Record<string, unknown>).criteriaMatch
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const total = Number(record.totalCount)
  const matched = Number(record.matchedCount)
  if (!Number.isFinite(total) || !Number.isFinite(matched) || total <= 0) {
    return null
  }
  const known = new Set<string>(KANBAN_CRITERIA_KEYS)
  const matchedCriteria = (
    Array.isArray(record.matchedCriteria) ? record.matchedCriteria : []
  )
    .map((k) => String(k))
    .filter((k): k is KanbanCriterionKey => known.has(k))
  return { matchedCount: matched, totalCount: total, matchedCriteria }
}

/** Claves de criterios activos (para mostrar los que faltan). */
export function activeKanbanCriteriaKeys(
  filters: KanbanCriteriaFilters
): KanbanCriterionKey[] {
  const f = normalizeKanbanCriteriaFilters(filters)
  const keys: KanbanCriterionKey[] = []
  if (f.countryCode) keys.push("country")
  if (f.salaryNearVacancy) keys.push("salary")
  if (f.minScorePercent != null) keys.push("score")
  if (f.minYearsExperience != null) keys.push("experience")
  if (f.languages.length > 0) keys.push("languages")
  if (f.educationLevel) keys.push("education")
  return keys
}

export type KanbanCriteriaTone = "all" | "some" | "none"

export function kanbanCriteriaTone(match: KanbanCriteriaMatch): KanbanCriteriaTone {
  if (match.matchedCount >= match.totalCount) return "all"
  if (match.matchedCount <= 0) return "none"
  return "some"
}
