"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { IntegrityEvent } from "@/lib/candidato/integrity-events"
import {
  CAMERA_CONSTRAINTS,
  WEBCAM_FIRST_SNAPSHOT_RETRY_MS,
  WEBCAM_INVALID_RETRY_MS,
  WEBCAM_MIN_JPEG_QUALITY,
  WEBCAM_RETRY_MS,
  WEBCAM_WARMUP_MS,
  classifyCameraError,
  isDarkFrame,
  httpStatusOf,
  isCameraSupported,
  jpegQualitySteps,
  nextSnapshotDelayMs,
  snapshotHeight,
  uploadWebcamSnapshot,
  type CameraErrorKind,
  type WebcamSnapshotReceipt,
  type WebcamTakeSettings,
} from "@/lib/candidato/webcam"

export type CameraStatus = "idle" | "requesting" | "ready" | "error"

/** Resultado de la primera foto: guardada, no se pudo enviar, o cámara tapada (no se envía). */
export type FirstSnapshotResult = "saved" | "failed" | "dark"

interface Options {
  /** `null`: sin cámara; el hook no hace nada. */
  settings: WebcamTakeSettings | null
  /** Ruta BFF de `webcam-snapshots` (enlace o portal). */
  endpoint: string
  /** Intento abierto y en pantalla de preguntas: fotos periódicas y vigilancia de cortes. */
  active: boolean
  /** Pregunta en pantalla; viaja en cada foto y en las señales. */
  currentQuestionId: string | null
  /** Señales `camera_lost` / `camera_restored` por el envío de integridad (T2799). */
  pushSignal: (event: IntegrityEvent) => void
  /** El intento ya no está abierto (`no_open_attempt`). */
  onAttemptClosed: () => void
  /** El backend apagó la webcam (`webcam_disabled`): seguir sin cámara. */
  onDisabled: () => void
}

export interface WebcamControls {
  cameraStatus: CameraStatus
  cameraError: CameraErrorKind | null
  /** La cámara se apagó a mitad de la prueba: la pantalla se cubre hasta reactivarla. */
  isLost: boolean
  /** Durante la prueba, el último fotograma salió casi negro (cámara tapada). */
  isCovered: boolean
  /** Antes de empezar: la vista previa en vivo se ve negra (cámara tapada o sin luz). */
  isPreviewDark: boolean
  stream: MediaStream | null
  requestCamera: () => Promise<boolean>
  /** Registra el `<video>` visible del que se toma la foto. */
  registerVideo: (element: HTMLVideoElement | null) => void
  /** Primera foto (con reintentos). Con la cámara tapada no se envía y devuelve `dark`. */
  takeFirstSnapshot: () => Promise<FirstSnapshotResult>
  /** Toma otra foto para comprobar si la cámara ya se destapó. */
  recheck: () => Promise<void>
  /** Foto inmediata (p. ej. tras un 409 `webcam_snapshot_required`). */
  takeSnapshotNow: () => Promise<WebcamSnapshotReceipt | null>
  reactivate: () => Promise<void>
  /** Apaga la cámara y las fotos (envío, tiempo agotado, salir de la página). */
  stop: () => void
}

const PREVIEW_CHECK_MS = 1_000
const PREVIEW_SAMPLE_WIDTH = 64
const PREVIEW_SAMPLE_HEIGHT = 48

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function waitForVideo(video: HTMLVideoElement, timeoutMs = 5_000): Promise<boolean> {
  const ready = () => video.readyState >= 2 && video.videoWidth > 0
  if (ready()) return Promise.resolve(true)
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      video.removeEventListener("loadeddata", onLoaded)
      clearTimeout(timer)
      resolve(ok)
    }
    const onLoaded = () => {
      if (ready()) done(true)
    }
    const timer = setTimeout(() => done(ready()), timeoutMs)
    video.addEventListener("loadeddata", onLoaded)
  })
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
}

/**
 * Webcam de la toma, una sola vez para enlace y portal. La foto no se guarda en el navegador ni se
 * muestra al candidato: se dibuja, se sube y se descarta. Las fotos que fallan no se reenvían después.
 */
