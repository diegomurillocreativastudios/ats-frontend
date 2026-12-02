"use client"

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileDown,
  Layers,
  ShieldAlert,
  TrendingUp,
} from "lucide-react"

import { CompetencyRadarChart } from "@/components/pruebas/results/competency-radar-chart"
import type { AssessmentGlobalResult } from "@/lib/api/recruiter-application-assessments"
import {
  buildHiringDecisionSummary,
  type HiringDecisionTone,
} from "@/lib/pruebas/global-result-summary"

export interface AssessmentGlobalResultReportProps {
  globalResult: AssessmentGlobalResult
  testTitle?: string
  matchScorePercent?: number | null
  technicalSheetHref?: string | null
}

const TONE_STYLES: Record<
  HiringDecisionTone,
  {
    label: string
    badgeClass: string
    kpiCardClass: string
    kpiTextClass: string
    headerBorderClass: string
  }
> = {
  recommended: {
    label: "Aprobado",
    badgeClass: "border-[#D4EDCC] bg-[#E8F5E0] text-[#256D35]",
    kpiCardClass: "border-[#6EB940]/50 bg-[#E8F5E0]/55",
    kpiTextClass: "text-[#256D35]",
    headerBorderClass: "border-[#D4EDCC]",
  },
  below_threshold: {
    label: "No aprobado",
    badgeClass: "border-red-200 bg-red-50 text-[#DC2626]",
    kpiCardClass: "border-red-300 bg-red-50/70",
    kpiTextClass: "text-[#DC2626]",
    headerBorderClass: "border-red-200",
  },
  provisional: {
    label: "Provisional",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    kpiCardClass: "border-amber-300 bg-amber-50/70",
    kpiTextClass: "text-amber-900",
    headerBorderClass: "border-amber-200",
  },
  neutral: {
    label: "Calificado",
    badgeClass: "border-[#D4EDCC] bg-[#F4F7F2] text-[#57585B]",
    kpiCardClass: "border-[#D4EDCC] bg-[#F4F7F2]",
    kpiTextClass: "text-[#256D35]",
    headerBorderClass: "border-[#D4EDCC]",
  },
  unavailable: {
    label: "Error de calificación",
    badgeClass: "border-red-200 bg-red-50 text-[#DC2626]",
    kpiCardClass: "border-red-200 bg-red-50/60",
    kpiTextClass: "text-[#DC2626]",
    headerBorderClass: "border-red-200",
  },
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  SingleChoice: "Opción única",
  MultipleChoice: "Opción múltiple",
  TrueFalse: "Verdadero / Falso",
  ShortText: "Respuesta corta",
  OpenText: "Respuesta abierta",
}

function formatPercent(value: number | null): string {
  if (value == null) return "—"
  return `${value.toFixed(1)}%`
}

/**
 * Evalart-style integrated assessment report with semantic color accents:
 * green = meets/exceeds threshold, red = below threshold / risk,
 * amber = provisional / pending review.
 */
