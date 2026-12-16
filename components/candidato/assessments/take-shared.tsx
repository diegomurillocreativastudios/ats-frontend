"use client"

import { useEffect, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { Check, CloudOff, Loader2 } from "lucide-react"
import { questionPromptId } from "@/components/pruebas/candidate/candidate-question-form"
import type { AutosaveStatus } from "@/components/candidato/assessments/use-autosave"
import {
  countAnswered,
  crossedThreshold,
  takeProgress,
  takeSections,
} from "@/lib/candidato/take-progress"
import type { QuestionKind } from "@/lib/pruebas/types"

// T2851 — piezas comunes de las dos pantallas de toma (enlace y portal).

type Q = { id: string; kind: QuestionKind; sectionKey?: string; sectionTitle?: string }

/** Id del mensaje de error de la pregunta actual; los controles lo referencian (CA-9). */
export const TAKE_ERROR_ID = "take-question-error"

/** Progreso: sección actual (si hay varias) y respondidas de toda la prueba (CA-4). */
export function TakeProgressHeader({
  questions,
  index,
  confirmed,
}: {
  questions: readonly Q[]
  index: number
  confirmed: Record<string, unknown>
}) {
  const t = useTranslations("AssessmentTake.progress")
  const p = takeProgress(questions, index, confirmed)
  const percent = p.total === 0 ? 0 : Math.round((p.answered / p.total) * 100)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-sans text-sm">
        <p className="font-medium text-foreground">
          {p.multiSection
            ? t("section", { title: p.sectionTitle, current: p.positionInSection, total: p.sectionTotal })
            : t("question", { current: index + 1, total: p.total })}
        </p>
        <p className="tabular-nums text-muted-foreground">{t("answered", { answered: p.answered, total: p.total })}</p>
      </div>
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t("answered", { answered: p.answered, total: p.total })}
      >
        <div
          className="h-full rounded-full bg-vo-purple transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

/** Secciones de la prueba en la bienvenida, solo si hay más de una (CA-4). */
export function TakeSectionList({ questions }: { questions: readonly Q[] }) {
  const t = useTranslations("AssessmentTake.sections")
  const sections = takeSections(questions)
  if (sections.length < 2) return null
  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-sans text-sm font-semibold text-foreground">{t("heading")}</h2>
      <ol className="flex flex-col gap-1.5 font-sans text-sm text-foreground">
        {sections.map((s, i) => (
          <li key={s.key || i} className="flex items-baseline gap-2">
            <span className="tabular-nums text-muted-foreground" aria-hidden>
              {i + 1}.
            </span>
            <span>{t("item", { title: s.title, count: s.count })}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Texto de la confirmación con cuántas quedan sin responder (CA-5). */
export function useUnansweredSummary(questions: readonly Q[], confirmed: Record<string, unknown>): string {
  const t = useTranslations("AssessmentTake.confirm")
  const total = questions.length
  const missing = total - countAnswered(questions, confirmed)
  return missing > 0 ? t("unanswered", { count: missing, total }) : t("allAnswered")
}

/**
 * Región `aria-live` única que anuncia cada umbral de tiempo una sola vez (CA-9).
 * El contador visible no se anuncia.
 */
export function TimerAnnouncer({ remainingMs }: { remainingMs: number | null }) {
  const t = useTranslations("AssessmentTake.timer")
  const [announced, setAnnounced] = useState<number | null>(null)
  const threshold = remainingMs != null && remainingMs > 0 ? crossedThreshold(remainingMs) : null
  // Ajuste de estado durante el render (no en un efecto): el umbral cambia una sola vez.
  if (threshold != null && threshold !== announced) setAnnounced(threshold)
  return (
    <p className="sr-only" aria-live="polite">
      {announced == null ? "" : t("remaining", { minutes: Math.round(announced / 60_000) })}
    </p>
  )
}

const AUTOSAVE_PROBLEM: readonly AutosaveStatus[] = ["offline", "error"]

/**
 * Indicador de autoguardado (T2853 CA-6, CA-7, CA-12). El texto visible sigue al estado;
 * la región `aria-live` solo cambia al pasar a sin conexión o error, y al volver a
 * "Guardado" tras un problema. Los guardados normales no se anuncian.
 */
export function AutosaveIndicator({
  status,
  pendingCount,
  onRetry,
}: {
  status: AutosaveStatus
  pendingCount: number
  onRetry: () => void
}) {
  const t = useTranslations("AssessmentTake.autosave")
  const offlineText = pendingCount > 0 ? t("offlinePending") : t("offline")
  // Si aparece ya con un problema (p. ej. al volver a montar), también se anuncia.
  const [announcement, setAnnouncement] = useState(() =>
    status === "offline" ? offlineText : status === "error" ? t("error") : "",
  )
  const [hadProblem, setHadProblem] = useState(() => AUTOSAVE_PROBLEM.includes(status))
  const [lastStatus, setLastStatus] = useState<AutosaveStatus>(status)

  // Ajuste de estado durante el render (mismo patrón que TimerAnnouncer).
  if (status !== lastStatus) {
    setLastStatus(status)
    if (status === "offline") {
      setAnnouncement(offlineText)
      setHadProblem(true)
    } else if (status === "error") {
      setAnnouncement(t("error"))
      setHadProblem(true)
    } else if (status === "saved" && hadProblem) {
      setAnnouncement(t("saved"))
      setHadProblem(false)
    }
  }

  // En la cabecera va siempre la etiqueta corta; la explicación larga va al anuncio y al `title`,
  // para que a 320 px no se corte el mensaje (verificación a 375/320 px).
  const visible =
    status === "saving"
      ? t("saving")
      : status === "saved"
        ? t("saved")
        : status === "offline"
          ? t("offline")
          : status === "error"
            ? t("error")
            : ""
  const detail = status === "offline" ? offlineText : visible
  const problem = AUTOSAVE_PROBLEM.includes(status)

  return (
    <div className="flex min-w-0 items-center gap-2">
      {visible ? (
        <span
          aria-hidden
          title={detail}
          className={`inline-flex min-w-0 items-center gap-1.5 font-sans text-xs sm:text-sm ${
            problem ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {status === "saving" ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : status === "saved" ? (
            <Check className="size-3.5 shrink-0" aria-hidden />
          ) : (
            <CloudOff className="size-3.5 shrink-0" aria-hidden />
          )}
          {/* Con error, en pantallas estrechas quedan el icono y "Reintentar". */}
          {/* A 320 px la etiqueta pasa a dos líneas en vez de cortarse. */}
          <span className={status === "error" ? "hidden leading-tight sm:inline" : "leading-tight"}>{visible}</span>
        </span>
      ) : null}
      {status === "error" ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 font-sans text-sm font-medium text-foreground underline underline-offset-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("retry")}
        </button>
      ) : null}
      <p className="sr-only" aria-live="polite" data-testid="autosave-live">
        {announcement}
      </p>
    </div>
  )
}

/** Aviso del navegador al salir con respuestas sin confirmar por el servidor (CA-7). */
export function useBeforeUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      // Navegadores antiguos necesitan returnValue para mostrar el aviso.
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [active])
}

/** Al cambiar de pregunta, el foco pasa a su enunciado (CA-9). */
export function useFocusPrompt(questionId: string | undefined, active: boolean) {
  const first = useRef(true)
  useEffect(() => {
    if (!active || !questionId) return
    if (first.current) {
      first.current = false
      return
    }
    document.getElementById(questionPromptId(questionId))?.focus()
  }, [questionId, active])
}
