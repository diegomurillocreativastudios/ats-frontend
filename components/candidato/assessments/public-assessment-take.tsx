"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AlertCircle,
  Ban,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  Clock,
  Hourglass,
  Link2Off,
  ListChecks,
  Lock,
  RotateCcw,
  TimerOff,
  type LucideIcon,
} from "lucide-react"
import ProductBrand from "@/components/branding/ProductBrand"
import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import { Button } from "@/components/ui/Button"
import {
  AutosaveIndicator,
  TAKE_ERROR_ID,
  TakeProgressHeader,
  TakeSectionList,
  TimerAnnouncer,
  useBeforeUnloadGuard,
  useFocusPrompt,
  useUnansweredSummary,
} from "@/components/candidato/assessments/take-shared"
import { useAutosave, type AutosavePending } from "@/components/candidato/assessments/use-autosave"
import { useIntegrityTracking } from "@/components/candidato/assessments/use-integrity-tracking"
import { ConsentScreen } from "@/components/candidato/assessments/consent-screen"
import { useWebcam } from "@/components/candidato/assessments/use-webcam"
import {
  WebcamConsentPanel,
  WebcamCornerPreview,
  WebcamLostOverlay,
} from "@/components/candidato/assessments/webcam-ui"
import {
  getPublicTake,
  getPublicTakeErrorCode,
  localDeadlineMs,
  markPublicTakeOpened,
  savePublicTakeAnswer,
  startPublicTake,
  submitPublicTake,
  type PublicTake,
  type PublicTakeErrorCode,
} from "@/lib/api/public-assessment-take"
import { AUTOSAVE_DEADLINE_FLUSH_MS } from "@/lib/candidato/autosave"
import { isCandidateSafeAnswerComplete } from "@/lib/candidato/candidate-assessments"
import { publicIntegrityEndpoint } from "@/lib/candidato/integrity-events"
import { buildConsent, isConsentRequired, isConsentRequiredError } from "@/lib/candidato/consent"
import { buildWebcamConsent, publicWebcamEndpoint, webcamErrorCode } from "@/lib/candidato/webcam"
import {
  TAKE_TIMER_URGENT_MS,
  TAKE_TIMER_WARNING_MS,
  firstUnansweredIndex,
} from "@/lib/candidato/take-progress"

type Phase = "loading" | "welcome" | "consent" | "taking" | "confirm" | "done" | "gate"

/** Errores que cierran la prueba (se muestra una pantalla de estado). */
const CLOSING_CODES = new Set<PublicTakeErrorCode>([
  "link_invalid",
  "assessment_expired",
  "assessment_completed",
  "assessment_cancelled",
  "application_closed",
  "vacancy_closed",
  "assessment_unavailable",
  "candidate_inactive",
  "time_up",
  "no_attempts_left",
  "retry_requires_authorization",
  "not_writable",
  "rate_limited",
])

/** Respuesta rechazada por el servidor al autoguardar: se revierte esa pregunta (T2853 CA-8). */
const REJECTED_ANSWER_CODES = new Set<string>(["answer_invalid", "question_invalid", "answer_locked"])

/**
 * Toma anónima de una prueba desde el enlace del correo (`/assessments/take/{token}`).
 * No requiere sesión: el token del enlace identifica la asignación.
 */
