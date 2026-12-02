/**
 * Autoguardado de la toma (T2853). Parámetros de la interfaz y reglas puras.
 * Mismo criterio que los umbrales del temporizador de T2851: constantes con nombre en el frontend.
 */

/** Pausa sin cambios antes de guardar (D-5). */
export const AUTOSAVE_DEBOUNCE_MS = 1_500
/** Tope de espera mientras se sigue escribiendo: el "cada N segundos" del ticket (D-5). */
export const AUTOSAVE_MAX_WAIT_MS = 10_000
/** Tiempo máximo de una petición de guardado (D-8). */
export const AUTOSAVE_REQUEST_TIMEOUT_MS = 10_000
/** Tope de `flush()` antes de rendirse (§5.2). */
export const AUTOSAVE_FLUSH_TIMEOUT_MS = 12_000
/** Antelación con la que se vacía la cola antes del fin del tiempo (CA-10). */
export const AUTOSAVE_DEADLINE_FLUSH_MS = 5_000
/** Esperas entre reintentos: 1, 2, 4, 8, 16 s y luego 30 s indefinidamente (D-7). */
export const AUTOSAVE_BACKOFF_STEPS_MS = [1_000, 2_000, 4_000, 8_000, 16_000] as const
export const AUTOSAVE_BACKOFF_MAX_MS = 30_000

/** Espera antes del reintento número `attempt` (0 = primer reintento). */
export function backoffDelayMs(attempt: number): number {
  return AUTOSAVE_BACKOFF_STEPS_MS[attempt] ?? AUTOSAVE_BACKOFF_MAX_MS
}

type ErrorLike = { status?: unknown; retryAfter?: unknown }

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const status = (error as ErrorLike).status
  return typeof status === "number" ? status : undefined
}

/** Sin status = fallo de red, aborto o timeout. */
export function isNetworkError(error: unknown): boolean {
  return statusOf(error) === undefined
}

/** Se reintenta por status, no por código (D-6): red, 408, 429 y 5xx. */
export function isRetryableSaveError(error: unknown): boolean {
  const status = statusOf(error)
  if (status === undefined) return true
  return status === 408 || status === 429 || status >= 500
}

/** Espera pedida por el servidor en un 429 (`Retry-After`), en ms. */
export function retryAfterMs(error: unknown): number | null {
  if (statusOf(error) !== 429) return null
  const seconds = (error as ErrorLike).retryAfter
  return typeof seconds === "number" && seconds > 0 ? seconds * 1000 : null
}

/** Normaliza para comparar: solo espacios no cuenta como cambio (D-11). */
export function normalizeAnswer(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value
}
