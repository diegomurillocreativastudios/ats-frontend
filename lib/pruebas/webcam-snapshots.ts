/**
 * Fotos de la cámara de un intento (solo RRHH, informativas). La IA solo cuenta cuántas personas
 * hay en cada foto: no reconoce rostros ni dice si es la misma persona.
 */
export interface WebcamSnapshotItem {
  id: string
  atUtc: string
  versionQuestionId: string | null
  /** `null`: la foto no estaba ligada a una pregunta (p. ej. la primera). */
  questionOrder: number | null
  /** `null` con `analyzed: false`: aún sin analizar, o el análisis falló o está apagado. */
  faces: number | null
  analyzed: boolean
}

export interface WebcamSnapshotList {
  assignmentId: string
  sessionId: string
  attemptNumber: number
  consentAtUtc: string | null
  consentTextVersion: string | null
  total: number
  noFace: number
  multipleFaces: number
  snapshots: WebcamSnapshotItem[]
}

export type FacesBadgeKind = "one" | "none" | "many" | "unanalyzed"

function rec(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null
}

function normalizeItem(raw: unknown): WebcamSnapshotItem | null {
  const r = rec(raw)
  const id = r ? str(r.id) : null
  const atUtc = r ? str(r.atUtc) : null
  if (!r || !id || !atUtc || Number.isNaN(Date.parse(atUtc))) return null
  return {
    id,
    atUtc,
    versionQuestionId: str(r.versionQuestionId),
    questionOrder: num(r.questionOrder),
    faces: num(r.faces),
    analyzed: r.analyzed === true,
  }
}

export function normalizeWebcamSnapshotList(raw: unknown): WebcamSnapshotList | null {
  const r = rec(raw)
  const assignmentId = r ? str(r.assignmentId) : null
  const sessionId = r ? str(r.sessionId) : null
  if (!r || !assignmentId || !sessionId) return null
  const snapshots = (Array.isArray(r.snapshots) ? r.snapshots : [])
    .map(normalizeItem)
    .filter((item): item is WebcamSnapshotItem => item != null)
    .sort((a, b) => Date.parse(a.atUtc) - Date.parse(b.atUtc))
  return {
    assignmentId,
    sessionId,
    attemptNumber: num(r.attemptNumber) ?? 0,
    consentAtUtc: str(r.consentAtUtc),
    consentTextVersion: str(r.consentTextVersion),
    total: num(r.total) ?? snapshots.length,
    noFace: num(r.noFace) ?? 0,
    multipleFaces: num(r.multipleFaces) ?? 0,
    snapshots,
  }
}

/** Intento sin webcam: no hay fotos ni consentimiento y la sección se oculta. */
export function hasWebcamData(list: WebcamSnapshotList): boolean {
  return list.total > 0 || list.consentAtUtc != null
}

/** Alerta = sin persona o más de una persona; sin analizar no es alerta. */
export function isFacesAlert(faces: number | null): boolean {
  return faces != null && (faces === 0 || faces > 1)
}

export function facesBadgeKind(faces: number | null): FacesBadgeKind {
  if (faces == null) return "unanalyzed"
  if (faces === 0) return "none"
  return faces === 1 ? "one" : "many"
}

/** Hay fotos sin analizar tomadas hace menos de 2 minutos: vale refrescar una vez a los 30 s. */
export function hasRecentUnanalyzed(list: WebcamSnapshotList, now: number = Date.now()): boolean {
  return list.snapshots.some((s) => !s.analyzed && now - Date.parse(s.atUtc) < 2 * 60_000)
}

/** Hora local `HH:mm:ss`. */
export function formatSnapshotTime(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  try {
    return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(date)
  } catch {
    return date.toLocaleTimeString()
  }
}
