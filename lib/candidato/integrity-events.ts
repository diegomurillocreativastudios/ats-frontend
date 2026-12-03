import { resolveBffUrl } from "@/lib/api"
import { getCsrfToken } from "@/lib/auth"
import { CSRF_HEADER } from "@/lib/auth/csrf-constants"
import { ensureCsrfToken } from "@/lib/auth/csrf-client"
import { takeDeviceHeaders } from "@/lib/candidato/take-device"

/**
 * T2799: señales de integridad de la toma. Son informativas: nunca bloquean la prueba ni
 * muestran errores al candidato, y jamás llevan el texto copiado o pegado.
 */
export type IntegrityEventType =
  | "tab_hidden"
  | "tab_visible"
  | "copy"
  | "paste"
  | "cut"
  | "question_viewed"
  | "parallel_tab"

export interface IntegrityEvent {
  type: IntegrityEventType
  /** Obligatorio en `question_viewed`; opcional en copy/paste/cut. */
  versionQuestionId?: string
  occurredAtUtc?: string
  /** `tab_visible`: tiempo oculta. `question_viewed`: tiempo en la pregunta. */
  durationMs?: number
}

export const INTEGRITY_FLUSH_INTERVAL_MS = 10_000
export const INTEGRITY_BATCH_MAX = 50

export type IntegritySender = (
  events: IntegrityEvent[],
  options: { keepalive: boolean },
) => Promise<void>

export interface IntegrityQueue {
  push: (event: IntegrityEvent) => void
  /** Envía lo pendiente en lotes de 50. Un lote que falla se descarta. */
  flush: (options?: { keepalive?: boolean }) => Promise<void>
  size: () => number
  clear: () => void
}

export function createIntegrityQueue(send: IntegritySender): IntegrityQueue {
  let pending: IntegrityEvent[] = []
  // Los envíos van uno tras otro: así `flush()` espera a cualquier lote en vuelo y el `submit`
  // nunca coincide con una señal escribiendo la misma sesión (conflicto de concurrencia).
  let chain: Promise<void> = Promise.resolve()

  async function drain(keepalive: boolean): Promise<void> {
    while (pending.length > 0) {
      const batch = pending.slice(0, INTEGRITY_BATCH_MAX)
      pending = pending.slice(INTEGRITY_BATCH_MAX)
      try {
        await send(batch, { keepalive })
      } catch {
        // Descartar el lote y seguir: la prueba nunca depende de estas señales.
      }
    }
  }

  return {
    push(event) {
      pending.push({ occurredAtUtc: new Date().toISOString(), ...event })
    },
    flush(options) {
      const keepalive = options?.keepalive === true
      const run = chain.then(() => drain(keepalive))
      chain = run
      return run
    },
    size: () => pending.length,
    clear() {
      pending = []
    },
  }
}

/**
 * Sender por el BFF same-origin. No usa `apiClient`: un 401 allí redirige al login y una
 * señal perdida no debe sacar al candidato de la prueba. Se usa `fetch` con `keepalive`
 * (y no `sendBeacon`) porque el BFF exige el header CSRF y `sendBeacon` no admite headers;
 * así además viaja `X-Take-Device` también al cerrar la página.
 */
export function createBffIntegritySender(endpoint: string): IntegritySender {
  return async (events, { keepalive }) => {
    const csrf = keepalive ? getCsrfToken() : await ensureCsrfToken()
    await fetch(resolveBffUrl(endpoint), {
      method: "POST",
      credentials: "include",
      keepalive,
      headers: {
        "Content-Type": "application/json",
        ...takeDeviceHeaders(),
        ...(csrf ? { [CSRF_HEADER]: csrf } : {}),
      },
      body: JSON.stringify({ events }),
    })
  }
}

export const publicIntegrityEndpoint = (token: string) =>
  `/api/assessments/take/${encodeURIComponent(token)}/integrity-events`

export const candidateIntegrityEndpoint = (assignmentId: string) =>
  `/api/candidate/assessments/assignments/${encodeURIComponent(assignmentId)}/integrity-events`

/** Canal compartido por enlace y portal: ambos conocen el `assignmentId`. */
export const integrityChannelName = (assignmentId: string) => `take-${assignmentId}`