export function useWebcam(options: Options): WebcamControls {
  const { settings, active } = options
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle")
  const [cameraError, setCameraError] = useState<CameraErrorKind | null>(null)
  const [isLost, setIsLost] = useState(false)
  const [isCoveredByPhoto, setIsCoveredByPhoto] = useState(false)
  const [isPreviewDark, setIsPreviewDark] = useState(false)
  const [stream, setStream] = useState<MediaStream | null>(null)

  const optionsRef = useRef(options)
  optionsRef.current = options
  const streamRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const requestRef = useRef<Promise<boolean> | null>(null)
  const warmedRef = useRef(false)
  const darkRef = useRef(false)
  const shootRef = useRef<(allowRetry: boolean) => Promise<unknown>>(async () => null)
  const stoppedRef = useRef(false)
  const shootingRef = useRef(false)
  const lastShotAtRef = useRef(0)
  const lostAtRef = useRef<number | null>(null)
  const periodicOffRef = useRef(false)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeRef = useRef(active)
  activeRef.current = active

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStream(null)
  }, [])

  const clearRetry = () => {
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    retryTimerRef.current = null
  }

  const stop = useCallback(() => {
    stoppedRef.current = true
    clearRetry()
    releaseStream()
    setIsCoveredByPhoto(false)
    setCameraStatus("idle")
  }, [releaseStream])

  const handleTrackEnded = useCallback(() => {
    if (stoppedRef.current) return
    streamRef.current = null
    setStream(null)
    if (!activeRef.current) {
      // Antes de empezar: simplemente ya no hay cámara y el botón se deshabilita.
      setCameraStatus("idle")
      return
    }
    lostAtRef.current = Date.now()
    setCameraStatus("error")
    setCameraError(null)
    setIsLost(true)
    const { pushSignal, currentQuestionId } = optionsRef.current
    pushSignal({ type: "camera_lost", versionQuestionId: currentQuestionId ?? undefined })
  }, [])

  /** Pasa de "cámara perdida" a normal: señal, quitar la capa y foto inmediata. */
  const restoreFromLost = useCallback(() => {
    const lostAt = lostAtRef.current
    if (lostAt == null) return
    lostAtRef.current = null
    const { pushSignal, currentQuestionId } = optionsRef.current
    pushSignal({
      type: "camera_restored",
      versionQuestionId: currentQuestionId ?? undefined,
      durationMs: Math.max(0, Date.now() - lostAt),
    })
    setIsLost(false)
    void shootRef.current(true)
  }, [])

  // La pista se silenció sin terminar (privacidad del sistema, tapa física, otra app): cuenta como corte.
  const handleTrackMuted = useCallback(() => {
    if (stoppedRef.current || !activeRef.current || lostAtRef.current != null) return
    lostAtRef.current = Date.now()
    setIsLost(true)
    setCameraError(null)
    const { pushSignal, currentQuestionId } = optionsRef.current
    pushSignal({ type: "camera_lost", versionQuestionId: currentQuestionId ?? undefined })
  }, [])

  const handleTrackUnmuted = useCallback(() => {
    // Si volvió sola (sin pasar por "Reactivar cámara"), la capa se quita sola.
    if (!stoppedRef.current && streamRef.current) restoreFromLost()
  }, [restoreFromLost])

  const requestCamera = useCallback((): Promise<boolean> => {
    if (requestRef.current) return requestRef.current
    if (!isCameraSupported()) {
      setCameraStatus("error")
      setCameraError("unsupported")
      return Promise.resolve(false)
    }
    stoppedRef.current = false
    setCameraStatus("requesting")
    setCameraError(null)
    const run = (async () => {
      try {
        const next = await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS)
        if (stoppedRef.current) {
          next.getTracks().forEach((track) => track.stop())
          return false
        }
        streamRef.current?.getTracks().forEach((track) => track.stop())
        streamRef.current = next
        warmedRef.current = false
        const [track] = next.getVideoTracks()
        track?.addEventListener("ended", handleTrackEnded)
        track?.addEventListener("mute", handleTrackMuted)
        track?.addEventListener("unmute", handleTrackUnmuted)
        setStream(next)
        setCameraStatus("ready")
        return true
      } catch (error) {
        setCameraStatus("error")
        setCameraError(classifyCameraError(error))
        return false
      } finally {
        requestRef.current = null
      }
    })()
    requestRef.current = run
    return run
  }, [handleTrackEnded, handleTrackMuted, handleTrackUnmuted])

  const registerVideo = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element
  }, [])

  /**
   * Dibuja el fotograma actual y lo comprime hasta que quepa en `maxSnapshotBytes`. También mide
   * si el fotograma es casi negro (`darkRef`): heurística local para detectar la cámara tapada.
   */
  const captureBlob = useCallback(async (qualities?: number[]): Promise<Blob | null> => {
    const current = optionsRef.current.settings
    const video = videoRef.current
    if (!current || !video) return null
    if (!(await waitForVideo(video))) return null
    if (!warmedRef.current) {
      await sleep(WEBCAM_WARMUP_MS)
      warmedRef.current = true
    }
    const width = current.imageWidth
    const height = snapshotHeight(video.videoWidth, video.videoHeight, width)
    if (height <= 0) return null
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (!context) return null
    // El espejo de la vista previa es solo visual: la foto se dibuja normal.
    context.drawImage(video, 0, 0, width, height)
    try {
      darkRef.current = isDarkFrame(context.getImageData(0, 0, width, height).data)
    } catch {
      darkRef.current = false
    }
    let last: Blob | null = null
    for (const quality of qualities ?? jpegQualitySteps(current.jpegQuality)) {
      last = await toBlob(canvas, quality)
      if (last && last.size <= current.maxSnapshotBytes) return last
    }
    // Aun así se sube: el backend responde `too_large` y se ve en la consola.
    return last
  }, [])

  const handleReceipt = useCallback(
    (receipt: WebcamSnapshotReceipt, scheduleRetry: () => void, allowRetry: boolean) => {
      if (receipt.accepted) return
      switch (receipt.reason) {
        case "webcam_disabled":
          stop()
          optionsRef.current.onDisabled()
          return
        case "no_open_attempt":
          stop()
          optionsRef.current.onAttemptClosed()
          return
        case "session_limit":
          // Se deja de tomar fotos, pero la cámara sigue encendida y vigilada.
          periodicOffRef.current = true
          return
        case "storage_failed":
          if (allowRetry) scheduleRetry()
          return
        case "empty":
        case "not_an_image":
          if (allowRetry) scheduleRetry()
          return
        default:
          // `too_soon`: la siguiente foto programada entrará.
          return
      }
    },
    [stop],
  )

  const shoot = useCallback(
    async (
      allowRetry: boolean,
      options: { skipIfDark?: boolean } = {},
    ): Promise<WebcamSnapshotReceipt | "dark" | null> => {
      const current = optionsRef.current.settings
      if (!current || stoppedRef.current || shootingRef.current) return null
      shootingRef.current = true
      const retryLater = (ms: number) => {
        clearRetry()
        retryTimerRef.current = setTimeout(() => void shoot(false), ms)
      }
      try {
        let blob = await captureBlob()
        if (!blob) return null
        // Durante la prueba la foto oscura se sube igual (queda como evidencia para RRHH).
        if (activeRef.current) setIsCoveredByPhoto(darkRef.current)
        if (options.skipIfDark && darkRef.current) return "dark"
        const meta = () => ({
          versionQuestionId: optionsRef.current.currentQuestionId,
          occurredAtUtc: new Date().toISOString(),
        })
        lastShotAtRef.current = Date.now()
        let receipt = await uploadWebcamSnapshot(optionsRef.current.endpoint, blob, meta())
        if (receipt.reason === "too_large") {
          blob = await captureBlob([WEBCAM_MIN_JPEG_QUALITY])
          if (blob) receipt = await uploadWebcamSnapshot(optionsRef.current.endpoint, blob, meta())
        }
        handleReceipt(
          receipt,
          () => retryLater(receipt.reason === "storage_failed" ? WEBCAM_RETRY_MS : WEBCAM_INVALID_RETRY_MS),
          allowRetry,
        )
        return receipt
      } catch (error) {
        if (allowRetry && httpStatusOf(error) === 429) retryLater(WEBCAM_RETRY_MS)
        // Cualquier otro fallo (red, 413): se descarta y entra la siguiente foto programada.
        return null
      } finally {
        shootingRef.current = false
      }
    },
    [captureBlob, handleReceipt],
  )

  shootRef.current = shoot

  const takeSnapshotNow = useCallback(async (): Promise<WebcamSnapshotReceipt | null> => {
    const result = await shoot(false)
    return result === "dark" ? null : result
  }, [shoot])

  const takeFirstSnapshot = useCallback(async (): Promise<FirstSnapshotResult> => {
    const waits = [0, ...WEBCAM_FIRST_SNAPSHOT_RETRY_MS]
    for (const wait of waits) {
      if (wait > 0) await sleep(wait)
      if (stoppedRef.current) return "failed"
      const receipt = await shoot(false, { skipIfDark: true })
      if (receipt === "dark") return "dark"
      if (!receipt) continue
      if (receipt.accepted) return "saved"
      // La foto ya existe o la webcam se apagó: nada que reintentar.
      if (receipt.reason === "session_limit" || receipt.reason === "too_soon" || receipt.reason === "webcam_disabled") {
        return "saved"
      }
      if (receipt.reason === "no_open_attempt") return "failed"
    }
    return "failed"
  }, [shoot])

  const recheck = useCallback(async () => {
    await shoot(true)
  }, [shoot])

  const reactivate = useCallback(async () => {
    const ok = await requestCamera()
    if (!ok) return
    // Si la pista nueva sigue silenciada (el sistema aún bloquea la cámara), la capa se mantiene.
    if (streamRef.current?.getVideoTracks().some((track) => track.muted)) return
    restoreFromLost()
  }, [requestCamera, restoreFromLost])

  // Fotos periódicas (setTimeout con jitter) y una foto al volver a la pestaña.
  useEffect(() => {
    if (!settings || !active || cameraStatus !== "ready" || isLost) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    const schedule = () => {
      timer = setTimeout(async () => {
        if (cancelled || periodicOffRef.current) return
        await shoot(true)
        if (!cancelled && !periodicOffRef.current) schedule()
      }, nextSnapshotDelayMs(settings))
    }
    const onVisible = () => {
      if (document.visibilityState !== "visible" || periodicOffRef.current) return
      if (Date.now() - lastShotAtRef.current < settings.minSecondsBetweenSnapshots * 1000) return
      void shoot(true)
    }
    schedule()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [settings, active, cameraStatus, isLost, shoot])

  // Antes de empezar: se vigila la vista previa para avisar de inmediato si se ve negra.
  useEffect(() => {
    if (!settings || cameraStatus !== "ready") {
      setIsPreviewDark(false)
      return
    }
    const canvas = document.createElement("canvas")
    canvas.width = PREVIEW_SAMPLE_WIDTH
    canvas.height = PREVIEW_SAMPLE_HEIGHT
    let darkStreak = 0
    const timer = setInterval(() => {
      const video = videoRef.current
      const context = canvas.getContext("2d")
      if (!video || !context || video.readyState < 2 || video.videoWidth <= 0) return
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        const dark = isDarkFrame(context.getImageData(0, 0, canvas.width, canvas.height).data)
        // Dos lecturas seguidas: al encender, la cámara tarda un instante en ajustar la exposición.
        darkStreak = dark ? darkStreak + 1 : 0
        setIsPreviewDark(darkStreak >= 2)
      } catch {
        setIsPreviewDark(false)
      }
    }, PREVIEW_CHECK_MS)
    return () => {
      clearInterval(timer)
      setIsPreviewDark(false)
    }
  }, [settings, cameraStatus])

  // Durante la prueba, una vista previa negra cuenta como cámara tapada (sin esperar a la siguiente foto).
  const isCovered = isCoveredByPhoto || (active && isPreviewDark)

  // Al salir de la página la cámara se apaga (la luz deja de encenderse).
  useEffect(() => {
    return () => {
      stoppedRef.current = true
      clearRetry()
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  return {
    cameraStatus,
    cameraError,
    isLost,
    isCovered,
    isPreviewDark,
    stream,
    requestCamera,
    registerVideo,
    takeFirstSnapshot,
    recheck,
    takeSnapshotNow,
    reactivate,
    stop,
  }
}
