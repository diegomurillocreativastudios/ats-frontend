"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Brain,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react"

import { AssessmentGlobalResultReport } from "@/components/pruebas/results/assessment-global-result-report"
import { AssignmentResultSessions } from "@/components/pruebas/results/assignment-result-sessions"
import {
  fetchApplicationAssessments,
  type ApplicationAssessmentsResponse,
  type AssessmentAssignmentSummary,
} from "@/lib/api/recruiter-application-assessments"

export interface ApplicationAssessmentSuiteViewProps {
  applicationId: string
  candidateName?: string | null
  vacancyTitle?: string | null
  matchScorePercent?: number | null
  technicalSheetHref?: string | null
  /** Pestaña a abrir (p. ej. `?assignmentId=` desde la etapa de evaluación). */
  initialAssignmentId?: string | null
  loadAssessments?: (
    applicationId: string,
  ) => Promise<ApplicationAssessmentsResponse>
}

function resolveTabBadge(assignment: AssessmentAssignmentSummary): {
  text: string
  className: string
} {
  const g = assignment.globalResult
  if (!g) {
    if (assignment.sessions.length > 0) {
      return {
        text: "Psicométrica",
        className: "border-[#D4EDCC] bg-[#F4F7F2] text-[#256D35]",
      }
    }
    return {
      text: assignment.status,
      className: "border-[#E8F5E0] bg-[#F4F7F2] text-[#57585B]",
    }
  }

  if (g.status === "provisional") {
    return {
      text:
        g.totalPercent != null
          ? `${g.totalPercent.toFixed(0)}% · Provisional`
          : "Provisional",
      className: "border-amber-300 bg-amber-50 text-amber-900",
    }
  }
  if (g.status === "failed") {
    return {
      text: "Error",
      className: "border-red-200 bg-red-50 text-[#DC2626]",
    }
  }
  if (g.passStatus === "passed") {
    return {
      text: `${g.totalPercent?.toFixed(0) ?? "—"}% · Aprobado`,
      className: "border-[#D4EDCC] bg-[#E8F5E0] text-[#256D35]",
    }
  }
  if (g.passStatus === "failed") {
    return {
      text: `${g.totalPercent?.toFixed(0) ?? "—"}% · No aprobado`,
      className: "border-red-200 bg-red-50 text-[#DC2626]",
    }
  }
  return {
    text: `${g.totalPercent?.toFixed(0) ?? "—"}%`,
    className: "border-[#D4EDCC] bg-[#F4F7F2] text-[#57585B]",
  }
}

/**
 * Full-page multi-assessment suite view for one candidate application:
 * handles multiple technical tests (each with its own GlobalResult + radar)
 * alongside psychometric assessments and independent MatchScore.
 */
