/** Pure helpers for the question bank create/edit forms (UI demo). */

import type {
  MockLikertQuestion,
  MockMultipleChoiceQuestion,
  MockNumericQuestion,
  MockOpenQuestion,
  MockQuestion,
  MockQuestionOption,
  MockShortTextQuestion,
  MockSingleChoiceQuestion,
  MockTrueFalseQuestion,
  QuestionKind,
} from "@/lib/pruebas/types"

export const QUESTION_KINDS: readonly QuestionKind[] = [
  "single_choice",
  "multiple_choice",
  "true_false",
  "likert",
  "numeric",
  "open",
  "short_text",
] as const

/** Bank MVP kinds (excludes numeric — not supported by BE yet). */
export const BANK_QUESTION_KINDS: readonly QuestionKind[] = [
  "single_choice",
  "multiple_choice",
  "true_false",
  "likert",
  "open",
  "short_text",
] as const

/** Longitud máxima de la respuesta del candidato en una pregunta ShortText (backend CA-15). */
export const SHORT_TEXT_MAX = 200

export const PROMPT_MAX = 500
export const POINTS_MIN = 1
export const POINTS_MAX = 100
export const OPTIONS_MIN = 2
export const LIKERT_SCALE_MIN = 1
export const LIKERT_SCALE_MAX = 5

export type QuestionFieldErrorKey =
  | "promptRequired"
  | "promptTooLong"
  | "optionsMin"
  | "optionLabelRequired"
  | "correctOptionRequired"
  | "correctOptionsRequired"
  | "pointsRange"
  | "dimensionRequired"
  | "expectedRequired"
  | "toleranceRange"
  | "rubricRequired"
  | "acceptedAnswersRequired"

export type QuestionFieldErrors = Partial<Record<QuestionFieldErrorKey, true>>

function blankOptions(prefix: string): MockQuestionOption[] {
  return [
    { id: `${prefix}-a`, label: "" },
    { id: `${prefix}-b`, label: "" },
  ]
}

/** Blank form for a kind; prompt is preserved when switching types. */
export function blankQuestion(
  kind: "single_choice",
  prompt?: string,
  idPrefix?: string,
): MockSingleChoiceQuestion
export function blankQuestion(
  kind: "multiple_choice",
  prompt?: string,
  idPrefix?: string,
): MockMultipleChoiceQuestion
export function blankQuestion(
  kind: "true_false",
  prompt?: string,
  idPrefix?: string,
): MockTrueFalseQuestion
export function blankQuestion(
  kind: "likert",
  prompt?: string,
  idPrefix?: string,
): MockLikertQuestion
export function blankQuestion(
  kind: "numeric",
  prompt?: string,
  idPrefix?: string,
): MockNumericQuestion
export function blankQuestion(
  kind: "open",
  prompt?: string,
  idPrefix?: string,
): MockOpenQuestion
export function blankQuestion(
  kind: "short_text",
  prompt?: string,
  idPrefix?: string,
): MockShortTextQuestion
export function blankQuestion(
  kind: QuestionKind,
  prompt?: string,
  idPrefix?: string,
): MockQuestion
export function blankQuestion(
  kind: QuestionKind,
  prompt = "",
  idPrefix = "draft",
): MockQuestion {
  const trimmedPrompt = prompt
  switch (kind) {
    case "single_choice":
      return {
        id: idPrefix,
        kind: "single_choice",
        prompt: trimmedPrompt,
        options: blankOptions(idPrefix),
        correctOptionId: `${idPrefix}-a`,
        points: 1,
      }
    case "multiple_choice":
      return {
        id: idPrefix,
        kind: "multiple_choice",
        prompt: trimmedPrompt,
        options: blankOptions(idPrefix),
        correctOptionIds: [`${idPrefix}-a`],
        points: 1,
      }
    case "true_false":
      return {
        id: idPrefix,
        kind: "true_false",
        prompt: trimmedPrompt,
        correct: true,
        points: 1,
      }
    case "likert":
      return {
        id: idPrefix,
        kind: "likert",
        prompt: trimmedPrompt,
        scaleMin: LIKERT_SCALE_MIN,
        scaleMax: LIKERT_SCALE_MAX,
        dimension: "",
        reversed: false,
      }
    case "numeric":
      return {
        id: idPrefix,
        kind: "numeric",
        prompt: trimmedPrompt,
        expected: 0,
        tolerance: 0,
        points: 1,
      }
    case "open":
      return {
        id: idPrefix,
        kind: "open",
        prompt: trimmedPrompt,
        rubric: "",
        maxPoints: 5,
      }
    case "short_text":
      return {
        id: idPrefix,
        kind: "short_text",
        prompt: trimmedPrompt,
        acceptedAnswers: [],
        points: 1,
      }
  }
}

