import { apiClient } from "@/lib/api"
import type { AssessmentConsent } from "@/lib/candidato/consent"
import { takeDeviceHeaders } from "@/lib/candidato/take-device"

/**
 * Webcam en las pruebas (técnicas y psicométricas, por enlace y por portal).
 * Todo número (intervalos, tamaño, calidad) viene del backend en el bloque `webcam` del payload;
 * aquí no hay valores fijos de negocio. La IA solo cuenta personas: no hay reconocimiento facial.
 */

export interface WebcamTakeSettings {
  required: boolean
  intervalSeconds: number
  jitterSeconds: number
  minSecondsBetweenSnapshots: number
  maxSnapshotBytes: number
  imageWidth: number
  jpegQuality: number
  consentTextVersion: string
}

export type WebcamSnapshotRejection =
  | "webcam_disabled"
  | "no_open_attempt"
  | "empty"
  | "not_an_image"
  | "too_large"
  | "session_limit"
  | "too_soon"
  | "storage_failed"

export interface WebcamSnapshotReceipt {
  accepted: boolean
  reason: WebcamSnapshotRejection | null
  snapshotId: string | null
}

/** Códigos 409 nuevos de la toma. */
export type WebcamErrorCode = "webcam_consent_required" | "webcam_snapshot_required"

export interface WebcamConsent {
  accepted: true
  textVersion: string
}

/** Calidad mínima al bajar la calidad de una foto que pasa de `maxSnapshotBytes`. */
export const WEBCAM_MIN_JPEG_QUALITY = 0.3
export const WEBCAM_QUALITY_STEP = 0.1
/** Espera extra tras `loadeddata` para no capturar el primer fotograma negro. */
export const WEBCAM_WARMUP_MS = 500
/** Reintentos de la primera foto (ms de espera antes de cada intento tras el primero). */
export const WEBCAM_FIRST_SNAPSHOT_RETRY_MS: readonly number[] = [2_000, 4_000]
/** Reintento único de una foto tras `storage_failed` o 429. */
export const WEBCAM_RETRY_MS = 10_000
/** Reintento de una foto vacía o no válida (error del front). */
export const WEBCAM_INVALID_RETRY_MS = 3_000

/**
 * Heurística del front (no viene del backend): si el brillo medio del fotograma, de 0 a 255, queda
 * por debajo de este valor se considera que la cámara está tapada o casi sin luz.
 */
export const WEBCAM_DARK_MEAN_LUMINANCE = 18
/** Se mide un píxel de cada tantos para no recorrer toda la imagen. */
const DARK_SAMPLE_STEP = 4

/** `true` si el fotograma (RGBA) es casi negro: cámara tapada. Un fotograma vacío no cuenta. */
export function isDarkFrame(rgba: ArrayLike<number>): boolean {
  let sum = 0
  let samples = 0
  for (let i = 0; i + 2 < rgba.length; i += 4 * DARK_SAMPLE_STEP) {
    sum += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
    samples += 1
  }
  return samples > 0 && sum / samples < WEBCAM_DARK_MEAN_LUMINANCE
}

const REJECTIONS: ReadonlySet<string> = new Set([
  "webcam_disabled",
  "no_open_attempt",
  "empty",
  "not_an_image",
  "too_large",
  "session_limit",
  "too_soon",
  "storage_failed",
])

