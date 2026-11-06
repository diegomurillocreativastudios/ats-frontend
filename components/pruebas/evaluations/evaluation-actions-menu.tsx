"use client"

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"
import { createPortal } from "react-dom"
import Link from "next/link"
import { EllipsisVertical } from "lucide-react"

import type { EvaluationAction } from "@/lib/pruebas/evaluations"

export interface EvaluationActionsMenuProps {
  title: string
  openLabel: string
  actions: readonly EvaluationAction[]
  labels: Record<EvaluationAction, string>
  actionLinks: Partial<Record<EvaluationAction, string>>
  onAction: (action: EvaluationAction) => void
}

const MENU_ACTIONS: readonly EvaluationAction[] = [
  "view",
  "preview",
  "edit",
  "duplicate",
  "publish",
  "archive",
  "versions",
  "delete",
]

/** Debajo de los modales (`z-50`) y por encima de la tabla, que recorta overflow. */
const MENU_Z_CLASS = "z-[49]"
const MENU_GAP_PX = 4
const MENU_ESTIMATED_HEIGHT_PX = 372

function getMenuStyle(anchor: HTMLElement | null): CSSProperties {
  if (!anchor) return { top: MENU_GAP_PX, right: MENU_GAP_PX }

  const rect = anchor.getBoundingClientRect()
  const right = Math.max(MENU_GAP_PX, window.innerWidth - rect.right)
  const spaceBelow = window.innerHeight - rect.bottom
  const openUp =
    spaceBelow < MENU_ESTIMATED_HEIGHT_PX && rect.top > spaceBelow

  if (openUp) {
    return {
      right,
      bottom: window.innerHeight - rect.top + MENU_GAP_PX,
    }
  }

  return {
    right,
    top: rect.bottom + MENU_GAP_PX,
  }
}

export function EvaluationActionsMenu({
  title,
  openLabel,
  actions,
  labels,
  actionLinks,
  onAction,
}: EvaluationActionsMenuProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)

  const visible = MENU_ACTIONS.filter((action) => actions.includes(action))

  const updateMenuPosition = useCallback(() => {
    setMenuStyle(getMenuStyle(triggerRef.current))
  }, [])

  useLayoutEffect(() => {
    if (!isOpen) return

    updateMenuPosition()
    window.addEventListener("resize", updateMenuPosition)
    window.addEventListener("scroll", updateMenuPosition, true)
    return () => {
      window.removeEventListener("resize", updateMenuPosition)
      window.removeEventListener("scroll", updateMenuPosition, true)
    }
  }, [isOpen, updateMenuPosition])

  useEffect(() => {
    if (!isOpen) return

    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (menuRef.current?.contains(target)) return
      setIsOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false)
      }
    }
    document.addEventListener("mousedown", handlePointer)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("mousedown", handlePointer)
      document.removeEventListener("keydown", handleKey)
    }
  }, [isOpen])

  if (visible.length === 0) {
    return null
  }

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-border bg-background font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={openLabel}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="sr-only">{title}</span>
        <EllipsisVertical className="size-4" aria-hidden />
      </button>
      {isOpen && menuStyle
        ? createPortal(
            <ul
              ref={menuRef}
              id={menuId}
              role="menu"
              style={menuStyle}
              className={`fixed ${MENU_Z_CLASS} max-h-[min(20rem,calc(100vh-1rem))] min-w-44 overflow-y-auto rounded-md border border-border bg-card py-1 shadow-md`}
            >
              {visible.map((action) => {
                const href = actionLinks[action]
                const label = labels[action]
                if (href) {
                  const opensInNewTab = action === "preview"
                  return (
                    <li key={action} role="none">
                      <Link
                        role="menuitem"
                        href={href}
                        target={opensInNewTab ? "_blank" : undefined}
                        rel={opensInNewTab ? "noopener noreferrer" : undefined}
                        className="block min-h-11 px-3 py-2 font-sans text-sm text-foreground hover:bg-muted focus:outline-none focus-visible:bg-muted"
                        onClick={() => setIsOpen(false)}
                      >
                        {label}
                      </Link>
                    </li>
                  )
                }
                return (
                  <li key={action} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      className={`flex min-h-11 w-full items-center px-3 py-2 text-left font-sans text-sm hover:bg-muted focus:outline-none focus-visible:bg-muted ${
                        action === "delete"
                          ? "text-destructive"
                          : "text-foreground"
                      }`}
                      onClick={() => {
                        setIsOpen(false)
                        onAction(action)
                      }}
                    >
                      {label}
                    </button>
                  </li>
                )
              })}
            </ul>,
            document.body,
          )
        : null}
    </div>
  )
}
