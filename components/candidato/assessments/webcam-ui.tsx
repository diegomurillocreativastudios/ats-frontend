"use client"

import { useEffect, useId, useRef, type KeyboardEvent } from "react"
import { useTranslations } from "next-intl"
import { Camera } from "lucide-react"
import { Button } from "@/components/ui/Button"
import type { WebcamControls } from "@/components/candidato/assessments/use-webcam"
import type { CameraErrorKind, WebcamTakeSettings } from "@/lib/candidato/webcam"

/**
 * Pantallas de la webcam en la toma (enlace y portal). La vista previa es el video en vivo: la foto
 * que se sube nunca se muestra al candidato. Nada de aquí habla de reconocimiento facial.
 */

const PRIVACY_HREF = "/privacy-policy"

const ERROR_KEYS: Record<CameraErrorKind, string> = {
  denied: "errors.denied",
  not_found: "errors.notFound",
  in_use: "errors.inUse",
  unsupported: "errors.unsupported",
  unknown: "errors.unknown",
}

export function WebcamPreview({
  stream,
  registerVideo,
  variant,
}: {
  stream: MediaStream | null
  registerVideo: (element: HTMLVideoElement | null) => void
  variant: "large" | "small"
}) {
  const t = useTranslations("AssessmentTake.webcam")
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.srcObject = stream
    if (stream) void video.play().catch(() => {})
  }, [stream])

  const setRef = (element: HTMLVideoElement | null) => {
    videoRef.current = element
    registerVideo(element)
  }

  const size = variant === "large" ? "aspect-[4/3] w-full max-w-xs" : "aspect-[4/3] w-28 sm:w-40"
  return (
    <div className={`relative overflow-hidden rounded-lg border border-border bg-muted ${size}`}>
      {/* `playsInline` es obligatorio en iOS Safari; el espejo es solo visual. */}
      <video
        ref={setRef}
        autoPlay
        playsInline
        muted
        aria-label={t("previewLabel")}
        className="size-full -scale-x-100 object-cover"
      />
    </div>
  )
}

/** Vista previa pequeña fija en una esquina durante la prueba; no recibe clics. */
export function WebcamCornerPreview({ controls }: { controls: WebcamControls }) {
  const t = useTranslations("AssessmentTake.webcam")
  return (
    <div
      data-testid="webcam-corner-preview"
      className="pointer-events-none fixed bottom-3 right-3 z-20 flex flex-col items-end gap-1"
    >
      <WebcamPreview stream={controls.stream} registerVideo={controls.registerVideo} variant="small" />
      <span className="inline-flex items-center gap-1.5 rounded-full bg-card/95 px-2 py-0.5 font-sans text-xs text-foreground shadow-sm">
        <span aria-hidden className="size-2 rounded-full bg-green-600" />
        {t("active")}
      </span>
    </div>
  )
}

export interface WebcamConsentPanelProps {
  settings: WebcamTakeSettings
  controls: WebcamControls
  accepted: boolean
  onAcceptedChange: (accepted: boolean) => void
  /** Al retomar un intento abierto: título R3 y aviso de que el tiempo corre. */
  isResume: boolean
  /** El inicio ya se hizo y se está subiendo la primera foto. */
  isPreparing: boolean
  /** Problema con la primera foto: no se pudo enviar (E6) o la cámara está tapada. */
  firstPhotoIssue: "failed" | "dark" | null
  /** El texto de consentimiento cambió (409): hay que aceptar de nuevo. */
  consentChanged: boolean
  isBusy: boolean
  onStart: () => void
  /** Solo con `required: false`. */
  onStartWithoutCamera: () => void
}