function rec(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function positive(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null
}

function nonNegative(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null
}

/** `null` si el backend no activa la cámara (o si el bloque llega incompleto). */
export function normalizeWebcamSettings(raw: unknown): WebcamTakeSettings | null {
  const r = rec(raw)
  if (!r) return null
  const intervalSeconds = positive(r.intervalSeconds)
  const maxSnapshotBytes = positive(r.maxSnapshotBytes)
  const imageWidth = positive(r.imageWidth)
  const jpegQuality = positive(r.jpegQuality)
  if (intervalSeconds == null || maxSnapshotBytes == null || imageWidth == null || jpegQuality == null) {
    return null
  }
  return {
    required: r.required !== false,
    intervalSeconds,
    jitterSeconds: nonNegative(r.jitterSeconds) ?? 0,
    minSecondsBetweenSnapshots: nonNegative(r.minSecondsBetweenSnapshots) ?? 0,
    maxSnapshotBytes,
    imageWidth,
    jpegQuality: Math.min(1, jpegQuality),
    consentTextVersion: typeof r.consentTextVersion === "string" ? r.consentTextVersion : "",
  }
}

export function normalizeSnapshotReceipt(raw: unknown): WebcamSnapshotReceipt {
  const r = rec(raw)
  const reason = typeof r?.reason === "string" && REJECTIONS.has(r.reason) ? (r.reason as WebcamSnapshotRejection) : null
  return {
    accepted: r?.accepted === true,
    reason,
    snapshotId: typeof r?.snapshotId === "string" ? r.snapshotId : null,
  }
}

/** Espera hasta la siguiente foto: `interval ± aleatorio(0..jitter)`, nunca menos que el mínimo. */
export function nextSnapshotDelayMs(settings: WebcamTakeSettings, random: () => number = Math.random): number {
  const offset = (random() * 2 - 1) * settings.jitterSeconds
  const seconds = Math.max(settings.minSecondsBetweenSnapshots, settings.intervalSeconds + offset)
  return Math.round(seconds * 1000)
}

/** Alto proporcional al ancho de la foto. */
export function snapshotHeight(videoWidth: number, videoHeight: number, imageWidth: number): number {
  if (!(videoWidth > 0) || !(videoHeight > 0)) return 0
  return Math.round((videoHeight * imageWidth) / videoWidth)
}

/** Calidades a probar: desde la inicial, bajando de 0.1 en 0.1 sin pasar del mínimo. */
export function jpegQualitySteps(initial: number): number[] {
  const steps: number[] = []
  let quality = Math.min(1, initial)
  while (quality > WEBCAM_MIN_JPEG_QUALITY + 1e-9) {
    steps.push(Math.round(quality * 100) / 100)
    quality -= WEBCAM_QUALITY_STEP
  }
  steps.push(WEBCAM_MIN_JPEG_QUALITY)
  return steps
}

export type CameraErrorKind = "denied" | "not_found" | "in_use" | "unsupported" | "unknown"

/** Errores de `getUserMedia` → texto a mostrar (E1–E4). */
export function classifyCameraError(error: unknown): CameraErrorKind {
  const name = typeof error === "object" && error !== null && "name" in error ? String((error as { name: unknown }).name) : ""
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
    case "PermissionDeniedError":
      return "denied"
    case "NotFoundError":
    case "OverconstrainedError":
    case "DevicesNotFoundError":
      return "not_found"
    case "NotReadableError":
    case "TrackStartError":
    case "AbortError":
      return "in_use"
    default:
      return name === "UnsupportedError" ? "unsupported" : "unknown"
  }
}

/** `true` si el navegador puede pedir la cámara en esta página (HTTPS o localhost). */
export function isCameraSupported(): boolean {
  if (typeof navigator === "undefined") return false
  return typeof navigator.mediaDevices?.getUserMedia === "function"
}

export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
  audio: false,
}

export function webcamErrorCode(error: unknown): WebcamErrorCode | null {
  const body = rec(rec(error)?.body)
  const code = typeof body?.code === "string" ? body.code : null
  return code === "webcam_consent_required" || code === "webcam_snapshot_required" ? code : null
}

export function buildWebcamConsent(settings: WebcamTakeSettings): WebcamConsent {
  return { accepted: true, textVersion: settings.consentTextVersion }
}

/**
 * Cuerpo de `start`: lleva el consentimiento general (T2800) y, solo con cámara, el de la cámara.
 * Sin ninguno sigue siendo `{}` como hoy.
 */
export function startBody(webcamConsent: WebcamConsent | null, consent: AssessmentConsent | null = null): string {
  return JSON.stringify({
    ...(consent ? { consent } : {}),
    ...(webcamConsent ? { webcamConsent } : {}),
  })
}

export const publicWebcamEndpoint = (token: string) =>
  `/api/assessments/take/${encodeURIComponent(token)}/webcam-snapshots`

export const candidateWebcamEndpoint = (assignmentId: string) =>
  `/api/candidate/assessments/assignments/${encodeURIComponent(assignmentId)}/webcam-snapshots`

export interface SnapshotUploadMeta {
  versionQuestionId?: string | null
  occurredAtUtc: string
}

/** Sube una foto (multipart; sin `Content-Type` a mano). Lanza si la petición falla. */
export async function uploadWebcamSnapshot(
  endpoint: string,
  image: Blob,
  meta: SnapshotUploadMeta,
): Promise<WebcamSnapshotReceipt> {
  const form = new FormData()
  form.append("image", image, "snapshot.jpg")
  if (meta.versionQuestionId) form.append("versionQuestionId", meta.versionQuestionId)
  form.append("occurredAtUtc", meta.occurredAtUtc)
  const raw = await apiClient.request(endpoint, {
    method: "POST",
    body: form,
    headers: takeDeviceHeaders(),
  })
  return normalizeSnapshotReceipt(raw)
}

export function httpStatusOf(error: unknown): number | null {
  const status = rec(error)?.status
  return typeof status === "number" ? status : null
}
