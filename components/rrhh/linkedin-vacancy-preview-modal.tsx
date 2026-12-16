"use client"

import { useCallback, useEffect, useState } from "react"
import { AlertCircle, AlertTriangle, ExternalLink, Loader2, RefreshCw } from "lucide-react"
import { useTranslations } from "next-intl"
import Modal from "@/components/ui/Modal"
import {
  getLinkedInVacancySharePreview,
  publishVacancyOnLinkedIn,
  type LinkedInShareErrorCode,
  type LinkedInSharePreview,
  type PublishVacancyOnLinkedInOutcome,
} from "@/lib/api/linkedin-vacancy-share"

const LINKEDIN_BLUE = "#0A66C2"

export interface LinkedInVacancyPreviewModalProps {
  isOpen: boolean
  onClose: () => void
  vacancyId: string
  pendingRepublish: boolean
  onPendingRepublishChange: (pending: boolean) => void
  isPublishing: boolean
  onPublishingChange: (publishing: boolean) => void
  onOutcome?: (outcome: PublishVacancyOnLinkedInOutcome) => void
  navigate: (url: string) => void
}

function LinkedInBadgeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden
      focusable="false"
    >
      <rect width="24" height="24" rx="3" fill={LINKEDIN_BLUE} />
      <path
        fill="#fff"
        d="M7.119 20.452H3.555V9h3.564v11.452zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zM20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286z"
      />
    </svg>
  )
}

function formatLinkDisplayHost(publicUrl: string): string {
  if (!publicUrl) return ""
  try {
    const parsed = new URL(publicUrl)
    return parsed.hostname
  } catch {
    return publicUrl
  }
}

