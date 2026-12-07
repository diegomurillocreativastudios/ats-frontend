"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react"

import Modal from "@/components/ui/Modal"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { fetchWebcamSnapshotBlob, fetchWebcamSnapshots } from "@/lib/api/recruiter-assessments-results"
import {
  facesBadgeKind,
  formatSnapshotTime,
  hasRecentUnanalyzed,
  hasWebcamData,
  isFacesAlert,
  type FacesBadgeKind,
  type WebcamSnapshotList,
} from "@/lib/pruebas/webcam-snapshots"

/**
 * Sección "Cámara" del resultado de un intento (técnicas y psicométricas) para RRHH.
 * Informativa: la IA solo cuenta personas por foto; que sea la misma persona lo decide el reclutador.
 */

/** Lo mínimo de una foto para mostrarla (viene de la lista o de la línea de tiempo). */
export interface SnapshotRef {
  id: string
  atUtc: string
  faces: number | null
  questionOrder?: number | null
}

const BUTTON =
  "inline-flex min-h-11 w-fit items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const BADGE_STYLES: Record<FacesBadgeKind, string> = {
  one: "border-border bg-muted text-foreground",
  none: "border-orange-300 bg-orange-50 text-orange-900",
  many: "border-red-200 bg-red-50 text-red-800",
  unanalyzed: "border-border bg-muted/60 text-muted-foreground",
}

/** Cuenta de personas como texto (nunca solo color). */
export function FacesBadge({ faces }: { faces: number | null }) {
  const t = useTranslations("PruebasPortal.webcam")
  const kind = facesBadgeKind(faces)
  const label =
    kind === "unanalyzed"
      ? t("unanalyzed")
      : kind === "none"
        ? t("faces.none")
        : kind === "one"
          ? t("faces.one")
          : t("faces.many", { count: faces ?? 0 })
  return (
    <span
      data-testid="webcam-faces-badge"
      data-kind={kind}
      className={`inline-flex w-fit items-center rounded-full border px-2 py-0.5 font-sans text-xs font-medium ${BADGE_STYLES[kind]}`}
    >
      {label}
    </span>
  )
}

type ImageState = { status: "idle" | "loading" } | { status: "ready"; url: string } | { status: "failed" }

/** Pide la imagen con el cliente autenticado y libera la URL al desmontar. */
function useSnapshotImage(assignmentId: string, snapshotId: string, enabled: boolean): ImageState {
  const [state, setState] = useState<ImageState>({ status: "idle" })

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let objectUrl: string | null = null
    fetchWebcamSnapshotBlob(assignmentId, snapshotId, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return
        objectUrl = URL.createObjectURL(blob)
        setState({ status: "ready", url: objectUrl })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "failed" })
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [assignmentId, snapshotId, enabled])

  return state
}

/** `true` cuando el elemento entra en pantalla (carga perezosa; sin observer, de inmediato). */
function useIsNearViewport(): [(element: HTMLElement | null) => void, boolean] {
  const [isVisible, setIsVisible] = useState(false)
  const observerRef = useRef<IntersectionObserver | null>(null)

  const ref = useCallback((element: HTMLElement | null) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (!element) return
    if (typeof IntersectionObserver === "undefined") {
      setIsVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: "200px" },
    )
    observer.observe(element)
    observerRef.current = observer
  }, [])

  useEffect(() => () => observerRef.current?.disconnect(), [])
  return [ref, isVisible]
}

