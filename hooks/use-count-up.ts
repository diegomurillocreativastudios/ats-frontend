"use client"

import { useEffect, useState } from "react"

const DEFAULT_DURATION_MS = 600

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function resolveInitial(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null
  if (typeof window !== "undefined" && prefersReducedMotion()) return value
  return 0
}

/**
 * Animates a number from 0 to `value` over ~600ms.
 * With prefers-reduced-motion, jumps to the final value immediately.
 */
export function useCountUp(
  value: number | null,
  durationMs = DEFAULT_DURATION_MS,
): number | null {
  const [display, setDisplay] = useState<number | null>(() =>
    resolveInitial(value),
  )

  useEffect(() => {
    if (value === null || !Number.isFinite(value)) {
      queueMicrotask(() => setDisplay(null))
      return
    }

    if (prefersReducedMotion() || durationMs <= 0) {
      queueMicrotask(() => setDisplay(value))
      return
    }

    let frame = 0
    const start = performance.now()
    const from = 0
    const delta = value - from

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(from + delta * eased)
      if (progress < 1) {
        frame = window.requestAnimationFrame(tick)
      } else {
        setDisplay(value)
      }
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [value, durationMs])

  return display
}
