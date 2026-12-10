"use client"

import { useCallback, useState } from "react"
import { type PublishVacancyOnLinkedInOutcome } from "@/lib/api/linkedin-vacancy-share"
import { LinkedInVacancyPreviewModal } from "@/components/rrhh/linkedin-vacancy-preview-modal"

const LINKEDIN_BLUE = "#0A66C2"

export interface PublishVacancyOnLinkedInButtonProps {
  vacancyId: string
  label: string
  ariaLabel: string
  className?: string
  pendingRepublish?: boolean
  onPendingRepublishChange?: (pending: boolean) => void
  isPublishing?: boolean
  onPublishingChange?: (publishing: boolean) => void
  onOutcome?: (outcome: PublishVacancyOnLinkedInOutcome) => void
  navigate?: (url: string) => void
}

function LinkedInMarkIcon({ className }: { className?: string }) {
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

function defaultNavigate(url: string) {
  window.location.assign(url)
}

export function PublishVacancyOnLinkedInButton({
  vacancyId,
  label,
  ariaLabel,
  className,
  pendingRepublish,
  onPendingRepublishChange,
  isPublishing,
  onPublishingChange,
  onOutcome,
  navigate = defaultNavigate,
}: PublishVacancyOnLinkedInButtonProps) {
  const [internalPublishing, setInternalPublishing] = useState(false)
  const [internalPendingRepublish, setInternalPendingRepublish] =
    useState(false)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)

  const publishing = isPublishing ?? internalPublishing
  const shouldRepublish = pendingRepublish ?? internalPendingRepublish

  const setPublishing = useCallback(
    (next: boolean) => {
      if (onPublishingChange) {
        onPublishingChange(next)
      } else {
        setInternalPublishing(next)
      }
    },
    [onPublishingChange]
  )

  const setPendingRepublish = useCallback(
    (next: boolean) => {
      if (onPendingRepublishChange) {
        onPendingRepublishChange(next)
      } else {
        setInternalPendingRepublish(next)
      }
    },
    [onPendingRepublishChange]
  )

  const handleOpenPreview = useCallback(() => {
    if (publishing || !vacancyId) return
    setIsPreviewOpen(true)
  }, [publishing, vacancyId])

  const handleClosePreview = useCallback(() => {
    setIsPreviewOpen(false)
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={handleOpenPreview}
        disabled={publishing || !vacancyId}
        aria-busy={publishing || undefined}
        className={className}
        aria-label={ariaLabel}
      >
        <LinkedInMarkIcon className="h-4 w-4 shrink-0" />
        {label}
      </button>

      <LinkedInVacancyPreviewModal
        isOpen={isPreviewOpen}
        onClose={handleClosePreview}
        vacancyId={vacancyId}
        pendingRepublish={shouldRepublish}
        onPendingRepublishChange={setPendingRepublish}
        isPublishing={publishing}
        onPublishingChange={setPublishing}
        onOutcome={onOutcome}
        navigate={navigate}
      />
    </>
  )
}