export function PublicAssessmentTake({ token }: { token: string }) {
  const t = useTranslations("PublicAssessmentTake")
  const tTake = useTranslations("AssessmentTake")
  const locale = useLocale()
  const [phase, setPhase] = useState<Phase>("loading")
  const [gate, setGate] = useState<PublicTakeErrorCode>("unknown")
  const [take, setTake] = useState<PublicTake | null>(null)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  // Respuestas confirmadas por el servidor (T2851 CA-5/CA-7): lo guardado, no lo que hay en pantalla.
  const [confirmed, setConfirmed] = useState<Record<string, unknown>>({})
  const [index, setIndex] = useState(0)
  const [deadline, setDeadline] = useState<number | null>(null)
  // Dirección del último cambio de pregunta: orienta la transición (adelante / atrás).
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward")
  const [remainingMs, setRemainingMs] = useState<number | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Pregunta cuya respuesta rechazó el servidor (T2853 CA-8); el aviso vive con ella.
  const [rejectedId, setRejectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // Webcam: consentimiento, primera foto y reinicio tras un cambio de versión del aviso.
  const [webcamAccepted, setWebcamAccepted] = useState(false)
  const [isPreparing, setIsPreparing] = useState(false)
  const [firstPhotoIssue, setFirstPhotoIssue] = useState<"failed" | "dark" | null>(null)
  const [consentChanged, setConsentChanged] = useState(false)
  // El backend apagó la webcam a mitad de camino (`webcam_disabled`): se sigue sin cámara.
  const [webcamOff, setWebcamOff] = useState(false)
  // T2800: consentimiento general; se pide antes de la cámara y se manda con el inicio.
  const [consentAccepted, setConsentAccepted] = useState(false)
  const [consentNotice, setConsentNotice] = useState<"required" | "changed" | null>(null)
  // Cambia al rechazarse el consentimiento: reinicia la pantalla (casilla desmarcada).
  const [consentRound, setConsentRound] = useState(0)
  const consentAcceptedRef = useRef(false)
  const attemptStarted = useRef(false)
  const snapshotNowRef = useRef<() => Promise<unknown>>(async () => null)
  const submitting = useRef(false)
  const deadlineFlushed = useRef(false)
  const flushRef = useRef<() => Promise<boolean>>(async () => true)
  const questionsRef = useRef<PublicTake["questions"]>([])
  const lastSentId = useRef<string | null>(null)
  const confirmedRef = useRef<Record<string, unknown>>({})
  confirmedRef.current = confirmed
  // T2799: preguntas respondidas antes de la interrupción; solo lectura.
  const lockedIds = useMemo(() => new Set(take?.lockedIds ?? []), [take])
  const lockedRef = useRef<Set<string>>(lockedIds)
  lockedRef.current = lockedIds

  // La toma se cerró (gate): ninguna navegación posterior debe sobrescribirlo.
  const closed = useRef(false)
  const closeWith = useCallback((code: PublicTakeErrorCode) => {
    closed.current = true
    setGate(code)
    setPhase("gate")
  }, [])

  const handleError = useCallback(
    (error: unknown) => {
      const code = getPublicTakeErrorCode(error)
      if (CLOSING_CODES.has(code)) {
        closeWith(code)
        return
      }
      setSaveError(t("errors.generic"))
    },
    [closeWith, t],
  )

  // T2853: el enlace guarda una pregunta por petición, en serie (D-4).
  const autosave = useAutosave({
    enabled: phase === "taking",
    save: async (pending: AutosavePending[]) => {
      const done: string[] = []
      for (const item of pending) {
        const question = questionsRef.current.find((x) => x.id === item.id)
        if (!question || lockedRef.current.has(item.id)) continue
        lastSentId.current = item.id
        await savePublicTakeAnswer(token, item.id, question.kind, item.value)
        setConfirmed((prev) => ({ ...prev, [item.id]: item.value }))
        done.push(item.id)
      }
      return done
    },
    onBusinessError: (error) => {
      const code = getPublicTakeErrorCode(error)
      const rawCode = (error as { body?: { code?: unknown } } | null)?.body?.code
      const id = lastSentId.current
      if (code === "webcam_snapshot_required") {
        // La respuesta no se pierde: se sube una foto y la cola reintenta sola.
        void snapshotNowRef.current()
        return "keep"
      }
      if (id && (REJECTED_ANSWER_CODES.has(code) || REJECTED_ANSWER_CODES.has(String(rawCode)))) {
        setAnswers((prev) => ({ ...prev, [id]: confirmedRef.current[id] }))
        // T2799: una respuesta bloqueada se restaura sin avisar como error de guardado.
        if (code !== "answer_locked" && String(rawCode) !== "answer_locked") setRejectedId(id)
        return { reject: [id] }
      }
      closeWith(CLOSING_CODES.has(code) ? code : "unknown")
      return "close"
    },
  })
  flushRef.current = autosave.flush

  // T2850 CA-4: una sola llamada por montaje y token, cuando la página está visible.
  // Best-effort: no bloquea ni muestra errores, y no se repite con las recargas del payload.
  const openedSent = useRef<string | null>(null)
  useEffect(() => {
    if (openedSent.current === token) return
    const notify = () => {
      if (document.visibilityState !== "visible" || openedSent.current === token) return
      openedSent.current = token
      document.removeEventListener("visibilitychange", notify)
      Promise.resolve()
        .then(() => markPublicTakeOpened(token))
        .catch(() => {
          // Informativo: si falla no se reintenta ni se avisa al candidato.
        })
    }
    notify()
    document.addEventListener("visibilitychange", notify)
    return () => document.removeEventListener("visibilitychange", notify)
  }, [token])

  useEffect(() => {
    let cancelled = false
    getPublicTake(token)
      .then((data) => {
        if (cancelled) return
        setTake(data)
        setAnswers(data.answers)
        setConfirmed(data.answers)
        // T2799: con permiso de RRHH para retomar, el intento cortado por tiempo no es una pantalla final.
        if (data.canResume) {
          setPhase("welcome")
          return
        }
        if (data.assignmentStatus === "completed" || data.sessionStatus === "submitted") {
          closeWith("assessment_completed")
          return
        }
        if (data.assignmentStatus === "expired") return closeWith("assessment_expired")
        if (data.assignmentStatus === "cancelled") return closeWith("assessment_cancelled")
        if (data.sessionStatus === "in_progress" && data.deadlineAtUtc) {
          const end = localDeadlineMs(data.deadlineAtUtc, data.serverNowUtc, data.remainingSeconds)
          if (end != null && end <= Date.now()) return closeWith("time_up")
          setDeadline(end)
        }
        setPhase("welcome")
      })
      .catch((error: unknown) => {
        if (!cancelled) closeWith(getPublicTakeErrorCode(error))
      })
    return () => {
      cancelled = true
    }
  }, [token, closeWith])

  useEffect(() => {
    if (deadline == null || (phase !== "taking" && phase !== "confirm")) return
    const tick = () => {
      const left = deadline - Date.now()
      setRemainingMs(Math.max(0, left))
      // T2853 CA-10: vaciar la cola antes de que el servidor cierre el intento.
      if (left > 0 && left <= AUTOSAVE_DEADLINE_FLUSH_MS && !deadlineFlushed.current) {
        deadlineFlushed.current = true
        void flushRef.current()
      }
      if (left <= 0) closeWith("time_up")
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [deadline, phase, closeWith])

  const questions = take?.questions ?? []
  questionsRef.current = questions
  const current = questions[index]
  const isLast = index >= questions.length - 1
  const isResume = take?.sessionStatus === "in_progress"
  const unansweredSummary = useUnansweredSummary(questions, confirmed)

  // T2853 CA-11: pendientes en la cola o un guardado en curso.
  useBeforeUnloadGuard(
    (phase === "taking" || phase === "confirm") &&
      (autosave.pendingCount > 0 || autosave.status === "saving"),
  )
  useFocusPrompt(current?.id, phase === "taking")
  // T2799: señales de integridad; el candidato no ve nada de esto.
  const integrity = useIntegrityTracking({
    enabled: (phase === "taking" || phase === "confirm") && take != null,
    endpoint: publicIntegrityEndpoint(token),
    assignmentId: take?.assignmentId ?? "",
    currentQuestionId: phase === "taking" ? (current?.id ?? null) : null,
    isTechnical: take?.assessmentKind === "technical",
  })
  const webcamSettings = webcamOff ? null : (take?.webcam ?? null)
  const webcam = useWebcam({
    settings: webcamSettings,
    endpoint: publicWebcamEndpoint(token),
    active: phase === "taking" || phase === "confirm",
    currentQuestionId: phase === "taking" ? (current?.id ?? null) : null,
    pushSignal: integrity.push,
    onAttemptClosed: () => closeWith("time_up"),
    onDisabled: () => setWebcamOff(true),
  })
  snapshotNowRef.current = webcam.takeSnapshotNow
  const stopWebcam = webcam.stop
  // Al enviar, agotarse el tiempo o cerrarse la toma, la cámara se apaga.
  useEffect(() => {
    if (phase === "done" || phase === "gate") stopWebcam()
  }, [phase, stopWebcam])

  /** El aviso de la cámara cambió (409): se recarga el payload y se pide aceptar de nuevo. */
  const handleConsentChanged = async () => {
    setWebcamAccepted(false)
    setConsentChanged(true)
    try {
      setTake(await getPublicTake(token))
    } catch (error) {
      handleError(error)
    }
  }

  /** El servidor pidió el consentimiento (409): se recarga el payload y se vuelve a la pantalla. */
  const handleConsentRequired = async () => {
    attemptStarted.current = false
    consentAcceptedRef.current = false
    setConsentAccepted(false)
    setConsentRound((round) => round + 1)
    const previousVersion = take?.consent?.textVersion
    try {
      const fresh = await getPublicTake(token)
      setTake(fresh)
      setConsentNotice(fresh.consent?.textVersion !== previousVersion ? "changed" : "required")
      setPhase("consent")
    } catch (error) {
      handleError(error)
    }
  }

  const handleAcceptConsent = () => {
    consentAcceptedRef.current = true
    setConsentAccepted(true)
    setConsentNotice(null)
    // Con cámara se pasa a su pantalla (el inicio se llama desde allí); sin ella se inicia ya.
    if (webcamSettings) {
      setPhase("welcome")
      return
    }
    void handleStart(false)
  }

  const handleStart = async (withCamera = webcamSettings != null) => {
    setIsBusy(true)
    setSaveError(null)
    setConsentChanged(false)
    try {
      const wasResume = take?.canResume === true
      if (!attemptStarted.current) {
        const consent = withCamera && webcamSettings ? buildWebcamConsent(webcamSettings) : null
        const generalConsent =
          consentAcceptedRef.current && take?.consent && isConsentRequired(take.consent)
            ? buildConsent(take.consent)
            : null
        const session = await startPublicTake(token, consent, generalConsent)
        attemptStarted.current = true
        const end = localDeadlineMs(session.deadlineAtUtc, session.serverNowUtc, session.remainingSeconds)
        if (end != null) setDeadline(end)
      }
      if (withCamera && webcamSettings) {
        // La primera foto habilita la prueba: hasta que se guarde, no se muestran preguntas.
        setIsPreparing(true)
        const saved = await webcam.takeFirstSnapshot()
        setIsPreparing(false)
        if (closed.current) return
        if (saved !== "saved") {
          setFirstPhotoIssue(saved)
          return
        }
        setFirstPhotoIssue(null)
      }
      let nextConfirmed = confirmed
      let nextQuestions = questions
      if (wasResume) {
        // T2799: el start no trae respuestas; se vuelve a pedir la toma para tener isLocked/isResumed.
        const fresh = await getPublicTake(token)
        setTake(fresh)
        setAnswers(fresh.answers)
        setConfirmed(fresh.answers)
        nextConfirmed = fresh.answers
        nextQuestions = fresh.questions
      }
      setIndex(firstUnansweredIndex(nextQuestions, nextConfirmed))
      setPhase("taking")
    } catch (error) {
      if (isConsentRequiredError(error)) {
        await handleConsentRequired()
        return
      }
      if (webcamErrorCode(error) === "webcam_consent_required") {
        attemptStarted.current = false
        await handleConsentChanged()
        return
      }
      handleError(error)
    } finally {
      setIsBusy(false)
      setIsPreparing(false)
    }
  }

  /**
   * Sale de la pregunta actual (T2853 CA-3): intenta guardar lo pendiente y se puede
   * navegar aunque falle; lo no confirmado sigue en la cola de autoguardado.
   * Una opción múltiple vaciada no se guarda: vuelve a la respuesta confirmada (T2851 CA-5).
   */
  const leaveCurrent = async (): Promise<boolean> => {
    if (!current) return false
    setSaveError(null)
    setNotice(null)
    const value = answers[current.id]
    const savedValue = confirmed[current.id]
    if (
      !isCandidateSafeAnswerComplete(current, value) &&
      value !== undefined &&
      isCandidateSafeAnswerComplete(current, savedValue)
    ) {
      setAnswers((prev) => ({ ...prev, [current.id]: savedValue }))
      setNotice(tTake("multipleClearNotSaved"))
    }
    setIsBusy(true)
    try {
      await autosave.flush()
    } finally {
      setIsBusy(false)
    }
    return !closed.current
  }

  const goTo = async (target: number) => {
    if (!(await leaveCurrent())) return
    setStepDirection(target > index ? "forward" : "back")
    setIndex(Math.max(0, Math.min(questions.length - 1, target)))
  }

  const handleFinish = async () => {
    if (!(await leaveCurrent())) return
    setPhase("confirm")
  }

  const handleSubmit = async () => {
    if (submitting.current) return
    submitting.current = true
    setIsBusy(true)
    setSaveError(null)
    try {
      // T2853 CA-9: nada se envía mientras quede algo sin confirmar.
      if (!(await autosave.flush())) {
        setSaveError(tTake("autosave.submitBlocked"))
        return
      }
      await integrity.flush()
      try {
        await submitPublicTake(token)
      } catch (error) {
        // Sin ninguna foto guardada el servidor no deja enviar: se sube una y se reintenta una vez.
        if (webcamErrorCode(error) !== "webcam_snapshot_required") throw error
        const receipt = await webcam.takeSnapshotNow()
        if (!receipt?.accepted) throw error
        await submitPublicTake(token)
      }
      setPhase("done")
    } catch (error) {
      if (getPublicTakeErrorCode(error) === "unanswered_required") {
        // T2851 CA-6: prueba psicométrica incompleta → a la primera sin responder.
        setIndex(firstUnansweredIndex(questions, confirmed))
        setStepDirection("back")
        setPhase("taking")
        setSaveError(tTake("unansweredRequired"))
      } else {
        handleError(error)
      }
    } finally {
      submitting.current = false
      setIsBusy(false)
    }
  }

  // Vista previa en una esquina y capa de "reactiva tu cámara" durante la prueba.
  const webcamFloating =
    webcamSettings && (phase === "taking" || phase === "confirm") ? (
      <>
        {webcam.cameraStatus === "ready" && !webcam.isLost ? <WebcamCornerPreview controls={webcam} /> : null}
        {webcam.isLost || webcam.isCovered ? <WebcamLostOverlay controls={webcam} /> : null}
      </>
    ) : null

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short" }).format(new Date(iso))

  const timer =
    phase === "taking" || phase === "confirm" ? (
      <>
        {remainingMs != null ? (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-sans text-sm font-medium tabular-nums transition-colors duration-300 ${timerTone(remainingMs)}`}
          aria-label={t("taking.timeLeftAria", { time: formatRemaining(remainingMs) })}
        >
          <Clock className="size-3.5" aria-hidden />
          {formatRemaining(remainingMs)}
        </span>
        ) : null}
        <TimerAnnouncer remainingMs={remainingMs} />
        <AutosaveIndicator
          status={autosave.status}
          pendingCount={autosave.pendingCount}
          onRetry={autosave.retry}
        />
      </>
    ) : null

  if (phase === "loading") {
    return (
      <Chrome>
        <section role="status" aria-busy="true" className={`${CARD} gap-4`}>
          <span className="sr-only">{t("loading")}</span>
          <div className="skeleton-shimmer h-7 w-2/3 rounded-md" aria-hidden />
          <div className="skeleton-shimmer h-4 w-1/2 rounded" aria-hidden />
          <div className="skeleton-shimmer h-20 w-full rounded-lg" aria-hidden />
          <div className="skeleton-shimmer h-11 w-44 rounded-md" aria-hidden />
        </section>
      </Chrome>
    )
  }

  if (phase === "gate") {
    return (
      <Chrome>
        <StatusCard
          icon={GATE_ICONS[gateKey(gate)] ?? AlertCircle}
          tone={gateKey(gate) === "assessment_completed" ? "success" : "neutral"}
          title={t(`gate.${gateKey(gate)}.title`)}
          description={t(`gate.${gateKey(gate)}.description`)}
        />
      </Chrome>
    )
  }

  if (phase === "done") {
    return (
      <Chrome>
        <section className={`${CARD} items-center gap-5 py-10 text-center`}>
          <DrawnCheck />
          <div className="take-stagger flex max-w-md flex-col gap-2">
            <h1 className="text-balance font-display text-2xl font-bold text-foreground">{t("done.title")}</h1>
            <p className="font-sans text-sm text-muted-foreground">{t("done.description")}</p>
          </div>
        </section>
      </Chrome>
    )
  }

  if (phase === "consent" && take?.consent) {
    return (
      <Chrome>
        <ConsentScreen
          key={consentRound}
          textVersion={take.consent.textVersion}
          isPsychometric={take.assessmentKind === "psychometric"}
          durationMinutes={take.durationMinutes}
          hasWebcam={webcamSettings != null}
          notice={consentNotice}
          isBusy={isBusy}
          onAccept={handleAcceptConsent}
        />
        {saveError ? (
          <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
        ) : null}
      </Chrome>
    )
  }

  if (phase === "welcome" && take) {
    const hasQuestions = questions.length > 0
    const needsConsent = isConsentRequired(take.consent) && !consentAccepted
    return (
      <Chrome>
        <section className={`${CARD} take-stagger gap-5`}>
          <div className="flex flex-col gap-3">
            <h1 className="text-balance font-display text-2xl font-bold text-foreground">{take.title}</h1>
            <ul className="flex flex-wrap gap-2 font-sans text-sm text-muted-foreground">
              <MetaItem icon={ListChecks}>{t("welcome.questions", { count: questions.length })}</MetaItem>
              {take.durationMinutes ? (
                <MetaItem icon={Clock}>{t("welcome.duration", { minutes: take.durationMinutes })}</MetaItem>
              ) : null}
              {take.expiresAtUtc ? (
                <MetaItem icon={CalendarClock}>{t("welcome.expires", { date: formatDate(take.expiresAtUtc) })}</MetaItem>
              ) : null}
            </ul>
          </div>
          <TakeSectionList questions={questions} />
          {take.instructions ? (
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <h2 className="mb-1 font-sans text-sm font-semibold text-foreground">{t("welcome.instructions")}</h2>
              <p className="whitespace-pre-line font-sans text-sm text-foreground">{take.instructions}</p>
            </div>
          ) : null}
          {take.assessmentKind === "technical" ? (
            <p data-testid="integrity-notice" className="font-sans text-sm text-muted-foreground">
              {tTake("integrityNotice")}
            </p>
          ) : null}
          {take.canResume ? (
            <p
              role="status"
              className="rounded-lg border border-orange-300 bg-orange-50 p-4 font-sans text-sm text-orange-950"
            >
              {tTake("resume.notice")}
            </p>
          ) : hasQuestions && take.durationMinutes ? (
            <p className="font-sans text-sm text-muted-foreground">{t("welcome.timerNotice")}</p>
          ) : null}
          {saveError ? (
            <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
          ) : null}
          {hasQuestions && needsConsent ? (
            <div>
              <Button
                onClick={() => setPhase("consent")}
                className="min-h-11 w-full px-6 sm:w-auto"
                data-testid="assessment-consent-continue"
              >
                {tTake("consent.continue")}
              </Button>
            </div>
          ) : hasQuestions && webcamSettings ? (
            <WebcamConsentPanel
              settings={webcamSettings}
              controls={webcam}
              accepted={webcamAccepted}
              onAcceptedChange={setWebcamAccepted}
              isResume={isResume}
              isPreparing={isPreparing}
              firstPhotoIssue={firstPhotoIssue}
              consentChanged={consentChanged}
              isBusy={isBusy}
              onStart={() => void handleStart(true)}
              onStartWithoutCamera={() => void handleStart(false)}
            />
          ) : hasQuestions ? (
            <div>
              <Button onClick={() => void handleStart()} loading={isBusy} disabled={isBusy} className="min-h-11 w-full px-6 sm:w-auto">
                {take.canResume ? tTake("resume.button") : isResume ? t("welcome.resume") : t("welcome.start")}
              </Button>
            </div>
          ) : (
            <p className="rounded-lg border border-border bg-muted/40 p-4 font-sans text-sm text-foreground">
              {tTake("noQuestions")}
            </p>
          )}
        </section>
      </Chrome>
    )
  }

  if (phase === "confirm") {
    return (
      <Chrome meta={timer} floating={webcamFloating}>
        <section className={`${CARD} take-enter gap-4`}>
          <h1 className="font-display text-xl font-bold text-foreground">{t("confirm.title")}</h1>
          <p className="font-sans text-base font-medium text-foreground">{unansweredSummary}</p>
          <p className="font-sans text-sm text-muted-foreground">{t("confirm.description")}</p>
          {saveError ? (
            <p role="alert" className="font-sans text-sm text-destructive">{saveError}</p>
          ) : null}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap">
            <Button variant="outline" onClick={() => setPhase("taking")} disabled={isBusy} className="min-h-11">
              {t("confirm.review")}
            </Button>
            <Button onClick={() => void handleSubmit()} loading={isBusy} disabled={isBusy} className="min-h-11 px-6">
              {t("confirm.submit")}
            </Button>
          </div>
        </section>
      </Chrome>
    )
  }

  if (!current) return null

  const questionError =
    saveError ?? (rejectedId === current.id ? tTake("autosave.answerRejected") : null)

  return (
    <Chrome meta={timer} floating={webcamFloating}>
      <TakeProgressHeader questions={questions} index={index} confirmed={confirmed} />
      <div
        key={current.id}
        className={stepDirection === "forward" ? "take-step-forward" : "take-step-back"}
      >
        <CandidateQuestionForm
          question={current}
          value={answers[current.id]}
          onChange={(value) => {
            setNotice(null)
            if (rejectedId === current.id) setRejectedId(null)
            setAnswers((prev) => ({ ...prev, [current.id]: value }))
            // T2853 CA-1: solo una respuesta completa entra en la cola; una incompleta la saca.
            const saved = confirmed[current.id]
            autosave.markChanged(current.id, isCandidateSafeAnswerComplete(current, value) ? value : saved, saved)
          }}
          disabled={isBusy || lockedIds.has(current.id)}
          describedBy={questionError ? TAKE_ERROR_ID : undefined}
        />
        {lockedIds.has(current.id) ? (
          <p className="mt-2 inline-flex items-center gap-1.5 font-sans text-sm text-muted-foreground">
            <Lock className="size-3.5" aria-hidden />
            {tTake("locked")}
          </p>
        ) : null}
      </div>
      {questionError ? (
        <p id={TAKE_ERROR_ID} role="alert" className="font-sans text-sm text-destructive">{questionError}</p>
      ) : null}
      {notice ? (
        <p className="font-sans text-sm text-muted-foreground">{notice}</p>
      ) : null}
      <div className="flex flex-wrap justify-between gap-3">
        <Button
          variant="outline"
          onClick={() => void goTo(index - 1)}
          disabled={isBusy || index === 0}
          className="min-h-11"
        >
          {t("taking.previous")}
        </Button>
        <Button
          onClick={() => void (isLast ? handleFinish() : goTo(index + 1))}
          loading={isBusy}
          disabled={isBusy}
          className="min-h-11 px-6"
        >
          {isLast ? t("taking.finish") : t("taking.next")}
        </Button>
      </div>
    </Chrome>
  )
}

function gateKey(code: PublicTakeErrorCode): string {
  switch (code) {
    case "link_invalid":
    case "assessment_expired":
    case "assessment_completed":
    case "assessment_cancelled":
    case "time_up":
    case "no_attempts_left":
    case "rate_limited":
      return code
    case "application_closed":
    case "vacancy_closed":
    case "candidate_inactive":
      return "process_closed"
    default:
      return "unavailable"
  }
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mm = String(minutes).padStart(2, "0")
  const ss = String(seconds).padStart(2, "0")
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

function Chrome({
  children,
  meta,
  floating,
}: {
  children: ReactNode
  meta?: ReactNode
  /** Capas fijas sobre la página (vista previa de la cámara y aviso de cámara apagada). */
  floating?: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <ProductBrand layout="inline" tone="onLight" density="topbarMobile" />
          {meta}
        </div>
      </header>
      <main className="flex-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </div>
      </main>
      {floating}
    </div>
  )
}

const CARD =
  "flex flex-col rounded-xl border border-border bg-card p-6 shadow-[0_1px_2px_rgb(16_24_16/0.04),0_12px_32px_-16px_rgb(16_24_16/0.18)]"

const GATE_ICONS: Record<string, LucideIcon> = {
  link_invalid: Link2Off,
  assessment_expired: CalendarX2,
  assessment_completed: CheckCircle2,
  assessment_cancelled: Ban,
  time_up: TimerOff,
  no_attempts_left: RotateCcw,
  rate_limited: Hourglass,
  process_closed: Lock,
  unavailable: AlertCircle,
}

/** Tono del contador: neutro, aviso y urgente según los umbrales con nombre (T2851 CA-9). */
function timerTone(ms: number): string {
  if (ms <= TAKE_TIMER_URGENT_MS) return "take-timer-urgent bg-destructive/10 text-destructive"
  if (ms <= TAKE_TIMER_WARNING_MS) return "bg-amber-50 text-amber-800"
  return "bg-muted text-foreground"
}

function MetaItem({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1">
      <Icon className="size-3.5 text-vo-purple" aria-hidden />
      {children}
    </li>
  )
}

function StatusCard({
  icon: Icon,
  tone,
  title,
  description,
}: {
  icon: LucideIcon
  tone: "neutral" | "success"
  title: string
  description: string
}) {
  return (
    <section className={`${CARD} take-stagger items-start gap-4 sm:flex-row`}>
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-full ${
          tone === "success" ? "bg-vo-purple/12 text-vo-purple" : "bg-muted text-muted-foreground"
        }`}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-balance font-display text-xl font-bold text-foreground">{title}</h1>
        <p className="font-sans text-sm text-muted-foreground">{description}</p>
      </div>
    </section>
  )
}

/** Momento de cierre: el check se dibuja y una onda sale una sola vez. */
function DrawnCheck() {
  return (
    <span className="relative flex size-16 items-center justify-center" aria-hidden>
      <span className="take-check-ring absolute inset-0 rounded-full bg-vo-purple/25" />
      <span className="take-check-disc relative flex size-16 items-center justify-center rounded-full bg-vo-purple text-white shadow-[0_8px_20px_-8px_var(--vo-purple)]">
        <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <path className="take-check-path" d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </span>
  )
}
