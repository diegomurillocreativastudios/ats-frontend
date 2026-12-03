"use client"

import { useCallback, useEffect, useMemo, useRef } from "react"
import {
  INTEGRITY_FLUSH_INTERVAL_MS,
  createBffIntegritySender,
  createIntegrityQueue,
  integrityChannelName,
} from "@/lib/candidato/integrity-events"

interface Options {
  /** Solo con intento abierto (start exitoso) y hasta que se envía o se acaba el tiempo. */
  enabled: boolean
  /** Ruta BFF de `integrity-events` (enlace o portal). */
  endpoint: string
  assignmentId: string
  /** Pregunta en pantalla; `null` si el candidato no está viendo ninguna (p. ej. confirmación). */
  currentQuestionId: string | null
}

export interface IntegrityTracking {
  /** Envía ya lo pendiente (antes de `submit`). Nunca falla. */
  flush: () => Promise<void>
}

/**
 * T2799: captura y envía señales de integridad. No muestra nada al candidato.
 * El texto copiado o pegado nunca se lee.
 */
export function useIntegrityTracking({
  enabled,
  endpoint,
  assignmentId,
  currentQuestionId,
}: Options): IntegrityTracking {
  const queue = useMemo(() => createIntegrityQueue(createBffIntegritySender(endpoint)), [endpoint])
  const questionRef = useRef<{ id: string; since: number } | null>(null)

  const leaveQuestion = useCallback(() => {
    const viewing = questionRef.current
    if (!viewing) return
    questionRef.current = null
    queue.push({
      type: "question_viewed",
      versionQuestionId: viewing.id,
      durationMs: Math.max(0, Date.now() - viewing.since),
    })
  }, [queue])

  // question_viewed al salir de una pregunta (Siguiente, Anterior, sección o confirmación).
  useEffect(() => {
    if (!enabled || !currentQuestionId) return
    questionRef.current = { id: currentQuestionId, since: Date.now() }
    return () => leaveQuestion()
  }, [enabled, currentQuestionId, leaveQuestion])

  useEffect(() => {
    if (!enabled) return
    let hiddenAt: number | null = null
    let parallelReported = false

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now()
        queue.push({ type: "tab_hidden" })
        // Al ocultarse puede ser el último momento en que la página corre.
        void queue.flush({ keepalive: true })
      } else if (hiddenAt != null) {
        queue.push({ type: "tab_visible", durationMs: Math.max(0, Date.now() - hiddenAt) })
        hiddenAt = null
      }
    }
    const onClipboard = (event: ClipboardEvent) => {
      const type = event.type as "copy" | "paste" | "cut"
      queue.push({ type, versionQuestionId: questionRef.current?.id })
    }
    const onPageHide = () => {
      leaveQuestion()
      void queue.flush({ keepalive: true })
    }

    document.addEventListener("visibilitychange", onVisibility)
    document.addEventListener("copy", onClipboard)
    document.addEventListener("paste", onClipboard)
    document.addEventListener("cut", onClipboard)
    window.addEventListener("pagehide", onPageHide)

    let channel: BroadcastChannel | null = null
    const tabId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    try {
      channel = new BroadcastChannel(integrityChannelName(assignmentId))
      channel.onmessage = (message: MessageEvent) => {
        const data = message.data as { kind?: string; from?: string } | null
        if (!data || data.from === tabId) return
        if (data.kind === "ping") {
          channel?.postMessage({ kind: "pong", from: tabId })
        } else if (data.kind === "pong" && !parallelReported) {
          parallelReported = true
          queue.push({ type: "parallel_tab" })
        }
      }
      channel.postMessage({ kind: "ping", from: tabId })
    } catch {
      channel = null
    }

    const timer = window.setInterval(() => {
      if (queue.size() > 0) void queue.flush()
    }, INTEGRITY_FLUSH_INTERVAL_MS)

    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibility)
      document.removeEventListener("copy", onClipboard)
      document.removeEventListener("paste", onClipboard)
      document.removeEventListener("cut", onClipboard)
      window.removeEventListener("pagehide", onPageHide)
      channel?.close()
      // La toma terminó o se desmontó: lo pendiente sale una última vez.
      void queue.flush({ keepalive: true })
    }
  }, [enabled, assignmentId, queue, leaveQuestion])

  const flush = useCallback(async () => {
    leaveQuestion()
    await queue.flush()
  }, [queue, leaveQuestion])

  return { flush }
}
