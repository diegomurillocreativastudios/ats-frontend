"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react"
import Link from "next/link"
import { Lock } from "lucide-react"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import ProductBrand from "@/components/branding/ProductBrand"
import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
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
import { AUTOSAVE_DEADLINE_FLUSH_MS } from "@/lib/candidato/autosave"
import { candidateIntegrityEndpoint } from "@/lib/candidato/integrity-events"
import { firstUnansweredIndex } from "@/lib/candidato/take-progress"
import { buildConsent, isConsentRequired, isConsentRequiredError } from "@/lib/candidato/consent"
import { buildWebcamConsent, candidateWebcamEndpoint } from "@/lib/candidato/webcam"
import {
  getCandidateAssessmentErrorCode,
  getMyAssessmentTake,
  saveMyAssessmentSessionAnswers,
  startOrResumeMyAssessmentSession,
  submitMyAssessmentSession,
  type CandidateAssessmentErrorCode,
} from "@/lib/api/candidate-assessments"
import {
  answersMapFromSession,
  canStartOrContinue,
  isCandidateSafeAnswerComplete,
  lockedQuestionIds,
  type CandidateAssessmentSession,
  type CandidateAssessmentTakePayload,
} from "@/lib/candidato/candidate-assessments"
import {
  isModifiedOrNonPrimaryClick,
  returnToOpener,
} from "@/lib/candidato/return-to-opener"
import {
  formatDurationMinutes,
  formatMockDate,
} from "@/lib/pruebas/formatters"

type Phase = "welcome" | "consent" | "taking" | "done" | "gate"
type GateKind =
  | "not_found"
  | "expired"
  | "cancelled"
  | "completed"
  | "attempts_exhausted"
  | "time_up"
  | "application_closed"
  | "session_closed"
  | "retry_not_authorized"
  | "validation"

const LIST_HREF = "/portal-candidato/evaluaciones"
const LINK_PRIMARY =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-vo-purple px-6 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
const LINK_TEXT =
  "inline-flex min-h-11 items-center justify-center font-sans text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const GATE_CODES = new Set<GateKind>([
  "not_found",
  "expired",
  "cancelled",
  "completed",
  "attempts_exhausted",
  "time_up",
  "application_closed",
  "session_closed",
  "retry_not_authorized",
  "validation",
])

function toGateKind(code: CandidateAssessmentErrorCode | null): GateKind {
  if (code && GATE_CODES.has(code as GateKind)) {
    return code as GateKind
  }
  return "not_found"
}

function gateDescriptionKey(gate: GateKind): string {
  if (gate === "not_found") return "notFound"
  return gate
}

/**
 * Milliseconds left using the server clock (T2849 CA-6): the device clock may be skewed,
 * so the countdown starts from the server's remainingSeconds, or from deadline − serverNow.
 */
function serverRemainingMs(session: CandidateAssessmentSession): number {
  if (session.remainingSeconds != null) return session.remainingSeconds * 1000
  const serverNow = session.serverNowUtc ? Date.parse(session.serverNowUtc) : Date.now()
  return Date.parse(session.deadlineAt) - serverNow
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

type CandidateAssessmentTakeProps = {
  assignmentId: string
}

function AssessmentExamChrome({
  children,
  takingMeta,
  floating,
}: {
  children: ReactNode
  takingMeta?: ReactNode
  /** Capas fijas sobre la página (vista previa de la cámara y aviso de cámara apagada). */
  floating?: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <ProductBrand
            layout="inline"
            tone="onLight"
            density="topbarMobile"
          />
          {takingMeta ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 sm:gap-3">
              {takingMeta}
            </div>
          ) : null}
        </div>
      </header>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10 md:py-12">
          {children}
        </div>
      </main>
      {floating}
    </div>
  )
}