/** Options and scoring kept while the author changes question type. */
export interface ChoiceDraft {
  options: MockQuestionOption[]
  correctOptionId: string
  correctOptionIds: string[]
  points: number
}

export function readChoiceDraft(question: MockQuestion): ChoiceDraft | null {
  if (question.kind === "single_choice") {
    return {
      options: question.options.map((option) => ({ ...option })),
      correctOptionId: question.correctOptionId,
      correctOptionIds: question.correctOptionId
        ? [question.correctOptionId]
        : [],
      points: question.points,
    }
  }
  if (question.kind === "multiple_choice") {
    const correctOptionId =
      question.correctOptionIds.find((id) =>
        question.options.some((option) => option.id === id),
      ) ??
      question.options[0]?.id ??
      ""
    return {
      options: question.options.map((option) => ({ ...option })),
      correctOptionId,
      correctOptionIds: question.correctOptionIds.filter((id) =>
        question.options.some((option) => option.id === id),
      ),
      points: question.points,
    }
  }
  return null
}

function withChoiceDraft(next: MockQuestion, draft: ChoiceDraft): MockQuestion {
  if (next.kind !== "single_choice" && next.kind !== "multiple_choice") {
    return next
  }
  const options = draft.options.map((option) => ({ ...option }))
  if (options.length === 0) return next
  if (next.kind === "single_choice") {
    const correctOptionId = options.some(
      (option) => option.id === draft.correctOptionId,
    )
      ? draft.correctOptionId
      : (options[0]?.id ?? next.correctOptionId)
    return {
      ...next,
      options,
      correctOptionId,
      points: draft.points,
    }
  }
  const correctOptionIds = draft.correctOptionIds.filter((id) =>
    options.some((option) => option.id === id),
  )
  const fallbackId = options[0]?.id
  return {
    ...next,
    options,
    correctOptionIds:
      correctOptionIds.length > 0
        ? correctOptionIds
        : fallbackId
          ? [fallbackId]
          : [],
    points: draft.points,
  }
}

/**
 * Changes the question type. The prompt stays. Choice options, which ones
 * are correct, and points stay too — including after a round trip through
 * a type that does not show options.
 */
export function switchQuestionKind(
  current: MockQuestion,
  nextKind: QuestionKind,
  preservedChoice: ChoiceDraft | null = null,
): MockQuestion {
  if (current.kind === nextKind) return current
  const next = blankQuestion(nextKind, current.prompt, current.id)
  const draft = readChoiceDraft(current) ?? preservedChoice
  if (!draft) return next
  return withChoiceDraft(next, draft)
}

function isPointsInRange(value: number): boolean {
  return (
    Number.isInteger(value) && value >= POINTS_MIN && value <= POINTS_MAX
  )
}