function SnapshotImage({
  assignmentId,
  snapshotId,
  alt,
  eager = false,
  className = "",
}: {
  assignmentId: string
  snapshotId: string
  alt: string
  /** El visor pide la imagen de inmediato; el mosaico, solo al entrar en pantalla. */
  eager?: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.webcam")
  const [ref, isVisible] = useIsNearViewport()
  const image = useSnapshotImage(assignmentId, snapshotId, eager || isVisible)
  return (
    <div
      ref={ref}
      className={`flex items-center justify-center overflow-hidden bg-muted ${className}`}
    >
      {image.status === "ready" ? (
        // eslint-disable-next-line @next/next/no-img-element -- blob: URL autenticada, no optimizable
        <img src={image.url} alt={alt} className="size-full object-cover" />
      ) : image.status === "failed" ? (
        <span
          role="img"
          aria-label={t("unavailable")}
          className="flex flex-col items-center gap-1 p-2 text-center font-sans text-xs text-muted-foreground"
        >
          <ImageOff className="size-4" aria-hidden />
          {t("unavailable")}
        </span>
      ) : (
        <span className="skeleton-shimmer size-full" aria-hidden />
      )}
    </div>
  )
}

/** Miniatura que abre el visor; también se usa en la línea de tiempo por pregunta. */
export function SnapshotThumb({
  assignmentId,
  snapshot,
  onOpen,
}: {
  assignmentId: string
  snapshot: SnapshotRef
  onOpen: () => void
}) {
  const t = useTranslations("PruebasPortal.webcam")
  const locale = useLocale()
  const time = formatSnapshotTime(snapshot.atUtc, locale)
  return (
    <div className="flex w-40 flex-col gap-1.5" data-testid="webcam-thumb">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("open", { time })}
        className="overflow-hidden rounded-md border border-border focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
      >
        <SnapshotImage
          assignmentId={assignmentId}
          snapshotId={snapshot.id}
          alt={t("photo")}
          className="aspect-[4/3] w-40"
        />
      </button>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-xs text-muted-foreground">
        <time dateTime={snapshot.atUtc} className="tabular-nums">
          {time}
        </time>
        {snapshot.questionOrder != null ? <span>{t("question", { order: snapshot.questionOrder })}</span> : null}
      </div>
      <FacesBadge faces={snapshot.faces} />
    </div>
  )
}

/**
 * Visor grande con anterior/siguiente. Esc y las flechas se atienden en captura: el visor se abre
 * encima del modal de resultados y solo debe cerrarse él.
 */