export function CandidateAssessmentTake({
  assignmentId,
}: CandidateAssessmentTakeProps) {
  const t = useTranslations("CandidatePortal.evaluations")
  const tDemo = useTranslations("PruebasPortal.candidate")
  const tTake = useTranslations("AssessmentTake")
  const locale = useLocale()
  const router = useRouter()
  const detailHref = `${LIST_HREF}/${assignmentId}`

  const handleReturnClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, href: string) => {
      if (isModifiedOrNonPrimaryClick(event)) return
      event.preventDefault()
      returnToOpener(href, (path) => {
        router.push(path)
      })
    },
    [router],
  )

  const [payload, setPayload] = useState<CandidateAssessmentTakePayload | null>(
    null,
  )
  const [session, setSession] = useState<CandidateAssessmentSession | null>(
    null,
  )
  const [phase, setPhase] = useState<Phase>("welcome")
  const [gate, setGate] = useState<GateKind | null>(null)
  const [loading, setLoading] = useState(true)
  const [isBusy, setIsBusy] = useState(false)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [questionIndex, setQuestionIndex] = useState(0)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const submitting = useRef(false)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)
  const [remainingMs, setRemainingMs] = useState<number | null>(null)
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
  const startedRef = useRef<{ session: CandidateAssessmentSession; at: number } | null>(null)
  const snapshotNowRef = useRef<() => Promise<unknown>>(async () => null)

  const load = useCallback(async () => {
    setLoading(true)
    setSaveError(null)
    try {
      const data = await getMyAssessmentTake(assignmentId)
      setPayload(data)
      setSession(data.session)
      setAnswers(answersMapFromSession(data.session))

      // T2799: con permiso de RRHH para retomar, el intento cortado por tiempo no es una pantalla final.
      if (data.assignment.canResume) {
        setPhase("welcome")
        setGate(null)
        return
      }

      if (!canStartOrContinue(data.assignment.status)) {
        setGate(data.assignment.status as GateKind)
        setPhase("gate")
        return
      }

      if (data.session?.status === "in_progress") {
        const left = serverRemainingMs(data.session)
        if (left <= 0) {
          setGate("time_up")
          setPhase("gate")
          return
        }
        setRemainingMs(left)
        setPhase("welcome")
        setGate(null)
        return
      }

      setPhase("welcome")
      setGate(null)
    } catch (error) {
      setPayload(null)
      setGate(toGateKind(getCandidateAssessmentErrorCode(error)))
      setPhase("gate")
    } finally {
      setLoading(false)
    }
  }, [assignmentId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (phase !== "taking" || remainingMs == null) return
    if (remainingMs <= 0) {
      setGate("time_up")
      setPhase("gate")
      return
    }
    const id = window.setInterval(() => {
      setRemainingMs((prev) => {
        if (prev == null) return prev
        const next = prev - 1000
        if (next <= 0) {
          setGate("time_up")
          setPhase("gate")
          return 0
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [phase, remainingMs])

  const questions = payload?.questions ?? []
  const currentQuestion = questions[questionIndex]
  const isLastQuestion = questionIndex >= questions.length - 1
  // Respuestas confirmadas por el servidor (T2851 CA-5/CA-7).
  const confirmed = answersMapFromSession(session)
  // T2799: preguntas respondidas antes de la interrupción; solo lectura.
  const lockedIds = lockedQuestionIds(session)
  const lockedIdsRef = useRef(lockedIds)
  lockedIdsRef.current = lockedIds
  const unansweredSummary = useUnansweredSummary(questions, confirmed)

  // Refs para el autoguardado: siempre la sesión y lo confirmado actuales.
  const sessionRef = useRef(session)
  sessionRef.current = session
  const confirmedRef = useRef(confirmed)
  confirmedRef.current = confirmed
  // La toma se cerró (gate): ninguna navegación posterior debe sobrescribirlo.
  const closed = useRef(false)
  const closeWithGate = useCallback((kind: GateKind) => {
    closed.current = true
    setGate(kind)
    setPhase("gate")
  }, [])
  // Pregunta cuya respuesta rechazó el servidor (T2853 CA-8); el aviso vive con ella.
  const [rejectedId, setRejectedId] = useState<string | null>(null)

  // T2853: el portal guarda en lote solo lo pendiente (D-4, CA-5).
  const autosave = useAutosave({
    enabled: phase === "taking",
    save: async (pending: AutosavePending[]) => {
      const active = sessionRef.current
      if (!active) return []
      const rows = pending
        .filter((item) => !lockedIdsRef.current.has(item.id))
        .map((item) => ({ questionId: item.id, value: item.value }))
      if (rows.length === 0) return pending.map((item) => item.id)
      try {
        setSession(await saveMyAssessmentSessionAnswers(active.id, rows))
        return pending.map((item) => item.id)
      } catch (error) {
        // Un lote con una respuesta inválida se rechaza entero: se prueba de a una (CA-8).
        if (getCandidateAssessmentErrorCode(error) !== "validation" || rows.length < 2) throw error
        const rejected: string[] = []
        const done: string[] = []
        for (const row of rows) {
          try {
            setSession(await saveMyAssessmentSessionAnswers(active.id, [row]))
            done.push(row.questionId)
          } catch (single) {
            if (getCandidateAssessmentErrorCode(single) !== "validation") throw single
            rejected.push(row.questionId)
          }
        }
        throw Object.assign(error as object, { rejectedIds: rejected, confirmedIds: done })
      }
    },
    onBusinessError: (error, pending) => {
      const code = getCandidateAssessmentErrorCode(error)
      if (code === "webcam_snapshot_required") {
        // La respuesta no se pierde: se sube una foto y la cola reintenta sola.
        void snapshotNowRef.current()
        return "keep"
      }
      if (code === "answer_locked") {
        // T2799: se restaura la respuesta bloqueada sin mostrarla como error de guardado.
        const ids = pending.map((item) => item.id)
        setAnswers((prev) => {
          const next = { ...prev }
          for (const id of ids) next[id] = confirmedRef.current[id]
          return next
        })
        return { reject: ids }
      }
      if (code === "validation") {
        const ids =
          (error as { rejectedIds?: string[] }).rejectedIds ?? pending.map((item) => item.id)
        setAnswers((prev) => {
          const next = { ...prev }
          for (const id of ids) next[id] = confirmedRef.current[id]
          return next
        })
        setRejectedId(ids[0] ?? null)
        const confirmedIds = (error as { confirmedIds?: string[] }).confirmedIds ?? []
        return { reject: [...ids, ...confirmedIds] }
      }
      closeWithGate(toGateKind(code))
      return "close"
    },
  })

  // T2853 CA-10: vaciar la cola antes de que el servidor cierre el intento.
  const deadlineFlushed = useRef(false)
  useEffect(() => {
    if (phase !== "taking" || remainingMs == null) return
    if (remainingMs > 0 && remainingMs <= AUTOSAVE_DEADLINE_FLUSH_MS && !deadlineFlushed.current) {
      deadlineFlushed.current = true
      void autosave.flush()
    }
  }, [phase, remainingMs, autosave])

  // T2853 CA-11: pendientes en la cola o un guardado en curso.
  useBeforeUnloadGuard(phase === "taking" && (autosave.pendingCount > 0 || autosave.status === "saving"))
  useFocusPrompt(currentQuestion?.id, phase === "taking")
  // T2799: señales de integridad; el candidato no ve nada de esto.
  const integrity = useIntegrityTracking({
    enabled: phase === "taking" && session != null,
    endpoint: candidateIntegrityEndpoint(assignmentId),
    assignmentId,
    currentQuestionId: isConfirmOpen ? null : (currentQuestion?.id ?? null),
    isTechnical: payload?.assignment.assessmentKind === "technical",
  })
  const webcamSettings = webcamOff ? null : (payload?.webcam ?? null)
  const webcam = useWebcam({
    settings: webcamSettings,
    endpoint: candidateWebcamEndpoint(assignmentId),
    active: phase === "taking",
    currentQuestionId: isConfirmOpen ? null : (currentQuestion?.id ?? null),
    pushSignal: integrity.push,
    onAttemptClosed: () => closeWithGate("time_up"),
    onDisabled: () => setWebcamOff(true),
  })
  snapshotNowRef.current = webcam.takeSnapshotNow
  const stopWebcam = webcam.stop
  // Al enviar, agotarse el tiempo o cerrarse la toma, la cámara se apaga.
  useEffect(() => {
    if (phase === "done" || phase === "gate") stopWebcam()
  }, [phase, stopWebcam])

  /** El servidor pidió el consentimiento (409): se recarga el payload y se vuelve a la pantalla. */
  const handleConsentRequired = async () => {
    startedRef.current = null
    consentAcceptedRef.current = false
    setConsentAccepted(false)
    setConsentRound((round) => round + 1)
    setWebcamAccepted(false)
    const previousVersion = payload?.consent?.textVersion
    try {
      const fresh = await getMyAssessmentTake(assignmentId)
      setPayload(fresh)
      setConsentNotice(fresh.consent?.textVersion !== previousVersion ? "changed" : "required")
      setPhase("consent")
    } catch (error) {
      setGate(toGateKind(getCandidateAssessmentErrorCode(error)))
      setPhase("gate")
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
    if (!payload) return
    const isResumeGrant = payload.assignment.canResume === true
    // Con webcam, retomar también exige consentimiento: siempre se pasa por `start`.
    if (!webcamSettings && !isResumeGrant && session && session.status === "in_progress") {
      setQuestionIndex(firstUnansweredIndex(questions, confirmed))
      setPhase("taking")
      setRemainingMs(Math.max(0, remainingMs ?? serverRemainingMs(session)))
      return
    }
    setIsBusy(true)
    setConsentChanged(false)
    try {
      if (!startedRef.current) {
        const consent = withCamera && webcamSettings ? buildWebcamConsent(webcamSettings) : null
        const generalConsent =
          consentAcceptedRef.current && payload.consent && isConsentRequired(payload.consent)
            ? buildConsent(payload.consent)
            : null
        const fresh = await startOrResumeMyAssessmentSession(assignmentId, consent, generalConsent)
        startedRef.current = { session: fresh, at: Date.now() }
        setSession(fresh)
      }
      const created = startedRef.current.session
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
      const createdAnswers = answersMapFromSession(created)
      setAnswers(createdAnswers)
      // Con una reanudación, las respondidas (bloqueadas) cuentan y se saltan.
      setQuestionIndex(firstUnansweredIndex(questions, createdAnswers))
      if (isResumeGrant) {
        setPayload((prev) =>
          prev ? { ...prev, assignment: { ...prev.assignment, canResume: false } } : prev,
        )
      }
      setPhase("taking")
      // Lo que tardó la primera foto ya corrió en el reloj del servidor.
      const elapsed = startedRef.current ? Date.now() - startedRef.current.at : 0
      setRemainingMs(Math.max(0, serverRemainingMs(created) - elapsed))
    } catch (error) {
      if (isConsentRequiredError(error)) {
        await handleConsentRequired()
        return
      }
      if (getCandidateAssessmentErrorCode(error) === "webcam_consent_required") {
        // El aviso cambió: se recarga el payload y se pide aceptar de nuevo.
        startedRef.current = null
        setWebcamAccepted(false)
        await load()
        setConsentChanged(true)
        return
      }
      setGate(toGateKind(getCandidateAssessmentErrorCode(error)))
      setPhase("gate")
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
    if (!currentQuestion || !session) return false
    setSaveError(null)
    setNotice(null)
    const value = answers[currentQuestion.id]
    const savedValue = confirmed[currentQuestion.id]
    if (
      !isCandidateSafeAnswerComplete(currentQuestion, value) &&
      value !== undefined &&
      isCandidateSafeAnswerComplete(currentQuestion, savedValue)
    ) {
      setAnswers((prev) => ({ ...prev, [currentQuestion.id]: savedValue }))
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

  const handleNext = async () => {
    if (!(await leaveCurrent())) return
    if (isLastQuestion) {
      setIsConfirmOpen(true)
      return
    }
    setQuestionIndex((index) => index + 1)
  }

  const handlePrev = async () => {
    if (!(await leaveCurrent())) return
    setQuestionIndex((index) => Math.max(0, index - 1))
  }

  const handleConfirmSubmit = async () => {
    if (!session) {
      setIsConfirmOpen(false)
      return
    }
    if (submitting.current) return
    submitting.current = true
    setIsBusy(true)
    try {
      // T2853 CA-9: nada se envía mientras quede algo sin confirmar.
      if (!(await autosave.flush())) {
        setIsConfirmOpen(false)
        if (!closed.current) setSaveError(tTake("autosave.submitBlocked"))
        return
      }
      await integrity.flush()
      try {
        await submitMyAssessmentSession(session.id)
      } catch (error) {
        // Sin ninguna foto guardada el servidor no deja enviar: se sube una y se reintenta una vez.
        if (getCandidateAssessmentErrorCode(error) !== "webcam_snapshot_required") throw error
        const receipt = await webcam.takeSnapshotNow()
        if (!(receipt as { accepted?: boolean } | null)?.accepted) throw error
        await submitMyAssessmentSession(session.id)
      }
      setIsConfirmOpen(false)
      setPhase("done")
    } catch (error) {
      const code = getCandidateAssessmentErrorCode(error)
      if (code === "unanswered_required") {
        // T2851 CA-6: prueba psicométrica incompleta: a la primera sin responder.
        setQuestionIndex(firstUnansweredIndex(questions, confirmed))
        setSaveError(tTake("unansweredRequired"))
      } else if (
        code === "time_up" ||
        code === "session_closed" ||
        code === "application_closed"
      ) {
        setGate(toGateKind(code))
        setPhase("gate")
      } else {
        setSaveError(t("taking.submitFailed"))
      }
      setIsConfirmOpen(false)
    } finally {
      submitting.current = false
      setIsBusy(false)
    }
  }

  if (loading) {
    return (
      <AssessmentExamChrome>
        <p className="font-sans text-sm text-muted-foreground">{t("loading")}</p>
      </AssessmentExamChrome>
    )
  }

  if (phase === "gate" && gate) {
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-6"
          data-testid={`candidate-assessment-gate-${gate}`}
        >
          <EmptyState
            title={t(`gateTitle.${gate}`)}
            description={t(`gate.${gateDescriptionKey(gate)}`)}
          />
          <Link
            href={gate === "not_found" ? LIST_HREF : detailHref}
            className={LINK_PRIMARY}
            onClick={(event) =>
              handleReturnClick(
                event,
                gate === "not_found" ? LIST_HREF : detailHref,
              )
            }
          >
            {gate === "not_found" ? t("backToList") : t("backToDetail")}
          </Link>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "done") {
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-6"
          data-testid="candidate-assessment-done"
        >
          <EmptyState
            title={t("done.title")}
            description={t("done.description")}
          />
          <Link
            href={detailHref}
            className={LINK_PRIMARY}
            onClick={(event) => handleReturnClick(event, detailHref)}
          >
            {t("backToDetail")}
          </Link>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "consent" && payload?.consent) {
    return (
      <AssessmentExamChrome>
        <ConsentScreen
          key={consentRound}
          textVersion={payload.consent.textVersion}
          isPsychometric={payload.assignment.assessmentKind === "psychometric"}
          durationMinutes={payload.assignment.durationMinutes}
          hasWebcam={webcamSettings != null}
          notice={consentNotice}
          isBusy={isBusy}
          onAccept={handleAcceptConsent}
        />
      </AssessmentExamChrome>
    )
  }

  if (phase === "welcome" && payload) {
    const needsConsent = isConsentRequired(payload.consent) && !consentAccepted
    return (
      <AssessmentExamChrome>
        <div
          className="flex flex-col gap-8"
          data-testid="candidate-assessment-welcome"
        >
          <header className="flex flex-col gap-3 text-center sm:text-left">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
              {payload.assignment.testTitle}
            </h1>
            <p className="font-sans text-base text-muted-foreground">
              {tDemo("welcome.vacancy", {
                title: payload.assignment.vacancyTitle,
              })}
            </p>
          </header>

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tDemo("welcome.duration")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {tDemo("welcome.durationValue", {
                  minutes: formatDurationMinutes(
                    payload.assignment.durationMinutes,
                  ),
                })}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tDemo("welcome.expires")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {formatMockDate(payload.assignment.expiresAt, locale)}
              </dd>
            </div>
            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <dt className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("fields.questions")}
              </dt>
              <dd className="mt-2 font-display text-lg font-semibold text-foreground">
                {t("questionCount", { count: payload.questions.length })}
              </dd>
            </div>
          </dl>

          <TakeSectionList questions={questions} />

          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h2 className="mb-3 font-display text-lg font-semibold text-foreground">
              {tDemo("welcome.instructions")}
            </h2>
            <p className="font-sans text-sm leading-6 text-foreground whitespace-pre-wrap md:text-base">
              {payload.assignment.instructions}
            </p>
          </section>

          {payload.assignment.canResume ? (
            <p
              role="status"
              className="rounded-2xl border border-orange-300 bg-orange-50 px-5 py-4 font-sans text-sm leading-6 text-orange-950"
            >
              {tTake("resume.notice")}
            </p>
          ) : null}

          {payload.assignment.assessmentKind === "technical" ? (
            <p
              data-testid="integrity-notice"
              className="rounded-2xl border border-border bg-muted/40 px-5 py-4 font-sans text-sm leading-6 text-foreground"
            >
              {tTake("integrityNotice")}
            </p>
          ) : null}

          <p className="rounded-2xl border border-vo-purple/30 bg-vo-purple/10 px-5 py-4 font-sans text-sm leading-6 text-foreground">
            {t("privacy")}
          </p>

          {questions.length === 0 ? (
            <p className="rounded-2xl border border-border bg-muted/40 px-5 py-4 font-sans text-sm text-foreground">
              {tTake("noQuestions")}
            </p>
          ) : null}

          {questions.length > 0 && needsConsent ? (
            <Button
              onClick={() => setPhase("consent")}
              className="min-h-11 w-full sm:w-auto"
              data-testid="assessment-consent-continue"
            >
              {tTake("consent.continue")}
            </Button>
          ) : null}

          {questions.length > 0 && webcamSettings && !needsConsent ? (
            <WebcamConsentPanel
              settings={webcamSettings}
              controls={webcam}
              accepted={webcamAccepted}
              onAcceptedChange={setWebcamAccepted}
              isResume={session?.status === "in_progress" && !payload.assignment.canResume}
              isPreparing={isPreparing}
              firstPhotoIssue={firstPhotoIssue}
              consentChanged={consentChanged}
              isBusy={isBusy}
              onStart={() => void handleStart(true)}
              onStartWithoutCamera={() => void handleStart(false)}
            />
          ) : null}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {questions.length > 0 && !webcamSettings && !needsConsent ? (
              <Button
                onClick={() => void handleStart()}
                loading={isBusy}
                className="min-h-11 w-full sm:w-auto"
                data-testid="candidate-assessment-start"
              >
                {payload.assignment.canResume
                  ? tTake("resume.button")
                  : session
                    ? tDemo("welcome.resume")
                    : tDemo("welcome.start")}
              </Button>
            ) : null}
            <Link
              href={detailHref}
              className={LINK_TEXT}
              onClick={(event) => handleReturnClick(event, detailHref)}
            >
              {t("backToDetail")}
            </Link>
          </div>
        </div>
      </AssessmentExamChrome>
    )
  }

  if (phase === "taking" && payload) {
    const questionError =
      saveError ??
      (currentQuestion && rejectedId === currentQuestion.id ? tTake("autosave.answerRejected") : null)
    const webcamFloating = webcamSettings ? (
      <>
        {webcam.cameraStatus === "ready" && !webcam.isLost ? <WebcamCornerPreview controls={webcam} /> : null}
        {webcam.isLost || webcam.isCovered ? <WebcamLostOverlay controls={webcam} /> : null}
      </>
    ) : null
    return (
      <AssessmentExamChrome
        floating={webcamFloating}
        takingMeta={
          <>
            {remainingMs != null ? (
              <p className="inline-flex min-h-11 items-center rounded-md border border-border bg-background px-3 font-sans text-sm font-medium text-foreground tabular-nums sm:px-4">
                {tDemo("taking.timer", {
                  time: formatRemaining(remainingMs),
                })}
              </p>
            ) : null}
            <TimerAnnouncer remainingMs={remainingMs} />
            <AutosaveIndicator
              status={autosave.status}
              pendingCount={autosave.pendingCount}
              onRetry={autosave.retry}
            />
          </>
        }
      >
        <div
          className="flex flex-col gap-6"
          data-testid="candidate-assessment-taking"
        >
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-2xl font-semibold text-foreground">
              {payload.assignment.testTitle}
            </h1>
            <TakeProgressHeader
              questions={questions}
              index={questionIndex}
              confirmed={confirmed}
            />
          </div>

          {currentQuestion ? (
            <CandidateQuestionForm
              question={currentQuestion}
              value={answers[currentQuestion.id]}
              onChange={(value) => {
                setNotice(null)
                if (rejectedId === currentQuestion.id) setRejectedId(null)
                setAnswers((prev) => ({
                  ...prev,
                  [currentQuestion.id]: value,
                }))
                // T2853 CA-1: solo una respuesta completa entra en la cola; una incompleta la saca.
                const saved = confirmed[currentQuestion.id]
                autosave.markChanged(
                  currentQuestion.id,
                  isCandidateSafeAnswerComplete(currentQuestion, value) ? value : saved,
                  saved,
                )
              }}
              disabled={isBusy || lockedIds.has(currentQuestion.id)}
              describedBy={questionError ? TAKE_ERROR_ID : undefined}
            />
          ) : null}
          {currentQuestion && lockedIds.has(currentQuestion.id) ? (
            <p className="inline-flex items-center gap-1.5 font-sans text-sm text-muted-foreground">
              <Lock className="size-3.5" aria-hidden />
              {tTake("locked")}
            </p>
          ) : null}

          {questionError ? (
            <p id={TAKE_ERROR_ID} className="font-sans text-sm text-destructive" role="alert">
              {questionError}
            </p>
          ) : null}
          {notice ? (
            <p className="font-sans text-sm text-muted-foreground">{notice}</p>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              onClick={() => void handlePrev()}
              disabled={questionIndex === 0 || isBusy}
              className="min-h-11"
            >
              {tDemo("taking.prev")}
            </Button>
            <Button
              onClick={() => void handleNext()}
              loading={isBusy}
              className="min-h-11"
            >
              {isLastQuestion
                ? tDemo("taking.submit")
                : tDemo("taking.next")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setPhase("welcome")}
              disabled={isBusy}
              className="min-h-11"
            >
              {tDemo("actions.back")}
            </Button>
          </div>

          <ConfirmDialog
            isOpen={isConfirmOpen}
            onClose={() => setIsConfirmOpen(false)}
            title={t("confirm.title")}
            description={t("confirm.description")}
            confirmLabel={t("confirm.submit")}
            cancelLabel={t("confirm.cancel")}
            onConfirm={() => void handleConfirmSubmit()}
            isConfirmLoading={isBusy}
          >
            <p className="mt-3 font-sans text-sm font-medium text-foreground">
              {unansweredSummary}
            </p>
          </ConfirmDialog>
        </div>
      </AssessmentExamChrome>
    )
  }

  return (
    <AssessmentExamChrome>
      <p className="font-sans text-sm text-muted-foreground">{t("loading")}</p>
    </AssessmentExamChrome>
  )
}