export function ApplicationAssessmentSuiteView({
  applicationId,
  candidateName,
  vacancyTitle,
  matchScorePercent,
  technicalSheetHref,
  initialAssignmentId = null,
  loadAssessments = fetchApplicationAssessments,
}: ApplicationAssessmentSuiteViewProps) {
  const [data, setData] = useState<ApplicationAssessmentsResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasError, setHasError] = useState(false)

  const load = useCallback(async () => {
    setIsLoading(true)
    setHasError(false)
    try {
      const response = await loadAssessments(applicationId)
      setData(response)
      setSelectedId((prev) => {
        if (
          prev &&
          response.assignments.some((a) => a.assignmentId === prev)
        ) {
          return prev
        }
        if (
          initialAssignmentId &&
          response.assignments.some((a) => a.assignmentId === initialAssignmentId)
        ) {
          return initialAssignmentId
        }
        const firstWithGlobal = response.assignments.find(
          (a) => a.globalResult != null,
        )
        return (
          firstWithGlobal?.assignmentId ??
          response.assignments[0]?.assignmentId ??
          null
        )
      })
    } catch {
      setHasError(true)
      setData(null)
    } finally {
      setIsLoading(false)
    }
  }, [applicationId, loadAssessments])

  useEffect(() => {
    void load()
  }, [load])

  if (isLoading) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E8F5E0] bg-white py-16"
        role="status"
        aria-live="polite"
        data-testid="suite-loading"
      >
        <Loader2
          className="h-7 w-7 animate-spin text-[#6EB940]"
          aria-hidden
        />
        <p className="font-sans text-sm text-[#57585B]">
          Cargando suite de evaluaciones…
        </p>
      </div>
    )
  }

  if (hasError) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-3 rounded-xl border border-red-200 bg-white py-12 text-center"
        role="alert"
        data-testid="suite-error"
      >
        <ShieldAlert className="h-8 w-8 text-[#DC2626]" aria-hidden />
        <p className="font-sans text-sm font-medium text-[#57585B]">
          No se pudieron cargar las evaluaciones de esta postulación.
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[#D4EDCC] bg-white px-4 font-sans text-sm font-medium text-[#256D35] hover:bg-[#F4F7F2]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden />
          Reintentar
        </button>
      </div>
    )
  }

  const assignments = data?.assignments ?? []
  if (assignments.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[#E8F5E0] bg-white py-14 text-center"
        data-testid="suite-empty"
      >
        <ClipboardList className="h-8 w-8 text-[#75767A]" aria-hidden />
        <p className="font-display text-base font-bold text-[#256D35]">
          Sin evaluaciones asignadas
        </p>
        <p className="font-sans text-xs text-[#75767A]">
          Esta postulación aún no tiene pruebas técnicas ni psicométricas.
        </p>
      </div>
    )
  }

  const selected =
    assignments.find((a) => a.assignmentId === selectedId) ?? assignments[0]

  return (
    <div className="flex flex-col gap-5" data-testid="application-suite-view">
      {/* Suite header & switcher */}
      <section className="rounded-xl border border-[#D4EDCC] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-xl font-bold text-[#256D35]">
              {candidateName
                ? `Evaluaciones · ${candidateName}`
                : "Suite de evaluaciones"}
            </h1>
            {vacancyTitle ? (
              <p className="font-sans text-xs text-[#57585B]">{vacancyTitle}</p>
            ) : null}
          </div>
          <span className="w-fit rounded-full border border-[#D4EDCC] bg-[#F4F7F2] px-3 py-1 font-sans text-xs font-semibold text-[#256D35] tabular-nums">
            {assignments.length} prueba(s) en la suite
          </span>
        </div>

        {/* Assignment tabs */}
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="tablist"
          aria-label="Pruebas de la postulación"
        >
          {assignments.map((item) => {
            const isActive = item.assignmentId === selected.assignmentId
            const badge = resolveTabBadge(item)
            return (
              <button
                key={item.assignmentId}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedId(item.assignmentId)}
                data-testid={`suite-tab-${item.assignmentId}`}
                className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-3.5 py-2 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#256D35] ${
                  isActive
                    ? "border-[#256D35] bg-[#E8F5E0]/70"
                    : "border-[#E8F5E0] bg-white hover:bg-[#F4F7F2]"
                }`}
              >
                <span className="font-sans text-xs font-semibold text-[#57585B]">
                  {item.assessmentTitle}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-sans text-xs font-semibold tabular-nums ${badge.className}`}
                >
                  {badge.text}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Active assignment view */}
      {selected.globalResult ? (
        <>
          <AssessmentGlobalResultReport
            globalResult={selected.globalResult}
            testTitle={selected.assessmentTitle}
            matchScorePercent={matchScorePercent}
            technicalSheetHref={technicalSheetHref}
          />
          {/* Antifraude unificado: riesgo, cámara, línea de tiempo, resumen con IA y respuestas abiertas. */}
          <section
            className="rounded-xl border border-[#D4EDCC] bg-white p-5"
            data-testid="suite-technical-result"
          >
            <AssignmentResultSessions
              assignmentId={selected.assignmentId}
              kind="technical"
              testTitle={selected.assessmentTitle}
              hideKindBadge
            />
          </section>
        </>
      ) : selected.sessions.length > 0 ? (
        <section
          className="rounded-xl border border-[#D4EDCC] bg-white p-5"
          data-testid="suite-psychometric-panel"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#E8F5E0] text-[#256D35]">
                <Brain className="h-5 w-5" aria-hidden />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#256D35]">
                  {selected.assessmentTitle}
                </h2>
                <p className="mt-0.5 font-sans text-xs text-[#57585B]">
                  Prueba psicométrica · {selected.sessions.length} intento(s)
                  enviado(s) · Sin calificación aprobatoria numérica
                </p>
              </div>
            </div>
            <Link
              href={`/portal-pruebas/resultados/${encodeURIComponent(selected.assignmentId)}`}
              className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md bg-[#6EB940] px-4 font-sans text-sm font-semibold text-white hover:bg-[#549E3C]"
            >
              Ver perfil de dimensiones
              <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          {/* Resultado completo aquí mismo: dimensiones, interpretación, integridad y cámara. */}
          <div className="mt-5" data-testid="suite-psychometric-result">
            <AssignmentResultSessions
              assignmentId={selected.assignmentId}
              kind="psychometric"
              testTitle={selected.assessmentTitle}
              hideKindBadge
            />
          </div>
        </section>
      ) : (
        <section
          className="flex items-center justify-between gap-3 rounded-xl border border-[#E8F5E0] bg-white p-5"
          data-testid="suite-pending-panel"
        >
          <div className="flex items-center gap-3">
            {selected.status === "Completed" ? (
              <CheckCircle2 className="h-5 w-5 text-[#256D35]" aria-hidden />
            ) : (
              <Clock className="h-5 w-5 text-amber-700" aria-hidden />
            )}
            <div>
              <h2 className="font-display text-base font-bold text-[#256D35]">
                {selected.assessmentTitle}
              </h2>
              <p className="font-sans text-xs text-[#57585B]">
                Estado: {selected.status} · Sin sesiones enviadas todavía
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
