"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  AUTOSAVE_DEBOUNCE_MS,
  AUTOSAVE_FLUSH_TIMEOUT_MS,
  AUTOSAVE_MAX_WAIT_MS,
  AUTOSAVE_REQUEST_TIMEOUT_MS,
  backoffDelayMs,
  isNetworkError,
  isRetryableSaveError,
  normalizeAnswer,
  retryAfterMs,
} from "@/lib/candidato/autosave"
import { sameAnswer } from "@/lib/candidato/take-progress"

/** Estado visible del autoguardado (T2853 §5.2). */
export type AutosaveStatus = "idle" | "saving" | "saved" | "offline" | "error"

/** Respuesta pendiente de confirmar por el servidor. */
export type AutosavePending = { id: string; value: unknown }

/** Qué hacer ante un error que no se reintenta (T2853 §5.3). */
export type AutosaveBusinessAction = "close" | "keep" | { reject: string[] }

export interface UseAutosaveOptions {
  /** Guarda las respuestas pendientes y devuelve los IDs que el servidor confirmó. */
  save: (pending: AutosavePending[], signal: AbortSignal) => Promise<string[]>
  /** Error 4xx que no se reintenta: cerrar la toma o rechazar preguntas concretas. */
  onBusinessError: (error: unknown, pending: AutosavePending[]) => AutosaveBusinessAction
  /** `false` fuera de la fase de toma o durante el envío: no se guarda solo. */
  enabled: boolean
}

export interface UseAutosaveResult {
  status: AutosaveStatus
  /** Preguntas sin confirmar, incluidas las de la petición en curso. */
  pendingCount: number
  markChanged: (id: string, value: unknown, confirmedValue: unknown) => void
  /** Un intento inmediato de todo lo pendiente; `true` si no queda nada sin confirmar. */
  flush: () => Promise<boolean>
  retry: () => void
}

type Entry = { value: unknown; seq: number }

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false
}

function withTimeout<T>(promise: Promise<T>, ms: number, controller: AbortController): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort()
      reject(new Error("Tiempo de espera agotado")) // sin status: cuenta como fallo de red
    }, ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/**
 * Cola de autoguardado compartida por la toma por enlace y la del portal (T2853).
 * Una sola petición en curso; cada pregunta lleva una versión local (`seq`) para no
 * confirmar un valor viejo con la respuesta de una petición atrasada (D-2, D-3).
 */