export function validateQuestion(question: MockQuestion): QuestionFieldErrors {
  const errors: QuestionFieldErrors = {}
  const prompt = question.prompt.trim()
  if (!prompt) {
    errors.promptRequired = true
  } else if (prompt.length > PROMPT_MAX) {
    errors.promptTooLong = true
  }

  switch (question.kind) {
    case "single_choice": {
      if (question.options.length < OPTIONS_MIN) {
        errors.optionsMin = true
      }
      if (question.options.some((option) => !option.label.trim())) {
        errors.optionLabelRequired = true
      }
      const ids = new Set(question.options.map((option) => option.id))
      if (!question.correctOptionId || !ids.has(question.correctOptionId)) {
        errors.correctOptionRequired = true
      }
      if (!isPointsInRange(question.points)) {
        errors.pointsRange = true
      }
      break
    }
    case "multiple_choice": {
      if (question.options.length < OPTIONS_MIN) {
        errors.optionsMin = true
      }
      if (question.options.some((option) => !option.label.trim())) {
        errors.optionLabelRequired = true
      }
      const ids = new Set(question.options.map((option) => option.id))
      const correct = question.correctOptionIds.filter((id) => ids.has(id))
      if (correct.length < 1) {
        errors.correctOptionsRequired = true
      }
      if (!isPointsInRange(question.points)) {
        errors.pointsRange = true
      }
      break
    }
    case "true_false": {
      if (!isPointsInRange(question.points)) {
        errors.pointsRange = true
      }
      break
    }
    case "likert": {
      if (!question.dimension.trim()) {
        errors.dimensionRequired = true
      }
      break
    }
    case "numeric": {
      if (!Number.isFinite(question.expected)) {
        errors.expectedRequired = true
      }
      if (
        !Number.isFinite(question.tolerance) ||
        question.tolerance < 0
      ) {
        errors.toleranceRange = true
      }
      if (!isPointsInRange(question.points)) {
        errors.pointsRange = true
      }
      break
    }
    case "open": {
      if (!question.rubric.trim()) {
        errors.rubricRequired = true
      }
      if (!isPointsInRange(question.maxPoints)) {
        errors.pointsRange = true
      }
      break
    }
    case "short_text": {
      if (!question.acceptedAnswers.some((answer) => answer.trim() !== "")) {
        errors.acceptedAnswersRequired = true
      }
      if (!isPointsInRange(question.points)) {
        errors.pointsRange = true
      }
      break
    }
  }

  return errors
}

export function isQuestionValid(question: MockQuestion): boolean {
  return Object.keys(validateQuestion(question)).length === 0
}

/** Normalize for save: trim strings, drop empty trailing option labels after validation. */
export function normalizeQuestionForSave(question: MockQuestion): MockQuestion {
  const prompt = question.prompt.trim()
  switch (question.kind) {
    case "single_choice":
      return {
        ...question,
        prompt,
        options: question.options.map((option) => ({
          ...option,
          label: option.label.trim(),
        })),
        points: question.points,
      }
    case "multiple_choice":
      return {
        ...question,
        prompt,
        options: question.options.map((option) => ({
          ...option,
          label: option.label.trim(),
        })),
        correctOptionIds: [...question.correctOptionIds],
        points: question.points,
      }
    case "true_false":
      return { ...question, prompt }
    case "likert":
      return {
        ...question,
        prompt,
        dimension: question.dimension.trim(),
        scaleMin: LIKERT_SCALE_MIN,
        scaleMax: LIKERT_SCALE_MAX,
      }
    case "numeric":
      return { ...question, prompt }
    case "open":
      return {
        ...question,
        prompt,
        rubric: question.rubric.trim(),
      }
    case "short_text":
      return {
        ...question,
        prompt,
        acceptedAnswers: question.acceptedAnswers.map((answer) => answer.trim()).filter((answer) => answer !== ""),
      }
  }
}

export function questionsEqual(a: MockQuestion, b: MockQuestion): boolean {
  return JSON.stringify(normalizeQuestionForSave(a)) ===
    JSON.stringify(normalizeQuestionForSave(b))
}

export function moveOption(
  options: readonly MockQuestionOption[],
  index: number,
  direction: -1 | 1,
): MockQuestionOption[] {
  const next = [...options]
  const target = index + direction
  if (target < 0 || target >= next.length) return next
  const temp = next[index]!
  next[index] = next[target]!
  next[target] = temp
  return next
}

export function addOption(
  options: readonly MockQuestionOption[],
  idPrefix: string,
): MockQuestionOption[] {
  return [
    ...options,
    { id: `${idPrefix}-opt-${options.length + 1}`, label: "" },
  ]
}

export function removeOption(
  options: readonly MockQuestionOption[],
  optionId: string,
): MockQuestionOption[] {
  if (options.length <= OPTIONS_MIN) return [...options]
  return options.filter((option) => option.id !== optionId)
}

export interface QuestionListFilters {
  query: string
  kind: QuestionKind | null
}

export function filterQuestions(
  questions: readonly MockQuestion[],
  filters: QuestionListFilters,
): MockQuestion[] {
  const query = filters.query.trim().toLowerCase()
  return questions
    .filter((question) => {
      if (filters.kind && question.kind !== filters.kind) return false
      if (query && !question.prompt.toLowerCase().includes(query)) return false
      return true
    })
    .sort((a, b) => a.prompt.localeCompare(b.prompt))
}

export function paginateQuestions<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): T[] {
  const safePage = Math.max(1, page)
  const start = (safePage - 1) * pageSize
  return items.slice(start, start + pageSize)
}
