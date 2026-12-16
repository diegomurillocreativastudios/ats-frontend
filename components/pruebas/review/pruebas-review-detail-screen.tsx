"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"

import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { AiSuggestionBlock } from "@/components/pruebas/review/ai-suggestion-block"
import { PruebasReviewDetailSkeleton } from "@/components/pruebas/review/pruebas-review-detail-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  REVIEW_COMMENT_MAX_LENGTH,
  completeReview,
  getReview,
  getReviewApiStatus,
  getReviewMissingAnswerIds,
  lockReview,
  reopenReview,
  resolveReviewErrorMessage,
  saveReviewDraft,
  unlockReview,
  type ReviewAnswerInput,
  type ReviewDetail,
} from "@/lib/api/recruiter-assessments-reviews"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-foreground/30 bg-background px-3 shadow-sm hover:border-foreground/50 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const TEXTAREA_CLASS =
  "min-h-24 w-full rounded-md border border-foreground/30 bg-background px-3 shadow-sm hover:border-foreground/50 py-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const SECONDARY_BUTTON_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

/** Visible outline + tint so it reads as a button next to the solid primary one. */
const OUTLINE_BUTTON_CLASS =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 font-sans text-sm font-semibold text-emerald-900 shadow-sm transition-colors hover:bg-vo-purple/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const BACK_BUTTON_CLASS =
  "inline-flex min-h-11 w-fit items-center justify-center gap-2 rounded-md border border-foreground/25 bg-background px-4 font-sans text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const ENTER_CLASS = "animate-slide-up motion-reduce:animate-none"

function enterDelay(index: number): { animationDelay: string } {
  return { animationDelay: `${Math.min(index, 8) * 60}ms` }
}

interface AnswerDraft {
  pointsRaw: string
  comment: string
  checked: boolean
}

type DraftMap = Record<string, AnswerDraft>
type PointsError = "invalid"

function draftsFromDetail(detail: ReviewDetail): DraftMap {
  const next: DraftMap = {}
  for (const answer of detail.answers) {
    next[answer.answerId] = {
      pointsRaw: answer.points != null ? String(answer.points) : "",
      comment: answer.comment ?? "",
      checked: answer.checked,
    }
  }
  return next
}

/** Empty string means "no points" (null). Otherwise a finite number in [0, max]. */
function parsePoints(
  raw: string,
  max: number | null,
): { ok: true; value: number | null } | { ok: false } {
  const trimmed = raw.trim()
  if (trimmed === "") return { ok: true, value: null }
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0) return { ok: false }
  if (max != null && value > max) return { ok: false }
  return { ok: true, value }
}

