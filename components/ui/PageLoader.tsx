"use client"

import { useLayoutEffect, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"
import { useTranslations } from "next-intl"

export interface PageLoaderProps {
  /** Accessible text (screen readers). Defaults to the shared "Common.loading" copy. */
  label?: string
  /**
   * "overlay" (default) covers only the page content area (the nearest
   * `<main>`, so sidebars and headers stay untouched) with a very soft green
   * veil over the blurred content. "inline" only centers the spinner inside
   * its container.
   */
  variant?: "overlay" | "inline"
  className?: string
}

/** Viewport rectangle of the page content area, kept in sync on resize. */
function useContentArea(enabled: boolean): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>()

  useLayoutEffect(() => {
    if (!enabled) return
    const host = document.querySelector("main")
    if (!host) {
      setStyle({ inset: 0 })
      return
    }
    const update = () => {
      const rect = host.getBoundingClientRect()
      setStyle({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(host)
    window.addEventListener("resize", update)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [enabled])

  return style
}

export default function PageLoader({
  label,
  variant = "overlay",
  className = "",
}: PageLoaderProps) {
  const t = useTranslations("Common")
  const text = label ?? t("loading")
  const isOverlay = variant === "overlay"
  const area = useContentArea(isOverlay)

  const content = (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="page-loader"
      data-variant={variant}
      style={isOverlay ? area : undefined}
      className={`flex items-center justify-center ${
        isOverlay
          ? "fixed z-40 bg-vo-purple/5 backdrop-blur-[3px]"
          : "min-h-[50vh] w-full"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="h-8 w-8 animate-spin rounded-full border-[3px] border-[color:var(--color-green-deep)]/20 border-t-[color:var(--color-green-deep)] motion-reduce:animate-none"
      />
      <span className="sr-only">{text}</span>
    </div>
  )

  if (!isOverlay) return content
  // Portal: ancestors with transform animations would otherwise become the
  // containing block of the fixed overlay.
  return area ? createPortal(content, document.body) : null
}
