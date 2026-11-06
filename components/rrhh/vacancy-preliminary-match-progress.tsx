"use client"

import { useEffect, useState } from "react"
import { Sparkles } from "lucide-react"
import { useTranslations } from "next-intl"
import {
  APPLY_LOADING_TICK_MS,
  getLoadingBarPercentForTypicalDuration,
  VACANCY_PRELIMINARY_MATCH_TYPICAL_MS,
} from "@/lib/apply-loading-bar"
import { getInitials } from "@/lib/getInitials"
import { getVacancyPreliminaryMatchStatusLabelFromPercent } from "@/lib/vacancy-preliminary-match-progress-status"

const SEGMENT_TRACK_MAX = 12

export interface VacancyPreliminaryMatchProgressProps {
  cycleKey: string
  batchIndex: number
  batchTotal: number
  currentName: string | null
  isCompleted: boolean
}

/**
 * Card UI for vacancy preliminary match batch progress: current candidate,
 * decorative batch track, and a live stage label (no dual progress bars).
 */
export function VacancyPreliminaryMatchProgress({
  cycleKey,
  batchIndex,
  batchTotal,
  currentName,
  isCompleted,
}: VacancyPreliminaryMatchProgressProps) {
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching")
  const trimmedName = currentName?.trim() || null
  const hasName = Boolean(trimmedName)
  const initials = hasName ? getInitials(trimmedName) : null
  const showTrack = batchTotal >= 1
  const useSegments = showTrack && batchTotal <= SEGMENT_TRACK_MAX
  const filledCount = isCompleted
    ? batchTotal
    : Math.max(0, Math.min(batchTotal, batchIndex - 1))
  const continuousRatio = isCompleted
    ? 1
    : batchTotal > 0
      ? Math.max(0, Math.min(1, (batchIndex - 1) / batchTotal))
      : 0

  const [simulatedPercent, setSimulatedPercent] = useState(0)

  useEffect(() => {
    if (isCompleted) return
    setSimulatedPercent(0)
    const startedAt = Date.now()
    const tick = () =>
      setSimulatedPercent(
        getLoadingBarPercentForTypicalDuration(
          Date.now() - startedAt,
          VACANCY_PRELIMINARY_MATCH_TYPICAL_MS
        )
      )
    tick()
    const id = window.setInterval(tick, APPLY_LOADING_TICK_MS)
    return () => window.clearInterval(id)
  }, [cycleKey, isCompleted])

  const displayPercent = isCompleted ? 100 : simulatedPercent
  const stepLabel =
    getVacancyPreliminaryMatchStatusLabelFromPercent(displayPercent)

  return (
    <div
      className="w-full rounded-xl border border-border bg-card p-4"
      role="status"
      aria-live="polite"
      aria-busy={!isCompleted}
      aria-label={tMatching("aria.analysisProgress")}
    >
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-vo-purple font-sans text-sm font-semibold text-white"
          aria-hidden
        >
          {hasName && initials ? (
            initials
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {hasName ? (
                <p className="truncate font-sans text-sm font-semibold text-foreground">
                  {trimmedName}
                </p>
              ) : (
                <p className="font-sans text-sm font-medium text-foreground">
                  {tMatching("processingCurrentCandidate", {
                    current: batchIndex,
                    total: batchTotal,
                  })}
                </p>
              )}
            </div>
            {showTrack ? (
              <span
                className="shrink-0 font-sans text-sm font-semibold tabular-nums text-foreground"
                aria-hidden
              >
                {batchIndex} / {batchTotal}
              </span>
            ) : null}
          </div>

          {showTrack ? (
            useSegments ? (
              <div className="mt-3 flex gap-1" aria-hidden>
                {Array.from({ length: batchTotal }, (_, index) => {
                  const step = index + 1
                  const isFilled = step <= filledCount
                  const isCurrent =
                    !isCompleted && step === batchIndex && filledCount < batchTotal
                  return (
                    <span
                      key={step}
                      className={[
                        "h-1.5 min-w-0 flex-1 rounded-full",
                        isFilled
                          ? "bg-vo-purple"
                          : isCurrent
                            ? "bg-vo-purple/55 motion-safe:animate-pulse"
                            : "bg-muted",
                      ].join(" ")}
                    />
                  )
                })}
              </div>
            ) : (
              <div
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-vo-purple transition-[width] duration-300 ease-out"
                  style={{ width: `${Math.round(continuousRatio * 100)}%` }}
                />
              </div>
            )
          ) : null}
        </div>
      </div>

      <p className="mt-3 font-sans text-xs font-medium text-foreground">
        {stepLabel}
      </p>
    </div>
  )
}
