"use client"

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
  type TransitionEvent,
} from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { Menu, X } from "lucide-react"
import { ApplicanTreeLogo } from "@/components/branding/ApplicanTreeLogo"
import LanguageSwitcher from "@/components/language-switcher"
import { useIsBelowLg } from "@/hooks/use-is-below-lg"
import { publicOpportunitiesTheme as theme } from "@/lib/public-opportunities-theme"

const DRAWER_TRANSITION_MS = 300

export interface PrivacyPolicyTocItem {
  id: string
  title: string
}

interface PrivacyPolicyChromeProps {
  tocLabel: string
  tocItems: PrivacyPolicyTocItem[]
  homeAriaLabel: string
  openMenuLabel: string
  closeMenuLabel: string
  children: ReactNode
}

interface TableOfContentsProps {
  label: string
  items: PrivacyPolicyTocItem[]
  onNavigate?: () => void
  showLabel?: boolean
}

function TableOfContents({
  label,
  items,
  onNavigate,
  showLabel = true,
}: TableOfContentsProps) {
  return (
    <nav aria-label={label} className="space-y-3">
      {showLabel ? (
        <p className="text-xs font-medium uppercase tracking-[0.24em] text-ats-cobre">
          {label}
        </p>
      ) : null}
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={onNavigate}
              className="block border-l-2 border-transparent py-1.5 pl-3 text-sm text-muted-foreground transition-colors hover:border-ats-terracotta/40 hover:text-ats-terracotta focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              {item.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Public privacy-policy chrome: compact header, desktop sticky TOC,
 * and a left slide-over TOC below `lg`.
 */
export function PrivacyPolicyChrome({
  tocLabel,
  tocItems,
  homeAriaLabel,
  openMenuLabel,
  closeMenuLabel,
  children,
}: PrivacyPolicyChromeProps) {
  const isBelowLg = useIsBelowLg()
  const [isOpen, setIsOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [isEntered, setIsEntered] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const handleClose = useCallback(() => {
    setIsOpen(false)
  }, [])

  useEffect(() => {
    if (isBelowLg) return
    if (isOpen) setIsOpen(false)
    setIsEntered(false)
    setIsMounted(false)
  }, [isBelowLg, isOpen])

  useEffect(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }

    if (isOpen) {
      setIsMounted(true)
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsEntered(true)
        })
      })
      return () => cancelAnimationFrame(frame)
    }

    if (!isMounted) return

    setIsEntered(false)
    exitTimerRef.current = setTimeout(() => {
      setIsMounted(false)
      exitTimerRef.current = null
    }, DRAWER_TRANSITION_MS)

    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current)
        exitTimerRef.current = null
      }
    }
  }, [isOpen, isMounted])

  const handleEscape = useCallback(
    (event: Event) => {
      if (!(event instanceof KeyboardEvent) || event.key !== "Escape") return
      handleClose()
    },
    [handleClose]
  )

  useEffect(() => {
    if (!isMounted) return

    document.addEventListener("keydown", handleEscape)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    if (isEntered) {
      closeButtonRef.current?.focus()
    }

    return () => {
      document.removeEventListener("keydown", handleEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [isMounted, isEntered, handleEscape])

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      handleClose()
    }
  }

  const handlePanelTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
    if (event.target !== panelRef.current) return
    if (event.propertyName !== "transform") return
    if (isOpen) return
    setIsMounted(false)
  }

  const showDrawer = isClient && isBelowLg && isMounted

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-sm sm:px-8 lg:px-12">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2 focus-visible:ring-offset-background lg:hidden"
            aria-label={openMenuLabel}
            aria-expanded={isOpen}
            aria-controls="privacy-policy-toc-drawer"
            onClick={() => setIsOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>

          <Link
            href="/portal-oportunidades"
            className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            aria-label={homeAriaLabel}
          >
            <ApplicanTreeLogo className="h-12 w-auto sm:h-14 lg:h-16" />
          </Link>

          <div className="ml-auto">
            <LanguageSwitcher triggerClassName={theme.navAction} />
          </div>
        </div>
      </header>
      {/* Matches fixed header height (logo + py-3) so content is not covered. */}
      <div
        className="h-[4.5rem] shrink-0 sm:h-20 lg:h-[5.5rem]"
        aria-hidden
      />

      <main className="relative z-0 flex-1 px-4 py-10 sm:px-8 sm:py-14 lg:px-12">
        <div className="grid w-full gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-14">
          <aside className="hidden lg:sticky lg:top-[6rem] lg:block lg:self-start">
            <TableOfContents label={tocLabel} items={tocItems} />
          </aside>

          {children}
        </div>
      </main>

      {showDrawer
        ? createPortal(
            <div
              className={`fixed inset-0 z-60 flex transition-[background-color,backdrop-filter] duration-300 ease-out motion-reduce:transition-none ${
                isEntered ? "bg-black/45 backdrop-blur-sm" : "bg-transparent"
              }`}
              role="dialog"
              aria-modal="true"
              aria-label={tocLabel}
              onClick={handleOverlayClick}
            >
              <div
                id="privacy-policy-toc-drawer"
                ref={panelRef}
                className={`relative flex h-dvh max-h-dvh w-[min(20rem,85vw)] shrink-0 flex-col overflow-hidden border-r border-ats-terracotta/20 bg-card shadow-xl transition-transform duration-300 ease-out motion-reduce:transition-none ${
                  isEntered ? "translate-x-0" : "-translate-x-full"
                }`}
                onClick={(event) => event.stopPropagation()}
                onTransitionEnd={handlePanelTransitionEnd}
                role="document"
              >
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
                  <p className="text-xs font-medium uppercase tracking-[0.24em] text-ats-cobre">
                    {tocLabel}
                  </p>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={handleClose}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2"
                    aria-label={closeMenuLabel}
                  >
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
                  <TableOfContents
                    label={tocLabel}
                    items={tocItems}
                    onNavigate={handleClose}
                    showLabel={false}
                  />
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  )
}