export function useAutosave({ save, onBusinessError, enabled }: UseAutosaveOptions): UseAutosaveResult {
  const [status, setStatus] = useState<AutosaveStatus>(() => (isOnline() ? "idle" : "offline"))
  const [pendingCount, setPendingCount] = useState(0)

  const pending = useRef(new Map<string, Entry>())
  const seqRef = useRef(0)
  const inFlight = useRef<Promise<void> | null>(null)
  const attempt = useRef(0)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const maxWaitTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const controller = useRef<AbortController | null>(null)
  const mounted = useRef(true)
  const saveRef = useRef(save)
  const businessRef = useRef(onBusinessError)
  const enabledRef = useRef(enabled)
  saveRef.current = save
  businessRef.current = onBusinessError
  enabledRef.current = enabled

  const syncCount = useCallback(() => {
    if (mounted.current) setPendingCount(pending.current.size)
  }, [])

  const setSafeStatus = useCallback((next: AutosaveStatus) => {
    if (mounted.current) setStatus(next)
  }, [])

  const clearTimer = (ref: { current: ReturnType<typeof setTimeout> | null }) => {
    if (ref.current) clearTimeout(ref.current)
    ref.current = null
  }

  const clearSaveTimers = useCallback(() => {
    clearTimer(debounceTimer)
    clearTimer(maxWaitTimer)
  }, [])

  // Declarada con ref para que los temporizadores siempre llamen a la última versión.
  const runSaveRef = useRef<() => Promise<void>>(async () => {})

  const scheduleSave = useCallback(() => {
    if (!enabledRef.current) return
    clearTimer(debounceTimer)
    debounceTimer.current = setTimeout(() => void runSaveRef.current(), AUTOSAVE_DEBOUNCE_MS)
    if (!maxWaitTimer.current) {
      maxWaitTimer.current = setTimeout(() => void runSaveRef.current(), AUTOSAVE_MAX_WAIT_MS)
    }
  }, [])

  const scheduleRetry = useCallback((error: unknown) => {
    clearTimer(retryTimer)
    const delay = retryAfterMs(error) ?? backoffDelayMs(attempt.current)
    attempt.current += 1
    retryTimer.current = setTimeout(() => void runSaveRef.current(), delay)
  }, [])

  runSaveRef.current = async () => {
    clearSaveTimers()
    if (inFlight.current) return inFlight.current
    if (pending.current.size === 0) return
    if (!isOnline()) {
      setSafeStatus("offline")
      return
    }

    const snapshot = [...pending.current.entries()].map(([id, entry]) => ({ id, ...entry }))
    const ctrl = new AbortController()
    controller.current = ctrl
    setSafeStatus("saving")

    let rerunNow = false
    const run = (async () => {
      try {
        const confirmedIds = await withTimeout(
          saveRef.current(
            snapshot.map(({ id, value }) => ({ id, value })),
            ctrl.signal,
          ),
          AUTOSAVE_REQUEST_TIMEOUT_MS,
          ctrl,
        )
        for (const id of confirmedIds) {
          const sent = snapshot.find((s) => s.id === id)
          const current = pending.current.get(id)
          if (sent && current && current.seq === sent.seq) pending.current.delete(id)
        }
        attempt.current = 0
        clearTimer(retryTimer)
        syncCount()
        setSafeStatus(isOnline() ? "saved" : "offline")
        if (pending.current.size > 0) scheduleSave()
      } catch (error) {
        if (ctrl.signal.aborted && !mounted.current) return
        if (isRetryableSaveError(error)) {
          setSafeStatus(isNetworkError(error) || !isOnline() ? "offline" : "error")
          scheduleRetry(error)
          return
        }
        const action = businessRef.current(
          error,
          snapshot.map(({ id, value }) => ({ id, value })),
        )
        if (action === "close") {
          pending.current.clear()
          clearTimer(retryTimer)
          syncCount()
          setSafeStatus("idle")
          return
        }
        if (action === "keep") {
          // Lo respondido no se pierde: queda en la cola y se reintenta (p. ej. tras subir la foto).
          setSafeStatus("error")
          scheduleRetry(error)
          return
        }
        for (const id of action.reject) pending.current.delete(id)
        syncCount()
        setSafeStatus(pending.current.size > 0 ? "saving" : "saved")
        rerunNow = pending.current.size > 0
      }
    })()

    inFlight.current = run
    try {
      await run
    } finally {
      inFlight.current = null
      controller.current = null
    }
    // Tras rechazar preguntas concretas, el resto se guarda de inmediato (CA-8).
    if (rerunNow) await runSaveRef.current()
  }

  const markChanged = useCallback(
    (id: string, value: unknown, confirmedValue: unknown) => {
      if (sameAnswer(normalizeAnswer(value), normalizeAnswer(confirmedValue))) {
        if (pending.current.delete(id)) syncCount()
        return
      }
      seqRef.current += 1
      pending.current.set(id, { value, seq: seqRef.current })
      syncCount()
      scheduleSave()
    },
    [scheduleSave, syncCount],
  )

  const flush = useCallback(async (): Promise<boolean> => {
    clearSaveTimers()
    clearTimer(retryTimer)
    const attemptOnce = async () => {
      if (inFlight.current) await inFlight.current
      if (pending.current.size > 0 && isOnline()) await runSaveRef.current()
    }
    await Promise.race([
      attemptOnce(),
      new Promise<void>((resolve) => setTimeout(resolve, AUTOSAVE_FLUSH_TIMEOUT_MS)),
    ])
    return pending.current.size === 0 && !inFlight.current
  }, [clearSaveTimers])

  const retry = useCallback(() => {
    attempt.current = 0
    clearTimer(retryTimer)
    void runSaveRef.current()
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      attempt.current = 0
      clearTimer(retryTimer)
      setSafeStatus(pending.current.size > 0 ? "saving" : "saved")
      void runSaveRef.current()
    }
    const handleOffline = () => setSafeStatus("offline")
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [setSafeStatus])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimer(debounceTimer)
      clearTimer(maxWaitTimer)
      clearTimer(retryTimer)
      controller.current?.abort()
    }
  }, [])

  return { status, pendingCount, markChanged, flush, retry }
}