export function LinkedInVacancyPreviewModal({
  isOpen,
  onClose,
  vacancyId,
  pendingRepublish,
  onPendingRepublishChange,
  isPublishing,
  onPublishingChange,
  onOutcome,
  navigate,
}: LinkedInVacancyPreviewModalProps) {
  const t = useTranslations("RecruiterPortal.vacancies.detail")
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)
  const [preview, setPreview] = useState<LinkedInSharePreview | null>(null)
  const [previewErrorCode, setPreviewErrorCode] = useState<Exclude<
    LinkedInShareErrorCode,
    "already_published"
  > | null>(null)
  const [publishErrorCode, setPublishErrorCode] = useState<Exclude<
    LinkedInShareErrorCode,
    "already_published"
  > | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    if (!isOpen || !vacancyId) {
      return
    }

    let cancelled = false
    setIsLoadingPreview(true)
    setPreviewErrorCode(null)
    setPublishErrorCode(null)

    void getLinkedInVacancySharePreview(vacancyId).then((outcome) => {
      if (cancelled) return
      if (outcome.kind === "ready") {
        setPreview(outcome.preview)
        setPreviewErrorCode(null)
      } else {
        setPreview(null)
        setPreviewErrorCode(outcome.code)
      }
      setIsLoadingPreview(false)
    })

    return () => {
      cancelled = true
    }
  }, [isOpen, vacancyId, retryCount])

  const handleClose = useCallback(() => {
    if (isPublishing) return
    setPublishErrorCode(null)
    onClose()
  }, [isPublishing, onClose])

  const handleRetryPreview = useCallback(() => {
    setRetryCount((count) => count + 1)
  }, [])

  const handleConfirmPublish = useCallback(async () => {
    if (isPublishing || !vacancyId || !preview || !preview.publishable) return

    setPublishErrorCode(null)
    onPublishingChange(true)
    try {
      const outcome = await publishVacancyOnLinkedIn(vacancyId, {
        republish: pendingRepublish,
      })

      if (outcome.kind === "authorization_required") {
        onPendingRepublishChange(false)
        onOutcome?.(outcome)
        navigate(outcome.authorizeUrl)
        return
      }

      if (outcome.kind === "already_published") {
        onPendingRepublishChange(true)
        onOutcome?.(outcome)
        return
      }

      if (outcome.kind === "published") {
        onPendingRepublishChange(false)
        onOutcome?.(outcome)
        onClose()
        return
      }

      onPendingRepublishChange(false)
      setPublishErrorCode(outcome.code)
      onOutcome?.(outcome)
    } finally {
      onPublishingChange(false)
    }
  }, [
    isPublishing,
    vacancyId,
    preview,
    pendingRepublish,
    onPublishingChange,
    onPendingRepublishChange,
    onOutcome,
    navigate,
    onClose,
  ])

  const canConfirm =
    !isLoadingPreview &&
    preview !== null &&
    preview.publishable &&
    !isPublishing

  const confirmLabel = isPublishing
    ? t("linkedInPreview.publishing")
    : pendingRepublish
      ? t("linkedInPreview.confirmRepublish")
      : t("linkedInPreview.confirmPublish")

  const linkHost = preview ? formatLinkDisplayHost(preview.publicUrl) : ""

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("linkedInPreview.title")}
      description={t("linkedInPreview.description")}
      size="lg"
      closeOnOverlayClick={!isPublishing}
      closeOnEscape={!isPublishing}
      footer={
        <>
          <button
            type="button"
            onClick={handleClose}
            disabled={isPublishing}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("linkedInPreview.cancel")}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmPublish()}
            disabled={!canConfirm}
            aria-busy={isPublishing || undefined}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPublishing ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <LinkedInBadgeIcon className="h-4 w-4 shrink-0" />
            )}
            {confirmLabel}
          </button>
        </>
      }
    >
      {isLoadingPreview ? (
        <div
          className="space-y-4 py-2"
          role="status"
          aria-live="polite"
          aria-label={t("linkedInPreview.loading")}
        >
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden />
            <span>{t("linkedInPreview.loading")}</span>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 space-y-3 animate-pulse">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-muted" />
              <div className="space-y-1.5 flex-1">
                <div className="h-3.5 w-36 rounded bg-muted" />
                <div className="h-3 w-24 rounded bg-muted" />
              </div>
            </div>
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-full rounded bg-muted" />
              <div className="h-3.5 w-11/12 rounded bg-muted" />
              <div className="h-3.5 w-4/5 rounded bg-muted" />
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
              <div className="h-4 w-2/3 rounded bg-muted" />
              <div className="h-3 w-full rounded bg-muted" />
              <div className="h-3 w-1/3 rounded bg-muted" />
            </div>
          </div>
        </div>
      ) : previewErrorCode ? (
        <div
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-3"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
              aria-hidden
            />
            <div className="space-y-1">
              <p className="font-sans text-sm font-medium text-foreground">
                {t("linkedInPreview.previewErrorTitle")}
              </p>
              <p className="font-sans text-sm text-muted-foreground">
                {t(`toasts.linkedInErrors.${previewErrorCode}`)}
              </p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={handleRetryPreview}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              {t("linkedInPreview.retry")}
            </button>
          </div>
        </div>
      ) : preview ? (
        <div className="space-y-4">
          {!preview.publishable ? (
            <div
              className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5"
              role="alert"
            >
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden
              />
              <div className="space-y-0.5">
                <p className="font-sans text-sm font-medium text-foreground">
                  {t("linkedInPreview.notPublishableTitle")}
                </p>
                <p className="font-sans text-sm text-muted-foreground">
                  {preview.blockReason ??
                    t("linkedInPreview.unpublishableFallback")}
                </p>
              </div>
            </div>
          ) : null}

          {pendingRepublish ? (
            <div
              className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5"
              role="alert"
            >
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden
              />
              <p className="font-sans text-sm text-foreground">
                {t("toasts.linkedInErrors.already_published")}
              </p>
            </div>
          ) : null}

          {publishErrorCode ? (
            <div
              className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3.5"
              role="alert"
            >
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
                aria-hidden
              />
              <p className="font-sans text-sm text-foreground">
                {t(`toasts.linkedInErrors.${publishErrorCode}`)}
              </p>
            </div>
          ) : null}

          <article
            aria-label={t("linkedInPreview.postCardAria")}
            className="rounded-xl border border-border bg-card shadow-sm overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <LinkedInBadgeIcon className="h-6 w-6 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate font-sans text-sm font-semibold text-foreground">
                    {t("linkedInPreview.postHeaderLabel")}
                  </p>
                  <p className="truncate font-sans text-xs text-muted-foreground">
                    {t("linkedInPreview.readOnlyHint")}
                  </p>
                </div>
              </div>
              <span className="shrink-0 font-sans text-xs tabular-nums text-muted-foreground">
                {t("linkedInPreview.characterCount", {
                  count: preview.characterCount,
                  max: preview.maxCommentaryLength,
                })}
              </span>
            </div>

            <div className="px-4 py-3.5">
              <p className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground">
                {preview.commentary}
              </p>
            </div>

            {preview.articleTitle ||
            preview.articleDescription ||
            preview.publicUrl ? (
              <div className="mx-4 mb-4 rounded-lg border border-border bg-muted/40 p-3 space-y-1">
                {preview.articleTitle ? (
                  <p className="font-sans text-sm font-semibold text-foreground">
                    {preview.articleTitle}
                  </p>
                ) : null}
                {preview.articleDescription ? (
                  <p className="line-clamp-2 font-sans text-xs leading-relaxed text-muted-foreground">
                    {preview.articleDescription}
                  </p>
                ) : null}
                {preview.publicUrl ? (
                  <p className="flex items-center gap-1.5 pt-0.5 font-sans text-xs text-muted-foreground break-all">
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span title={preview.publicUrl}>{linkHost}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </article>
        </div>
      ) : null}
    </Modal>
  )
}