export function WebcamConsentPanel({
  settings,
  controls,
  accepted,
  onAcceptedChange,
  isResume,
  isPreparing,
  firstPhotoIssue,
  consentChanged,
  isBusy,
  onStart,
  onStartWithoutCamera,
}: WebcamConsentPanelProps) {
  const t = useTranslations("AssessmentTake.webcam")
  const checkboxId = useId()
  const { cameraStatus, cameraError, requestCamera } = controls
  const hasCamera = cameraStatus === "ready"
  // Vista previa negra (tapada o sin luz): se avisa antes de empezar y no se deja comenzar.
  const isDark = hasCamera && controls.isPreviewDark
  const canStart = hasCamera && accepted && !isBusy && !isDark

  // Al entrar a la pantalla se pide el permiso para mostrar la vista previa.
  const requested = useRef(false)
  useEffect(() => {
    if (requested.current) return
    requested.current = true
    void requestCamera()
  }, [requestCamera])

  const showError = cameraStatus === "error" && cameraError != null
  return (
    <section
      data-testid="webcam-consent"
      aria-labelledby={`${checkboxId}-title`}
      className="flex flex-col gap-4 rounded-lg border border-border bg-muted/40 p-4"
    >
      <h2 id={`${checkboxId}-title`} className="font-display text-lg font-bold text-foreground">
        {isResume ? t("resumeTitle") : t("title")}
      </h2>
      {isResume ? <p className="font-sans text-sm text-foreground">{t("resumeNotice")}</p> : null}
      <div className="flex flex-col gap-2 font-sans text-sm text-foreground">
        <p>{t("intro")}</p>
        <p>{t("noFaceRecognition")}</p>
        <p>{t("visibility", { company: t("companyFallback") })}</p>
        <p>{t("storage")}</p>
        <p>
          {t.rich("arco", {
            link: (chunks) => (
              <a
                href={PRIVACY_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline underline-offset-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
              >
                {chunks}
              </a>
            ),
          })}
        </p>
        {settings.required ? <p className="font-medium">{t("needCamera")}</p> : null}
      </div>

      <div className="flex flex-col gap-2">
        <WebcamPreview stream={controls.stream} registerVideo={controls.registerVideo} variant="large" />
        {cameraStatus === "requesting" ? (
          <p role="status" className="font-sans text-sm text-muted-foreground">
            {t("waitingPermission")}
          </p>
        ) : null}
        {isDark ? (
          <p role="status" className="font-sans text-sm font-medium text-destructive">
            {t("errors.previewDark")}
          </p>
        ) : null}
        {showError ? (
          <div role="alert" className="flex flex-col items-start gap-2 font-sans text-sm text-destructive">
            <p>{t(!settings.required && cameraError !== "denied" ? "errors.optional" : ERROR_KEYS[cameraError])}</p>
            {cameraError !== "unsupported" ? (
              <Button variant="outline" onClick={() => void requestCamera()} className="min-h-11">
                {t("retry")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex items-start gap-3">
        <input
          id={checkboxId}
          type="checkbox"
          checked={accepted}
          onChange={(event) => onAcceptedChange(event.target.checked)}
          disabled={isBusy}
          className="mt-0.5 size-5 shrink-0 accent-[var(--vo-purple)]"
        />
        <label htmlFor={checkboxId} className="font-sans text-sm text-foreground">
          {t("consent")}
          {settings.consentTextVersion ? (
            <span className="block text-xs text-muted-foreground">
              {t("consentVersion", { version: settings.consentTextVersion })}
            </span>
          ) : null}
        </label>
      </div>
      {consentChanged ? (
        <p role="alert" className="font-sans text-sm text-destructive">
          {t("consentChanged")}
        </p>
      ) : null}

      {isPreparing ? (
        <p role="status" className="font-sans text-sm text-muted-foreground">
          {t("preparing")}
        </p>
      ) : null}
      {firstPhotoIssue ? (
        <p role="alert" className="font-sans text-sm text-destructive">
          {firstPhotoIssue === "dark" ? t("errors.covered") : t("errors.firstSnapshot")}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          onClick={onStart}
          loading={isBusy}
          disabled={firstPhotoIssue ? isBusy : !canStart}
          className="min-h-11 w-full px-6 sm:w-auto"
          data-testid="webcam-start"
        >
          {firstPhotoIssue ? t("retry") : isResume ? t("resumeStart") : t("start")}
        </Button>
        {!settings.required && !hasCamera && cameraStatus !== "requesting" ? (
          <Button variant="outline" onClick={onStartWithoutCamera} disabled={isBusy} className="min-h-11 w-full sm:w-auto">
            {t("startWithoutCamera")}
          </Button>
        ) : null}
      </div>
    </section>
  )
}

/**
 * Capa modal cuando la cámara se apaga o se tapa a mitad de la prueba; el tiempo sigue corriendo.
 * Apagada: "Reactivar cámara". Tapada (fotograma casi negro): "Revisar cámara" toma otra foto.
 */
export function WebcamLostOverlay({ controls }: { controls: WebcamControls }) {
  const t = useTranslations("AssessmentTake.webcam")
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const { cameraStatus, cameraError } = controls
  const isCoveredOnly = controls.isCovered && !controls.isLost

  useEffect(() => {
    buttonRef.current?.focus()
  }, [])

  // El botón es lo único que se puede pulsar: el foco no sale de la capa.
  const trapFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      event.preventDefault()
      buttonRef.current?.focus()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="webcam-lost-title"
      data-testid="webcam-lost-overlay"
      onKeyDown={trapFocus}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4 backdrop-blur-sm"
    >
      <div className="flex w-full max-w-md flex-col items-start gap-4 rounded-xl border border-border bg-card p-6 shadow-lg">
        <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden>
          <Camera className="size-5" />
        </span>
        <div aria-live="assertive" className="flex flex-col gap-2">
          <h2 id="webcam-lost-title" className="font-display text-xl font-bold text-foreground">
            {isCoveredOnly ? t("covered.title") : t("lost.title")}
          </h2>
          <p className="font-sans text-sm text-muted-foreground">
            {isCoveredOnly ? t("covered.description") : t("lost.description")}
          </p>
          {cameraError ? (
            <p className="font-sans text-sm text-destructive">{t(ERROR_KEYS[cameraError])}</p>
          ) : null}
        </div>
        {/* Botón nativo: el componente Button no acepta `ref` y el foco debe quedarse aquí. */}
        <button
          ref={buttonRef}
          type="button"
          onClick={() => void (isCoveredOnly ? controls.recheck() : controls.reactivate())}
          aria-busy={cameraStatus === "requesting"}
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-vo-purple px-6 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 aria-busy:opacity-60"
        >
          {isCoveredOnly ? t("covered.button") : t("lost.button")}
        </button>
      </div>
    </div>
  )
}
