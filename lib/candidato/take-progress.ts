import type { QuestionKind } from "@/lib/pruebas/types"
import { isCandidateSafeAnswerComplete } from "@/lib/candidato/candidate-assessments"

/** Aviso de tiempo (T2851 CA-9): mismos valores que el tono del contador de T2849. */
export const TAKE_TIMER_WARNING_MS = 5 * 60_000
/** Tiempo urgente (T2851 CA-9). */
export const TAKE_TIMER_URGENT_MS = 60_000
/** Umbrales que se anuncian una sola vez, de mayor a menor. */
export const TAKE_TIMER_THRESHOLDS_MS = [TAKE_TIMER_WARNING_MS, TAKE_TIMER_URGENT_MS] as const

type ProgressQuestion = {
  id: string
  kind: QuestionKind
  sectionKey?: string
  sectionTitle?: string
}

export interface TakeSection {
  key: string
  title: string
  count: number
}

/** Secciones en orden de aparición con su número de preguntas (T2851 CA-4). */
export function takeSections(questions: readonly ProgressQuestion[]): TakeSection[] {
  const sections: TakeSection[] = []
  for (const q of questions) {
    const key = q.sectionKey ?? ""
    const hit = sections.find((s) => s.key === key)
    if (hit) hit.count += 1
    else sections.push({ key, title: q.sectionTitle ?? "", count: 1 })
  }
  return sections
}

export interface TakeProgress {
  /** Más de una sección: se muestra el nombre de la sección actual. */
  multiSection: boolean
  sectionTitle: string
  positionInSection: number
  sectionTotal: number
  answered: number
  total: number
}

/** "Respondida" = respuesta confirmada por el servidor (T2851 CA-5). */
export function countAnswered(
  questions: readonly ProgressQuestion[],
  confirmed: Record<string, unknown>,
): number {
  return questions.filter((q) => isCandidateSafeAnswerComplete(q, confirmed[q.id])).length
}

export function takeProgress(
  questions: readonly ProgressQuestion[],
  index: number,
  confirmed: Record<string, unknown>,
): TakeProgress {
  const sections = takeSections(questions)
  const current = questions[index]
  const key = current?.sectionKey ?? ""
  const inSection = questions.filter((q) => (q.sectionKey ?? "") === key)
  return {
    multiSection: sections.length > 1,
    sectionTitle: current?.sectionTitle ?? "",
    positionInSection: Math.max(1, inSection.findIndex((q) => q.id === current?.id) + 1),
    sectionTotal: inSection.length,
    answered: countAnswered(questions, confirmed),
    total: questions.length,
  }
}

/** Primera pregunta sin respuesta confirmada; 0 si todas lo están. */
export function firstUnansweredIndex(
  questions: readonly ProgressQuestion[],
  confirmed: Record<string, unknown>,
): number {
  const i = questions.findIndex((q) => !isCandidateSafeAnswerComplete(q, confirmed[q.id]))
  return i >= 0 ? i : 0
}

/** Igualdad de valores de respuesta (los arreglos de opción múltiple sin importar el orden). */
export function sameAnswer(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000")
  }
  return a === b
}

/**
 * Hay en pantalla una respuesta válida distinta de la confirmada por el servidor (T2851 CA-7).
 * Un valor incompleto (p. ej. opción múltiple vacía) no se puede guardar y no cuenta.
 */
export function hasUnconfirmedChanges(
  questions: readonly ProgressQuestion[],
  answers: Record<string, unknown>,
  confirmed: Record<string, unknown>,
): boolean {
  return questions.some(
    (q) => isCandidateSafeAnswerComplete(q, answers[q.id]) && !sameAnswer(answers[q.id], confirmed[q.id]),
  )
}

/** Umbral recién cruzado (el mayor de los que ya se pasaron), o null. */
export function crossedThreshold(remainingMs: number): number | null {
  let crossed: number | null = null
  for (const t of TAKE_TIMER_THRESHOLDS_MS) {
    if (remainingMs <= t) crossed = t
  }
  return crossed
}