export function PruebasReviewDetailScreen() {
  const t = useTranslations("PruebasPortal.review")
  const locale = useLocale()
  const params = useParams<{ sessionId: string }>()
  const router = useRouter()
  const sessionId = params.sessionId

  const [detail, setDetail] = useState<ReviewDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [lockMessage, setLockMessage] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<DraftMap>({})
  const [pointsErrors, setPointsErrors] = useState<Record<string, PointsError>>(
    {},
  )
  const [missingIds, setMissingIds] = useState<string[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [isFinishing, setIsFinishing] = useState(false)
  const [isReopening, setIsReopening] = useState(false)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success" as "success" | "error",
    message: "",
  })
  const holdsLock = useRef(false)

  const showToast = useCallback(
    (variant: "success" | "error", message: string) => {
      setSnackbar({ open: true, variant, message })
    },
    [],
  )

  const applyDetail = useCallback((next: ReviewDetail) => {
    setDetail(next)
    setDrafts(draftsFromDetail(next))
    setPointsErrors({})
    setMissingIds([])
  }, [])

  /** GET detail, then take the lock unless the attempt is already finalized. */
  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    setNotFound(false)
    setLockMessage(null)
    holdsLock.current = false
    try {
      const next = await getReview(sessionId)
      applyDetail(next)
      if (next.status === "pending") {
        try {
          await lockReview(sessionId)
          holdsLock.current = true
        } catch (error) {
          if (getReviewApiStatus(error) === 409) {
            setLockMessage(resolveReviewErrorMessage(error, t("errors.generic")))
          } else {
            throw error
          }
        }
      }
    } catch (error) {
      setDetail(null)
      if (getReviewApiStatus(error) === 404) {
        setNotFound(true)
      } else {
        setLoadError(resolveReviewErrorMessage(error, t("errors.generic")))
      }
    } finally {
      setIsLoading(false)
    }
  }, [sessionId, applyDetail, t])

  useEffect(() => {
    void load()
  }, [load])

  const releaseLock = useCallback(async () => {
    if (!holdsLock.current) return
    holdsLock.current = false
    try {
      await unlockReview(sessionId)
    } catch {
      // The lock expires on its own after 2 h without activity.
    }
  }, [sessionId])

  // Leaving the screen by any other route also frees the lock.
  useEffect(() => {
    return () => {
      void releaseLock()
    }
  }, [releaseLock])

  const isFinalized = detail?.status === "finalized"
  const isReadOnly = isFinalized || lockMessage != null
  const isPsychometric = detail?.isPsychometric ?? false
  const busy = isSaving || isFinishing || isReopening

  const gradedCount = useMemo(() => {
    if (!detail) return 0
    if (isReadOnly) return detail.gradedCount
    return detail.answers.filter((answer) => {
      const draft = drafts[answer.answerId]
      if (!draft) return false
      if (isPsychometric) return draft.checked
      // T2855: una respuesta aceptada por la IA ya cuenta como calificada hasta que se ponga nota manual.
      return draft.pointsRaw.trim() !== "" || answer.aiSuggestion?.status === "accepted"
    }).length
  }, [detail, drafts, isReadOnly, isPsychometric])

  const openCount = detail?.openCount ?? 0
  const remaining = Math.max(0, openCount - gradedCount)

  /** Validates the screen and builds the PUT /draft body (every answer, full state). */
  const buildDraftBody = (): ReviewAnswerInput[] | null => {
    if (!detail) return null
    const errors: Record<string, PointsError> = {}
    const body: ReviewAnswerInput[] = []
    for (const answer of detail.answers) {
      const draft = drafts[answer.answerId]
      if (!draft) continue
      if (isPsychometric) {
        body.push({ answerId: answer.answerId, checked: draft.checked })
        continue
      }
      const parsed = parsePoints(draft.pointsRaw, answer.maxPoints)
      if (parsed.ok === false || draft.comment.length > REVIEW_COMMENT_MAX_LENGTH) {
        errors[answer.answerId] = "invalid"
        continue
      }
      body.push({
        answerId: answer.answerId,
        points: parsed.value,
        comment: draft.comment.trim() === "" ? null : draft.comment,
      })
    }
    setPointsErrors(errors)
    return Object.keys(errors).length > 0 ? null : body
  }

  const handleSave = async () => {
    const body = buildDraftBody()
    if (!body) {
      showToast("error", t("toasts.validationFailed"))
      return
    }
    setIsSaving(true)
    try {
      applyDetail(await saveReviewDraft(sessionId, body))
      showToast("success", t("toasts.saved"))
    } catch (error) {
      showToast("error", resolveReviewErrorMessage(error, t("errors.generic")))
    } finally {
      setIsSaving(false)
    }
  }

  const handleFinishConfirm = async () => {
    const body = buildDraftBody()
    if (!body) {
      setConfirmFinish(false)
      showToast("error", t("toasts.validationFailed"))
      return
    }
    setIsFinishing(true)
    try {
      await saveReviewDraft(sessionId, body)
      await completeReview(sessionId)
      holdsLock.current = false
      showToast("success", t("toasts.finished"))
      setConfirmFinish(false)
      router.push(`${PRUEBAS_HOME_HREF}/revision`)
    } catch (error) {
      const ids = getReviewMissingAnswerIds(error)
      if (ids.length > 0) setMissingIds(ids)
      showToast("error", resolveReviewErrorMessage(error, t("errors.generic")))
      setConfirmFinish(false)
    } finally {
      setIsFinishing(false)
    }
  }

  const handleReopen = async () => {
    setIsReopening(true)
    try {
      await reopenReview(sessionId)
      showToast("success", t("toasts.reopened"))
      await load()
    } catch (error) {
      showToast("error", resolveReviewErrorMessage(error, t("errors.generic")))
    } finally {
      setIsReopening(false)
    }
  }

  const handleBackToQueue = async () => {
    await releaseLock()
    router.push(`${PRUEBAS_HOME_HREF}/revision`)
  }

  const updateDraft = (answerId: string, patch: Partial<AnswerDraft>) => {
    setDrafts((current) => ({
      ...current,
      [answerId]: {
        ...(current[answerId] ?? { pointsRaw: "", comment: "", checked: false }),
        ...patch,
      },
    }))
  }

  if (isLoading) {
    return <PruebasReviewDetailSkeleton />
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          title={t("detail.titleFallback")}
          description={t("description")}
        />
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError}
          action={
            <button
              type="button"
              onClick={() => void load()}
              className={SECONDARY_BUTTON_CLASS}
            >
              {t("states.retry")}
            </button>
          }
        />
      </div>
    )
  }

  if (notFound || !detail) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          title={t("detail.titleFallback")}
          description={t("description")}
        />
        <EmptyState
          title={t("states.notFoundTitle")}
          description={t("states.notFoundDescription")}
          action={
            <Link
              href={`${PRUEBAS_HOME_HREF}/revision`}
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-vo-purple/40 bg-vo-purple/10 px-4 font-sans text-sm font-medium text-emerald-900 hover:bg-vo-purple/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
              data-testid="review-back-queue"
            >
              {t("detail.backToQueue")}
            </Link>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      <div className={`flex flex-col gap-3 ${ENTER_CLASS}`}>
        <button
          type="button"
          className={BACK_BUTTON_CLASS}
          data-testid="review-back-queue"
          disabled={busy}
          onClick={() => void handleBackToQueue()}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("detail.backToQueue")}
        </button>
        <PortalPageHeader
          title={t("detail.title", { name: detail.candidateName })}
          description={t("detail.subtitle", {
            vacancy: detail.vacancyTitle,
            test: detail.assessmentTitle,
            version: detail.versionNumber,
          })}
        />
      </div>

      <div
        className={`flex flex-wrap items-center gap-3 ${ENTER_CLASS}`}
        style={enterDelay(1)}
      >
        {isFinalized ? (
          <button
            type="button"
            data-testid="review-reopen"
            className={OUTLINE_BUTTON_CLASS}
            disabled={busy}
            onClick={() => void handleReopen()}
          >
            {isReopening ? t("detail.reopening") : t("detail.reopen")}
          </button>
        ) : null}
        <p
          className="font-sans text-sm text-muted-foreground"
          data-testid="review-progress"
        >
          {t("detail.progress", { graded: gradedCount, open: openCount })}
        </p>
        {detail.lastSaved ? (
          <p
            className="font-sans text-sm text-muted-foreground"
            data-testid="review-last-saved"
          >
            {t("detail.lastSaved", {
              name: detail.lastSaved.userName,
              at: formatMockDate(detail.lastSaved.atUtc, locale),
            })}
          </p>
        ) : null}
      </div>

      {lockMessage ? (
        <p
          role="status"
          data-testid="review-lock-message"
          className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 font-sans text-sm text-amber-800"
        >
          {lockMessage}
        </p>
      ) : null}
      {isFinalized ? (
        <p
          role="status"
          data-testid="review-finalized-message"
          className="rounded-md border border-border bg-muted/40 px-3 py-2 font-sans text-sm text-foreground"
        >
          {t("detail.finalizedNotice")}
        </p>
      ) : null}

      {detail.instructions ? (
        <section
          className={`glass-card rounded-xl border border-border p-4 md:p-5 ${ENTER_CLASS}`}
          style={enterDelay(2)}
          aria-labelledby="review-instructions-heading"
        >
          <h2
            id="review-instructions-heading"
            className="font-display text-base font-semibold text-foreground"
          >
            {t("detail.instructions")}
          </h2>
          <p className="mt-2 whitespace-pre-wrap font-sans text-sm text-foreground">
            {detail.instructions}
          </p>
        </section>
      ) : null}

      <ol className="flex flex-col gap-4" data-testid="review-open-items">
        {detail.answers.map((answer, index) => {
          const draft = drafts[answer.answerId] ?? {
            pointsRaw: "",
            comment: "",
            checked: false,
          }
          const id = answer.answerId
          const pointsId = `review-points-${id}`
          const notesId = `review-notes-${id}`
          const checkId = `review-checked-${id}`
          const hasError = Boolean(pointsErrors[id])
          const isMissing = missingIds.includes(id)
          return (
            <li
              key={id}
              className={`glass-card flex flex-col gap-4 rounded-xl border p-4 md:p-5 ${ENTER_CLASS} ${
                isMissing ? "border-destructive" : "border-border"
              }`}
              style={enterDelay(index + 3)}
              data-testid="review-open-item"
              data-answer-id={id}
              data-missing={isMissing ? "true" : undefined}
            >
              <div>
                <p className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("detail.questionLabel", { index: index + 1 })}
                </p>
                <h3 className="mt-1 font-display text-lg font-semibold text-foreground">
                  {answer.prompt}
                </h3>
                {isMissing ? (
                  <p
                    className="mt-1 font-sans text-sm text-destructive"
                    role="alert"
                    data-testid={`review-missing-${id}`}
                  >
                    {t("detail.missing")}
                  </p>
                ) : null}
              </div>

              <div>
                <p className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("detail.answer")}
                </p>
                <p
                  className="mt-1 whitespace-pre-wrap font-sans text-sm text-foreground"
                  data-testid={`review-answer-${id}`}
                >
                  {answer.text ?? t("detail.noAnswer")}
                </p>
              </div>

              {answer.rubric ? (
                <div>
                  <p className="font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {t("detail.rubric")}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap font-sans text-sm text-foreground">
                    {answer.rubric}
                  </p>
                  {!isPsychometric && answer.maxPoints != null ? (
                    <p className="mt-1 font-sans text-xs text-muted-foreground">
                      {t("detail.maxPoints", { max: answer.maxPoints })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {!isPsychometric && answer.aiSuggestion ? (
                <AiSuggestionBlock
                  answerId={id}
                  suggestion={answer.aiSuggestion}
                  maxPoints={answer.maxPoints}
                  hasHumanPoints={draft.pointsRaw.trim() !== ""}
                  humanPointsRaw={draft.pointsRaw}
                  isReadOnly={isReadOnly}
                  onUse={(points) => updateDraft(id, { pointsRaw: String(points) })}
                />
              ) : null}

              {isPsychometric ? (
                <label
                  htmlFor={checkId}
                  className="flex min-h-11 items-center gap-2 font-sans text-sm font-medium text-foreground"
                >
                  <input
                    id={checkId}
                    type="checkbox"
                    data-testid={checkId}
                    className="h-5 w-5"
                    checked={draft.checked}
                    disabled={isReadOnly}
                    onChange={(event) =>
                      updateDraft(id, { checked: event.target.checked })
                    }
                  />
                  {t("detail.reviewed")}
                </label>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={pointsId}
                    className="font-sans text-sm font-medium text-foreground"
                  >
                    {t("detail.points")}
                  </label>
                  <input
                    id={pointsId}
                    type="number"
                    step="any"
                    min={0}
                    max={answer.maxPoints ?? undefined}
                    data-testid={pointsId}
                    className={CONTROL_CLASS}
                    value={draft.pointsRaw}
                    disabled={isReadOnly}
                    aria-invalid={hasError}
                    aria-describedby={
                      hasError ? `${pointsId}-error` : `${pointsId}-hint`
                    }
                    onChange={(event) =>
                      updateDraft(id, { pointsRaw: event.target.value })
                    }
                  />
                  <p
                    id={`${pointsId}-hint`}
                    className="font-sans text-xs text-muted-foreground"
                  >
                    {t("detail.pointsHint", { max: answer.maxPoints ?? 0 })}
                  </p>
                  {hasError ? (
                    <p
                      id={`${pointsId}-error`}
                      className="font-sans text-sm text-destructive"
                      role="alert"
                      data-testid={`review-points-error-${id}`}
                    >
                      {t("validation.pointsInvalid", {
                        max: answer.maxPoints ?? 0,
                      })}
                    </p>
                  ) : null}
                </div>
              )}

              {isPsychometric ? null : (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor={notesId}
                    className="font-sans text-sm font-medium text-foreground"
                  >
                    {t("detail.notes")}
                  </label>
                  <textarea
                    id={notesId}
                    data-testid={notesId}
                    className={TEXTAREA_CLASS}
                    value={draft.comment}
                    maxLength={REVIEW_COMMENT_MAX_LENGTH}
                    disabled={isReadOnly}
                    onChange={(event) =>
                      updateDraft(id, { comment: event.target.value })
                    }
                  />
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("detail.notesHint", { max: REVIEW_COMMENT_MAX_LENGTH })}
                  </p>
                </div>
              )}
            </li>
          )
        })}
      </ol>

      <div className={`flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center ${ENTER_CLASS}`}>
        <button
          type="button"
          data-testid="review-save"
          className={OUTLINE_BUTTON_CLASS}
          disabled={isReadOnly || busy}
          onClick={() => void handleSave()}
        >
          {isSaving ? t("detail.saving") : t("detail.save")}
        </button>
        <button
          type="button"
          data-testid="review-finish"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isReadOnly || busy || remaining > 0}
          onClick={() => {
            if (!buildDraftBody()) {
              showToast("error", t("toasts.validationFailed"))
              return
            }
            setConfirmFinish(true)
          }}
        >
          {t("detail.finish")}
        </button>
        {!isReadOnly && remaining > 0 ? (
          <p
            className="font-sans text-sm text-muted-foreground"
            data-testid="review-remaining"
          >
            {t("detail.remaining", { count: remaining })}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        isOpen={confirmFinish}
        onClose={() => setConfirmFinish(false)}
        title={t("confirm.finishTitle")}
        description={t("confirm.finishDescription", {
          name: detail.candidateName,
        })}
        confirmLabel={t("confirm.finishConfirm")}
        cancelLabel={t("confirm.dismiss")}
        onConfirm={() => void handleFinishConfirm()}
        isConfirmLoading={isFinishing}
      />

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </div>
  )
}