export function SnapshotViewer({
  assignmentId,
  items,
  index,
  onIndexChange,
  onClose,
}: {
  assignmentId: string
  items: SnapshotRef[]
  /** `null`: cerrado. */
  index: number | null
  onIndexChange: (index: number) => void
  onClose: () => void
}) {
  const t = useTranslations("PruebasPortal.webcam.viewer")
  const tw = useTranslations("PruebasPortal.webcam")
  const locale = useLocale()
  const isOpen = index != null && items[index] != null

  useEffect(() => {
    if (!isOpen || index == null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopImmediatePropagation()
        onClose()
      } else if (event.key === "ArrowLeft" && index > 0) {
        event.preventDefault()
        onIndexChange(index - 1)
      } else if (event.key === "ArrowRight" && index < items.length - 1) {
        event.preventDefault()
        onIndexChange(index + 1)
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [isOpen, index, items.length, onIndexChange, onClose])

  const current = index != null ? items[index] : null
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("title")}
      size="lg"
      closeOnEscape={false}
      overlayZIndexClass="z-[100]"
      description={
        current && index != null ? t("position", { current: index + 1, total: items.length }) : undefined
      }
      footer={
        <>
          <button
            type="button"
            className={BUTTON}
            onClick={() => index != null && onIndexChange(index - 1)}
            disabled={index == null || index <= 0}
          >
            <ChevronLeft className="mr-1 size-4" aria-hidden />
            {t("previous")}
          </button>
          <button
            type="button"
            className={BUTTON}
            onClick={() => index != null && onIndexChange(index + 1)}
            disabled={index == null || index >= items.length - 1}
          >
            {t("next")}
            <ChevronRight className="ml-1 size-4" aria-hidden />
          </button>
        </>
      }
      footerClassName="justify-between"
    >
      {current ? (
        <div className="flex flex-col gap-3" data-testid="webcam-viewer">
          <SnapshotImage
            key={current.id}
            assignmentId={assignmentId}
            snapshotId={current.id}
            alt={tw("photo")}
            eager
            className="aspect-[4/3] w-full rounded-lg"
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 font-sans text-sm text-foreground">
            <time dateTime={current.atUtc} className="tabular-nums">
              {formatSnapshotTime(current.atUtc, locale)}
            </time>
            {current.questionOrder != null ? <span>{tw("question", { order: current.questionOrder })}</span> : null}
            <FacesBadge faces={current.faces} />
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

type LoadState =
  | { status: "loading" }
  | { status: "error"; notFound: boolean }
  | { status: "ready"; list: WebcamSnapshotList }

type Filter = "all" | "alerts"

export function WebcamSection({ assignmentId, sessionId }: { assignmentId: string; sessionId: string }) {
  const t = useTranslations("PruebasPortal.webcam")
  const locale = useLocale()
  const [state, setState] = useState<LoadState>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)
  const [filter, setFilter] = useState<Filter>("all")
  const [viewing, setViewing] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    let refreshTimer: ReturnType<typeof setTimeout> | null = null
    fetchWebcamSnapshots(assignmentId, sessionId)
      .then((list) => {
        if (cancelled) return
        setState({ status: "ready", list })
        // El análisis corre unos segundos después: se refresca una sola vez a los 30 s.
        if (attempt === 0 && hasRecentUnanalyzed(list)) {
          refreshTimer = setTimeout(() => {
            fetchWebcamSnapshots(assignmentId, sessionId)
              .then((fresh) => {
                if (!cancelled) setState({ status: "ready", list: fresh })
              })
              .catch(() => {})
          }, 30_000)
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const status = typeof error === "object" && error !== null && "status" in error ? (error as { status: unknown }).status : null
        setState({ status: "error", notFound: status === 404 })
      })
    return () => {
      cancelled = true
      if (refreshTimer) clearTimeout(refreshTimer)
    }
  }, [assignmentId, sessionId, attempt])

  const retry = useCallback(() => {
    setState({ status: "loading" })
    setAttempt((n) => n + 1)
  }, [])
  const closeViewer = useCallback(() => setViewing(null), [])

  if (state.status === "loading") return <LoadingSkeleton rows={2} />
  if (state.status === "error") {
    return (
      <section aria-label={t("title")} role="alert" className="flex flex-col items-start gap-3 font-sans text-sm text-foreground">
        <p>{state.notFound ? t("notFound") : t("error")}</p>
        {!state.notFound ? (
          <button type="button" className={BUTTON} onClick={retry}>
            {t("retry")}
          </button>
        ) : null}
      </section>
    )
  }

  const { list } = state
  // Intento sin webcam: la sección no aparece.
  if (!hasWebcamData(list)) return null

  const visible = filter === "alerts" ? list.snapshots.filter((s) => isFacesAlert(s.faces)) : list.snapshots
  const consentDate =
    list.consentAtUtc != null
      ? new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "medium" }).format(new Date(list.consentAtUtc))
      : null
  const summary = [
    t("summaryPhotos", { count: list.total }),
    t("summaryNoFace", { count: list.noFace }),
    t("summaryMultiple", { count: list.multipleFaces }),
    consentDate ? t("summaryConsent", { date: consentDate, version: list.consentTextVersion ?? "" }) : null,
  ].filter((part): part is string => part != null)

  return (
    <section
      aria-label={t("title")}
      data-testid="webcam-section"
      className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3"
    >
      <h4 className="font-sans text-xs font-medium text-muted-foreground">{t("title")}</h4>
      <p className="font-sans text-sm text-foreground" data-testid="webcam-summary">
        {summary.join(" · ")}
      </p>
      <p className="font-sans text-xs text-muted-foreground">{t("note")}</p>

      <div role="group" aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
        {(["all", "alerts"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className={`${BUTTON} ${filter === value ? "bg-muted" : ""}`}
          >
            {value === "all" ? t("filterAll") : t("filterAlerts")}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="font-sans text-sm text-muted-foreground" role="status">
          {t("noAlerts")}
        </p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {visible.map((snapshot, index) => (
            <li key={snapshot.id}>
              <SnapshotThumb assignmentId={assignmentId} snapshot={snapshot} onOpen={() => setViewing(index)} />
            </li>
          ))}
        </ul>
      )}

      <SnapshotViewer
        assignmentId={assignmentId}
        items={visible}
        index={viewing}
        onIndexChange={setViewing}
        onClose={closeViewer}
      />
    </section>
  )
}
