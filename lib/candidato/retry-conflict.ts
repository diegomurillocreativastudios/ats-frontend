/**
 * T2799: un 409 `conflict` del back es un choque de concurrencia transitorio (p. ej. una señal de
 * integridad escribiendo la misma sesión mientras se envía). La operación no se aplicó, así que
 * se reintenta una vez tras una pausa corta. Si el primer intento sí se aplicó, el reintento
 * devuelve el estado final (p. ej. "ya completada") y la pantalla lo maneja como siempre.
 */
export const CONFLICT_RETRY_DELAY_MS = 600

export function isConcurrencyConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false
  const e = error as { status?: unknown; body?: unknown }
  const body = typeof e.body === "object" && e.body !== null ? (e.body as { code?: unknown }) : null
  return e.status === 409 && body?.code === "conflict"
}

export async function retryOnConflict<T>(
  run: () => Promise<T>,
  delayMs: number = CONFLICT_RETRY_DELAY_MS,
): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (!isConcurrencyConflict(error)) throw error
    await new Promise((resolve) => setTimeout(resolve, delayMs))
    return run()
  }
}