export function AssessmentGlobalResultReport({
  globalResult,
  testTitle,
  matchScorePercent,
  technicalSheetHref,
}: AssessmentGlobalResultReportProps) {
  const summary = buildHiringDecisionSummary(globalResult)
  const toneStyle = TONE_STYLES[summary.tone]
  const delta = summary.deltaFromThreshold

  return (
    <div
      className="flex flex-col gap-5 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
      data-testid="assessment-global-result-report"
    >
      {/* Decision header */}
      <section
        className={`rounded-xl border bg-white p-5 ${toneStyle.headerBorderClass}`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-sans text-xs font-semibold ${toneStyle.badgeClass}`}
                data-testid="global-result-verdict-badge"
              >
                {summary.tone === "recommended" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                ) : summary.tone === "provisional" ? (
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                ) : summary.tone === "below_threshold" ||
                  summary.tone === "unavailable" ? (
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
                ) : null}
                {toneStyle.label}
              </span>
              <span className="rounded-full border border-[#E8F5E0] bg-[#F4F7F2] px-2.5 py-0.5 font-sans text-xs font-medium text-[#57585B] tabular-nums">
                Intento #{globalResult.attemptNumber}
              </span>
              {globalResult.passingScorePercent != null ? (
                <span className="rounded-full border border-[#E8F5E0] bg-[#F4F7F2] px-2.5 py-0.5 font-sans text-xs font-medium text-[#57585B] tabular-nums">
                  Mínimo {globalResult.passingScorePercent}%
                  {delta != null ? (
                    <span
                      className={`ml-1 font-bold ${delta >= 0 ? "text-[#256D35]" : "text-[#DC2626]"}`}
                    >
                      ({delta >= 0 ? "+" : ""}
                      {delta.toFixed(1)} pts)
                    </span>
                  ) : null}
                </span>
              ) : null}
              {globalResult.status === "provisional" ? (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-sans text-xs font-semibold text-amber-900 tabular-nums">
                  {globalResult.pendingQuestions} por revisar
                </span>
              ) : null}
            </div>
            <h2 className="font-display text-lg font-bold text-[#256D35]">
              {testTitle ?? "Resultado global"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              className={`rounded-xl border px-4 py-2 text-right ${toneStyle.kpiCardClass}`}
            >
              <p className="font-sans text-xs font-medium text-[#57585B]">
                {globalResult.status === "provisional"
                  ? "Provisional"
                  : "Resultado global"}
              </p>
              <p
                className={`font-display text-3xl font-bold tabular-nums ${toneStyle.kpiTextClass}`}
                data-testid="global-result-total-percent"
              >
                {formatPercent(globalResult.totalPercent)}
              </p>
            </div>

            {matchScorePercent != null ? (
              <div
                className="rounded-xl border border-[#E8F5E0] bg-white px-4 py-2 text-right"
                data-testid="global-result-match-score"
              >
                <p className="font-sans text-xs font-medium text-[#75767A]">
                  MatchScore CV
                </p>
                <p className="font-display text-2xl font-bold tabular-nums text-[#57585B]">
                  {matchScorePercent.toFixed(1)}%
                </p>
              </div>
            ) : null}

            {technicalSheetHref ? (
              <a
                href={technicalSheetHref}
                className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md bg-[#6EB940] px-4 font-sans text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#549E3C] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#256D35] focus-visible:ring-offset-2"
                data-testid="global-result-pdf-link"
              >
                <FileDown className="h-4 w-4" aria-hidden />
                Ficha PDF
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Radar + Strengths/Gaps */}
      {globalResult.breakdownAvailable ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-xl border border-[#E8F5E0] bg-white p-5 lg:col-span-7">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#256D35]">
                Mapa radial de competencias
              </h3>
              <span className="font-sans text-xs font-medium text-[#75767A] tabular-nums">
                Umbral {summary.thresholdPercent}%
              </span>
            </div>
            <CompetencyRadarChart
              competencies={globalResult.competencies}
              thresholdPercent={summary.thresholdPercent}
              thresholdLabel={`Umbral (${summary.thresholdPercent}%)`}
            />
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-[#E8F5E0] bg-white p-5 lg:col-span-5">
            <h3 className="font-display text-base font-bold text-[#256D35]">
              Resumen de competencias
            </h3>

            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 font-sans text-xs font-semibold text-[#256D35]">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                Competencias destacadas ({summary.strengths.length})
              </p>
              {summary.strengths.length === 0 ? (
                <p className="rounded-lg bg-[#F4F7F2] px-3 py-2 font-sans text-xs text-[#75767A]">
                  Sin competencias sobre {summary.thresholdPercent}%
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {summary.strengths.map((comp) => (
                    <li
                      key={comp.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#D4EDCC] bg-[#E8F5E0]/70 px-3 py-2 text-xs transition-colors duration-150 hover:bg-[#E8F5E0]"
                    >
                      <span className="font-medium text-[#57585B]">
                        {comp.name}{" "}
                        <span className="text-[#75767A]">
                          ({comp.weightPercent}%)
                        </span>
                      </span>
                      <span className="font-bold tabular-nums text-[#256D35]">
                        {comp.percent.toFixed(0)}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 font-sans text-xs font-semibold text-[#DC2626]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                Brechas / puntos a profundizar ({summary.gaps.length})
              </p>
              {summary.gaps.length === 0 ? (
                <p className="rounded-lg bg-[#E8F5E0]/50 px-3 py-2 font-sans text-xs text-[#256D35]">
                  Sin brechas bajo el umbral
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {summary.gaps.map((comp) => (
                    <li
                      key={comp.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/75 px-3 py-2 text-xs transition-colors duration-150 hover:bg-red-50"
                    >
                      <span className="font-medium text-[#57585B]">
                        {comp.name}{" "}
                        <span className="text-[#75767A]">
                          ({comp.weightPercent}%)
                        </span>
                      </span>
                      <span className="font-bold tabular-nums text-[#DC2626]">
                        {comp.percent.toFixed(0)}%
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-auto border-t border-[#E8F5E0] pt-3">
              <div className="grid grid-cols-2 gap-2 font-sans text-xs sm:grid-cols-4">
                <div className="rounded-md bg-[#F4F7F2] px-2 py-1.5 text-center">
                  <p className="font-bold tabular-nums text-[#57585B]">
                    {globalResult.sourceCounts.automatic}
                  </p>
                  <p className="truncate text-xs text-[#57585B]">Auto</p>
                </div>
                <div className="rounded-md bg-[#F4F7F2] px-2 py-1.5 text-center">
                  <p className="font-bold tabular-nums text-[#57585B]">
                    {globalResult.sourceCounts.manual}
                  </p>
                  <p className="truncate text-xs text-[#57585B]">Manual</p>
                </div>
                <div className="rounded-md bg-[#F4F7F2] px-2 py-1.5 text-center">
                  <p className="font-bold tabular-nums text-[#57585B]">
                    {globalResult.sourceCounts.ai}
                  </p>
                  <p className="truncate text-xs text-[#57585B]">IA</p>
                </div>
                <div className="rounded-md bg-amber-50 px-2 py-1.5 text-center">
                  <p className="font-bold tabular-nums text-amber-900">
                    {globalResult.sourceCounts.pending}
                  </p>
                  <p className="truncate text-xs text-amber-800">Pend.</p>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {/* Weighted contribution table */}
      {globalResult.breakdownAvailable && summary.contributions.length > 0 ? (
        <section className="rounded-xl border border-[#E8F5E0] bg-white p-5">
          <h3 className="mb-3 font-display text-base font-bold text-[#256D35]">
            Aporte por competencia
          </h3>
          <div className="overflow-x-auto rounded-lg border border-[#E8F5E0]">
            <table className="w-full border-collapse text-left font-sans text-xs tabular-nums">
              <thead>
                <tr className="bg-[#E8F5E0] text-[#256D35]">
                  <th className="px-3 py-2.5 font-semibold">Competencia</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Peso</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Puntaje
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Dominio</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Aporte
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8F5E0]">
                {summary.contributions.map((comp) => (
                  <tr
                    key={comp.key}
                    className={`transition-colors duration-150 ${!comp.hasPending && !comp.meetsThreshold ? "bg-red-50/40 hover:bg-red-50/70" : "hover:bg-[#F4F7F2]/70"}`}
                  >
                    <td className="px-3 py-2.5 font-medium text-[#57585B]">
                      {comp.name}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#57585B]">
                      {comp.weightPercent}%
                    </td>
                    <td className="px-3 py-2.5 text-right text-[#57585B]">
                      {comp.earned} / {comp.max}
                    </td>
                    <td className="min-w-[140px] px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E8F5E0]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${comp.hasPending ? "bg-amber-500" : comp.meetsThreshold ? "bg-[#6EB940]" : "bg-[#DC2626]"}`}
                            style={{
                              width: `${Math.min(100, Math.max(0, comp.percent))}%`,
                            }}
                          />
                        </div>
                        <span
                          className={`w-11 text-right font-bold ${comp.hasPending ? "text-amber-900" : comp.meetsThreshold ? "text-[#256D35]" : "text-[#DC2626]"}`}
                        >
                          {comp.percent.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#57585B]">
                      +{comp.weightedContribution.toFixed(1)}
                    </td>
                    <td className="px-3 py-2.5">
                      {comp.hasPending ? (
                        <span className="inline-block rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-900">
                          Pendiente
                        </span>
                      ) : comp.meetsThreshold ? (
                        <span className="inline-block rounded-full border border-[#D4EDCC] bg-[#E8F5E0] px-2.5 py-0.5 font-semibold text-[#256D35]">
                          Supera
                        </span>
                      ) : (
                        <span className="inline-block rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 font-semibold text-[#DC2626]">
                          Bajo umbral
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Section breakdown & Question-type performance */}
      {globalResult.breakdownAvailable &&
      (globalResult.sections.length > 0 ||
        summary.questionTypeStats.length > 0) ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {globalResult.sections.length > 0 ? (
            <section
              className={`rounded-xl border border-[#E8F5E0] bg-white p-5 ${summary.questionTypeStats.length > 0 ? "lg:col-span-7" : "lg:col-span-12"}`}
            >
              <h3 className="mb-3 font-display text-base font-bold text-[#256D35]">
                Secciones
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {globalResult.sections.map((section) => {
                  const isLow = section.percent < summary.thresholdPercent
                  return (
                    <div
                      key={section.key}
                      className={`rounded-lg border p-3.5 transition-colors duration-150 ${isLow ? "border-red-200 bg-red-50/40" : "border-[#E8F5E0] bg-[#F4F7F2]/60 hover:border-[#D4EDCC]"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-sans text-sm font-semibold text-[#57585B]">
                          {section.title}
                        </p>
                        <span
                          className={`font-display text-base font-bold tabular-nums ${isLow ? "text-[#DC2626]" : "text-[#256D35]"}`}
                        >
                          {section.percent.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E8F5E0]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${isLow ? "bg-[#DC2626]" : "bg-[#6EB940]"}`}
                          style={{
                            width: `${Math.min(100, Math.max(0, section.percent))}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 font-sans text-xs tabular-nums text-[#57585B]">
                        {section.earned} / {section.max} pts
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>
          ) : null}

          {summary.questionTypeStats.length > 0 ? (
            <section
              className={`rounded-xl border border-[#E8F5E0] bg-white p-5 ${globalResult.sections.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}`}
            >
              <h3 className="mb-3 flex items-center gap-1.5 font-display text-base font-bold text-[#256D35]">
                <Layers className="h-4 w-4" aria-hidden />
                Por formato
              </h3>
              <ul className="space-y-2.5">
                {summary.questionTypeStats.map((qt) => {
                  const isLow = qt.percent < summary.thresholdPercent
                  return (
                    <li
                      key={qt.type}
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${isLow ? "border-red-200 bg-red-50/40" : "border-[#E8F5E0] bg-[#F4F7F2]/50"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#57585B]">
                          {QUESTION_TYPE_LABELS[qt.type] ?? qt.type} ({qt.count})
                        </span>
                        <span
                          className={`font-bold tabular-nums ${isLow ? "text-[#DC2626]" : "text-[#256D35]"}`}
                        >
                          {qt.percent.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E8F5E0]">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out motion-reduce:transition-none ${isLow ? "bg-[#DC2626]" : "bg-[#6EB940]"}`}
                          style={{
                            width: `${Math.min(100, Math.max(0, qt.percent))}%`,
                          }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
