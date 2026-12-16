import type {
  AssessmentGlobalCompetency,
  AssessmentGlobalQuestion,
  AssessmentGlobalResult,
} from "@/lib/api/recruiter-application-assessments"

export type HiringDecisionTone =
  | "recommended"
  | "below_threshold"
  | "provisional"
  | "neutral"
  | "unavailable"

export interface CompetencyContribution extends AssessmentGlobalCompetency {
  weightedContribution: number
  meetsThreshold: boolean
}

export interface QuestionTypeStat {
  type: string
  count: number
  earned: number
  max: number
  percent: number
}

export interface HiringDecisionSummary {
  tone: HiringDecisionTone
  thresholdPercent: number
  deltaFromThreshold: number | null
  recommendationText: string
  strengths: AssessmentGlobalCompetency[]
  gaps: AssessmentGlobalCompetency[]
  contributions: CompetencyContribution[]
  questionTypeStats: QuestionTypeStat[]
  topCompetency: AssessmentGlobalCompetency | null
  lowestCompetency: AssessmentGlobalCompetency | null
}

const DEFAULT_REFERENCE_THRESHOLD = 70

function resolveDecisionTone(result: AssessmentGlobalResult): HiringDecisionTone {
  if (result.status === "failed") return "unavailable"
  if (result.status === "provisional") return "provisional"
  if (result.passStatus === "passed") return "recommended"
  if (result.passStatus === "failed") return "below_threshold"
  return "neutral"
}

function buildRecommendationText(input: {
  tone: HiringDecisionTone
  result: AssessmentGlobalResult
  deltaFromThreshold: number | null
  topCompetency: AssessmentGlobalCompetency | null
  gaps: readonly AssessmentGlobalCompetency[]
}): string {
  const { tone, result, deltaFromThreshold, topCompetency, gaps } = input

  if (tone === "unavailable") {
    return "No fue posible calcular la calificación de esta sesión. Requiere revisión técnica antes de tomar una decisión."
  }

  if (tone === "provisional") {
    const pending = result.pendingQuestions
    const topHint = topCompetency
      ? ` Hasta ahora destaca en ${topCompetency.name} (${topCompetency.percent.toFixed(0)}%).`
      : ""
    return `Resultado parcial: faltan ${pending} pregunta(s) abierta(s) por calificar antes de emitir el veredicto final.${topHint}`
  }

  const gapHint =
    gaps.length > 0
      ? ` Conviene validar ${gaps[0].name} (${gaps[0].percent.toFixed(0)}%) en entrevista.`
      : " Todas las competencias evaluadas cumplen el umbral esperado."

  if (tone === "recommended") {
    const deltaText =
      deltaFromThreshold != null
        ? ` (+${deltaFromThreshold.toFixed(1)} pts sobre la nota mínima)`
        : ""
    const topHint = topCompetency
      ? ` Destaca en ${topCompetency.name} (${topCompetency.percent.toFixed(0)}%).`
      : ""
    return `Recomendado para avanzar${deltaText}.${topHint}${gapHint}`
  }

  if (tone === "below_threshold") {
    const deltaText =
      deltaFromThreshold != null
        ? ` (${deltaFromThreshold.toFixed(1)} pts respecto a la nota mínima)`
        : ""
    const gapNames = gaps
      .slice(0, 2)
      .map((g) => `${g.name} (${g.percent.toFixed(0)}%)`)
      .join(" y ")
    return `No alcanza el umbral técnico requerido${deltaText}.${gapNames ? ` Brechas principales en ${gapNames}.` : ""}`
  }

  return `Evaluación completada sin nota mínima configurada.${topCompetency ? ` Mayor dominio en ${topCompetency.name} (${topCompetency.percent.toFixed(0)}%).` : ""}`
}

function groupQuestionTypes(
  questions: readonly AssessmentGlobalQuestion[],
): QuestionTypeStat[] {
  if (questions.length === 0) return []
  const map = new Map<string, { count: number; earned: number; max: number }>()
  for (const q of questions) {
    const prev = map.get(q.type) ?? { count: 0, earned: 0, max: 0 }
    map.set(q.type, {
      count: prev.count + 1,
      earned: prev.earned + q.earned,
      max: prev.max + q.max,
    })
  }
  return Array.from(map.entries()).map(([type, stat]) => ({
    type,
    count: stat.count,
    earned: stat.earned,
    max: stat.max,
    percent: stat.max > 0 ? (stat.earned / stat.max) * 100 : 0,
  }))
}

/**
 * Derives an actionable hiring-decision summary from a consolidated global result:
 * highlights standout competencies, weighted gaps to probe in interviews,
 * weighted score contributions, and question-type breakdown.
 */
export function buildHiringDecisionSummary(
  result: AssessmentGlobalResult,
): HiringDecisionSummary {
  const tone = resolveDecisionTone(result)
  const thresholdPercent =
    result.passingScorePercent ?? DEFAULT_REFERENCE_THRESHOLD

  const deltaFromThreshold =
    result.totalPercent != null && result.passingScorePercent != null
      ? result.totalPercent - result.passingScorePercent
      : null

  const activeCompetencies = result.competencies.filter((c) => c.max > 0)
  const totalContributingWeight = activeCompetencies
    .filter((c) => c.contributesToTotal)
    .reduce((acc, c) => acc + c.weightPercent, 0)

  const contributions: CompetencyContribution[] = result.competencies.map(
    (c) => {
      const normalizedWeight =
        totalContributingWeight > 0 && c.contributesToTotal
          ? c.weightPercent / totalContributingWeight
          : 0
      return {
        ...c,
        weightedContribution: c.percent * normalizedWeight,
        meetsThreshold: c.percent >= thresholdPercent,
      }
    },
  )

  const strengths = [...activeCompetencies]
    .filter((c) => c.percent >= thresholdPercent)
    .sort((a, b) => b.percent - a.percent)

  const gaps = [...activeCompetencies]
    .filter((c) => c.percent < thresholdPercent)
    .sort((a, b) => {
      if (b.weightPercent !== a.weightPercent) {
        return b.weightPercent - a.weightPercent
      }
      return a.percent - b.percent
    })

  const sortedByScore = [...activeCompetencies].sort(
    (a, b) => b.percent - a.percent,
  )
  const topCompetency = sortedByScore[0] ?? null
  const lowestCompetency =
    sortedByScore.length > 1 ? sortedByScore[sortedByScore.length - 1] : null

  return {
    tone,
    thresholdPercent,
    deltaFromThreshold,
    recommendationText: buildRecommendationText({
      tone,
      result,
      deltaFromThreshold,
      topCompetency,
      gaps,
    }),
    strengths,
    gaps,
    contributions,
    questionTypeStats: groupQuestionTypes(result.questions),
    topCompetency,
    lowestCompetency,
  }
}
