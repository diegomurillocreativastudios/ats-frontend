import { normalizeIntegrityLevel, type IntegrityLevel } from "@/lib/pruebas/integrity"

/**
 * T2799 fase 2: línea de tiempo de integridad por pregunta (solo RRHH, informativa).
 * No cambia la calificación.
 */
export type TimelineEventType =
  | "away"
  | "viewed"
  | "copy"
  | "cut"
  | "paste"
  | "parallel_tab"
  | "device_changed"
  | "webcam_snapshot"
  | "camera_lost"
  | "camera_restored"

export interface TimelineEvent {
  type: TimelineEventType
  atUtc: string
  /** away: segundos fuera (`null` = no volvió); viewed: segundos en la pregunta. */
  durationSeconds: number | null
  source: "question" | "answer" | "other" | null
  target: "answer" | "other" | null
  chars: number | null
  /** Extracto (máx. 500) solo en pegados dentro de la respuesta de una prueba técnica. */
  excerpt: string | null
  /** webcam_snapshot: id de la foto (se pide como imagen autenticada). */
  snapshotId: string | null
  /** webcam_snapshot: personas contadas; `null` = sin analizar. */
  faces: number | null
}

export interface TimelineQuestion {
  versionQuestionId: string
  order: number
  /** Texto plano; puede traer saltos de línea (código). */
  prompt: string
  /** 0–1. */
  pastedShareOfAnswer: number
  events: TimelineEvent[]
}

export interface IntegrityTimeline {
  assignmentId: string
  sessionId: string
  attemptNumber: number
  level: IntegrityLevel | null
  questions: TimelineQuestion[]
  outsideQuestions: TimelineEvent[]
}

const EVENT_TYPES: ReadonlySet<string> = new Set([
  "away",
  "viewed",
  "copy",
  "cut",
  "paste",
  "parallel_tab",
  "device_changed",
  "webcam_snapshot",
  "camera_lost",
  "camera_restored",
])

function rec(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null
}

function normalizeEvent(raw: unknown): TimelineEvent | null {
  const r = rec(raw)
  if (!r || typeof r.type !== "string" || !EVENT_TYPES.has(r.type)) return null
  if (typeof r.atUtc !== "string" || Number.isNaN(Date.parse(r.atUtc))) return null
  return {
    type: r.type as TimelineEventType,
    atUtc: r.atUtc,
    durationSeconds: num(r.durationSeconds),
    source: oneOf(r.source, ["question", "answer", "other"]),
    target: oneOf(r.target, ["answer", "other"]),
    chars: num(r.chars),
    excerpt: typeof r.excerpt === "string" && r.excerpt.trim() ? r.excerpt : null,
    snapshotId: typeof r.snapshotId === "string" && r.snapshotId ? r.snapshotId : null,
    faces: num(r.faces),
  }
}

function normalizeEvents(raw: unknown): TimelineEvent[] {
  const events = (Array.isArray(raw) ? raw : [])
    .map(normalizeEvent)
    .filter((e): e is TimelineEvent => e != null)
  return events.sort((a, b) => Date.parse(a.atUtc) - Date.parse(b.atUtc))
}

export function normalizeIntegrityTimeline(raw: unknown): IntegrityTimeline | null {
  const r = rec(raw)
  if (!r || typeof r.assignmentId !== "string" || typeof r.sessionId !== "string") return null
  const questions: TimelineQuestion[] = []
  for (const item of Array.isArray(r.questions) ? r.questions : []) {
    const q = rec(item)
    if (!q || typeof q.versionQuestionId !== "string") continue
    questions.push({
      versionQuestionId: q.versionQuestionId,
      order: num(q.order) ?? 0,
      prompt: typeof q.prompt === "string" ? q.prompt : "",
      pastedShareOfAnswer: Math.min(1, Math.max(0, num(q.pastedShareOfAnswer) ?? 0)),
      events: normalizeEvents(q.events),
    })
  }
  questions.sort((a, b) => a.order - b.order)
  return {
    assignmentId: r.assignmentId,
    sessionId: r.sessionId,
    attemptNumber: num(r.attemptNumber) ?? 0,
    level: normalizeIntegrityLevel(r.level),
    questions,
    outsideQuestions: normalizeEvents(r.outsideQuestions),
  }
}

/** Fecha y hora en la zona horaria del usuario (la del navegador). */
export function formatTimelineTime(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" }).format(date)
  } catch {
    return date.toLocaleString()
  }
}

/** 0–1 → porcentaje entero, sin mostrar 0 % si hay algo pegado. */
export function pastedSharePercent(share: number): number {
  if (!(share > 0)) return 0
  return Math.min(100, Math.max(1, Math.round(share * 100)))
}
