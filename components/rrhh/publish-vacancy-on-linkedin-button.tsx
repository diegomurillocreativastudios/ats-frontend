"use client"

import { useCallback } from "react"

const LINKEDIN_BLUE = "#0A66C2"

export interface PublishVacancyOnLinkedInResult {
  opened: boolean
  copied: boolean
}

export interface PublishVacancyOnLinkedInButtonProps {
  postText: string
  shareUrl: string
  label: string
  ariaLabel: string
  className?: string
  onResult?: (result: PublishVacancyOnLinkedInResult) => void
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

export function PublishVacancyOnLinkedInButton({
  postText,
  shareUrl,
  label,
  ariaLabel,
  className,
  onResult,
}: PublishVacancyOnLinkedInButtonProps) {
  const handleClick = useCallback(async () => {
    // Start the copy before opening the tab: opening a window moves focus away,
    // and some browsers (Firefox) reject clipboard writes from an unfocused page.
    const copyPromise: Promise<boolean> = navigator.clipboard?.writeText
      ? navigator.clipboard.writeText(postText).then(
          () => true,
          () => false
        )
      : Promise.resolve(false)

    let opened = false
    try {
      // "noopener" makes window.open return null even when the tab opens,
      // so open normally and cut the opener link manually.
      const popup = window.open(shareUrl, "_blank")
      if (popup) {
        popup.opener = null
        opened = true
      }
    } catch {
      opened = false
    }

    const copied = await copyPromise

    onResult?.({ opened, copied })
  }, [postText, shareUrl, onResult])

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      className={className}
      aria-label={ariaLabel}
    >
      <LinkedInMarkIcon className="h-4 w-4 shrink-0" />
      {label}
    </button>
  )
}
