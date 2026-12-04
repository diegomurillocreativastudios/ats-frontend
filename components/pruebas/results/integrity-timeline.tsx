"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { useLocale, useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import {
  classifyIntegrityTimelineError,
  fetchIntegrityTimeline,
  type IntegrityTimelineErrorKind,
} from "@/lib/api/recruiter-assessments-results"
import {
  formatTimelineTime,
  pastedSharePercent,
  type IntegrityTimeline as IntegrityTimelineData,
  type TimelineEvent,
} from "@/lib/pruebas/integrity-timeline"

/**
 * T2799 fase 2: línea de tiempo por pregunta para RRHH. Informativa: no cambia la calificación.
 * Se abre debajo del panel de integridad del intento (sin un segundo modal encima del de resultados).
 */

const BUTTON =
  "inline-flex min-h-11 w-fit items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

export function IntegrityTimelineToggle({
  assignmentId,
  sessionId,
  buttonLabel,
}: {
  assignmentId: string
  sessionId: string
  /** Etiqueta propia cuando hay otro botón "Ver detalle" cerca (p. ej. dentro del resumen con IA). */
  buttonLabel?: string
}) {
  const t = useTranslations("PruebasPortal.integrity.timeline")
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="flex flex-col gap-3" data-testid="integrity-timeline-toggle">
      <button
        type="button"
        className={BUTTON}
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {buttonLabel ?? t("button")}
      </button>
      <div id={panelId} hidden={!isOpen}>
        {isOpen ? <IntegrityTimelineBody assignmentId={assignmentId} sessionId={sessionId} /> : null}
      </div>
    </div>
  )
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; kind: IntegrityTimelineErrorKind }
  | { status: "ready"; timeline: IntegrityTimelineData }

function IntegrityTimelineBody({ assignmentId, sessionId }: { assignmentId: string; sessionId: string }) {
  const t = useTranslations("PruebasPortal.integrity.timeline")
  const [state, setState] = useState<LoadState>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setState({ status: "loading" })
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchIntegrityTimeline(assignmentId, sessionId)
      .then((timeline) => {
        if (!cancelled) setState({ status: "ready", timeline })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: "error", kind: classifyIntegrityTimelineError(error) })
      })
    return () => {
      cancelled = true
    }
  }, [assignmentId, sessionId, attempt])

  if (state.status === "loading") return <LoadingSkeleton rows={3} />
  if (state.status === "error") {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 font-sans text-sm text-foreground">
        <p>
          {state.kind === "not_found" ? t("notFound") : state.kind === "technical_only" ? t("technicalOnly") : t("error")}
        </p>
        {state.kind === "generic" ? (
          <button type="button" className={BUTTON} onClick={retry}>
            {t("retry")}
          </button>
        ) : null}
      </div>
    )
  }
  return <TimelineContent timeline={state.timeline} />
}

function TimelineContent({ timeline }: { timeline: IntegrityTimelineData }) {
  const t = useTranslations("PruebasPortal.integrity.timeline")
  return (
    <section
      aria-label={t("title")}
      data-testid="integrity-timeline"
      className="flex flex-col gap-4 rounded-xl border border-border bg-muted/30 px-4 py-3"
    >
      <p className="font-sans text-xs text-muted-foreground">{t("intro")}</p>
      <ol className="flex flex-col gap-4">
        {timeline.questions.map((question) => {
          const percent = pastedSharePercent(question.pastedShareOfAnswer)
          return (
            <li
              key={question.versionQuestionId}
              data-testid="integrity-timeline-question"
              className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
            >
              <h4 className="font-sans text-sm font-semibold text-foreground">
                {t("question", { order: question.order })}
              </h4>
              {question.prompt ? (
                <p className="max-h-32 overflow-y-auto whitespace-pre-wrap font-sans text-xs text-muted-foreground">
                  {question.prompt}
                </p>
              ) : null}
              {percent > 0 ? (
                <p className="font-sans text-sm font-medium text-foreground" data-testid="integrity-timeline-share">
                  {t("pastedShare", { percent })}
                </p>
              ) : null}
              <EventList events={question.events} />
            </li>
          )
        })}
      </ol>
      {timeline.outsideQuestions.length > 0 ? (
        <section
          data-testid="integrity-timeline-general"
          className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
        >
          <h4 className="font-sans text-sm font-semibold text-foreground">{t("general")}</h4>
          <EventList events={timeline.outsideQuestions} />
        </section>
      ) : null}
    </section>
  )
}

function EventList({ events }: { events: TimelineEvent[] }) {
  const t = useTranslations("PruebasPortal.integrity.timeline")
  if (events.length === 0) {
    return <p className="font-sans text-sm text-muted-foreground">{t("noSignals")}</p>
  }
  return (
    <ul className="flex flex-col gap-2">
      {events.map((event, index) => (
        <EventRow key={`${event.type}-${event.atUtc}-${index}`} event={event} />
      ))}
    </ul>
  )
}

function EventRow({ event }: { event: TimelineEvent }) {
  const t = useTranslations("PruebasPortal.integrity.timeline")
  const locale = useLocale()
  return (
    <li data-event-type={event.type} className="flex flex-col gap-1 font-sans text-sm text-foreground sm:flex-row sm:gap-3">
      <time dateTime={event.atUtc} className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-40 sm:pt-0.5">
        {formatTimelineTime(event.atUtc, locale)}
      </time>
      <div className="flex min-w-0 flex-col gap-1">
        <span>{eventText(event, t)}</span>
        {event.type === "paste" && event.excerpt ? (
          <blockquote className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words border-l-2 border-border pl-3 text-xs text-muted-foreground">
            {event.excerpt}
          </blockquote>
        ) : null}
      </div>
    </li>
  )
}

type Translate = ReturnType<typeof useTranslations>

function eventText(event: TimelineEvent, t: Translate): string {
  const chars = event.chars ?? 0
  switch (event.type) {
    case "away":
      return event.durationSeconds == null
        ? t("events.awayNoReturn")
        : t("events.away", { seconds: Math.round(event.durationSeconds) })
    case "viewed":
      return t("events.viewed", { seconds: Math.round(event.durationSeconds ?? 0) })
    case "copy":
    case "cut":
      return t(`events.${event.type}_${event.source ?? "other"}`, { chars })
    case "paste":
      return t(event.target === "answer" ? "events.paste_answer" : "events.paste_other", { chars })
    case "parallel_tab":
      return t("events.parallel_tab")
    case "device_changed":
      return t("events.device_changed")
  }
}
