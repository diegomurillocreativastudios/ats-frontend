"use client";

import { useEffect, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { ApplyStyleProgressBar } from "@/components/public/apply-style-progress-bar";
import {
  APPLY_LOADING_TICK_MS,
  getLoadingBarPercentForTypicalDuration,
  RECRUITER_ADD_CANDIDATE_TYPICAL_MS,
} from "@/lib/apply-loading-bar";
import {
  AI_INGEST_PROGRESS_STEPS,
  AI_INGEST_PROGRESS_COMPLETED_LABEL,
  getAiIngestStepIndexFromPercent,
  getAiIngestStatusLabelFromPercent,
} from "@/lib/ai-ingest-progress-status";
import {
  PROFILE_TAILORING_PROGRESS_STEPS,
  PROFILE_TAILORING_PROGRESS_COMPLETED_LABEL,
  getProfileTailoringStepIndexFromPercent,
  getProfileTailoringStatusLabelFromPercent,
} from "@/lib/profile-tailoring-progress-status";
import {
  VACANCY_PRELIMINARY_MATCH_PROGRESS_STEPS,
  getVacancyPreliminaryMatchStepIndexFromPercent,
  getVacancyPreliminaryMatchStatusLabelFromPercent,
} from "@/lib/vacancy-preliminary-match-progress-status";

export interface AiDisclosurePillProgressProps {
  /** 0–100 misma barra que en `/portal-oportunidades/.../aplicar`; `null` = avance por tiempo (una sola petición) */
  percent: number | null
  "aria-label"?: string
  /** Con `percent === null`: referencia (ms) para alinear el ~86% con la duración típica. Por defecto: ingest de candidato. */
  timeBasedTypicalMs?: number
  className?: string
  /** Modal RRHH ingest CV: muestra etapa textual según % (incluye avance simulado cuando `percent` es null) */
  ingestStepLabels?: boolean
  /** Vacante RRHH — análisis preliminar (POST match): stepper con etapas propias */
  preliminaryMatchStepLabels?: boolean
  /** Portal candidato — adecuación de perfil a vacante */
  profileTailoringStepLabels?: boolean
  /** Pulso final al 100% con animación de éxito */
  isCompleted?: boolean
}

/**
 * Mismos colores que la barra en overlay oscuro de aplicar (gradiente #6EB940 → #438C39 + resplandor).
 */
export function AiDisclosurePillProgress({
  percent,
  "aria-label": ariaLabel,
  timeBasedTypicalMs = RECRUITER_ADD_CANDIDATE_TYPICAL_MS,
  className = "",
  ingestStepLabels = false,
  preliminaryMatchStepLabels = false,
  profileTailoringStepLabels = false,
  isCompleted = false,
}: AiDisclosurePillProgressProps) {
  const t = useTranslations("RecruiterPortal.aiDisclosure");
  const resolvedAriaLabel = ariaLabel ?? t("progressAria");
  const isTimeBased = percent === null && !isCompleted
  const [simulatedPercent, setSimulatedPercent] = useState(0)

  useEffect(() => {
    if (!isTimeBased) return
    const startedAt = Date.now()
    const tick = () =>
      setSimulatedPercent(
        getLoadingBarPercentForTypicalDuration(
          Date.now() - startedAt,
          timeBasedTypicalMs
        )
      )
    tick()
    const id = window.setInterval(tick, APPLY_LOADING_TICK_MS)
    return () => window.clearInterval(id)
  }, [isTimeBased, timeBasedTypicalMs])

  const displayPercent = isCompleted
    ? 100
    : typeof percent === "number"
      ? Math.min(100, Math.max(0, percent))
      : simulatedPercent

  const showVacancyMatchStepper = preliminaryMatchStepLabels
  const showTailoringStepper = profileTailoringStepLabels && !showVacancyMatchStepper
  const showIngestStepper =
    ingestStepLabels && !showVacancyMatchStepper && !showTailoringStepper
  const showStepper = showIngestStepper || showVacancyMatchStepper || showTailoringStepper

  const steps = showVacancyMatchStepper
    ? VACANCY_PRELIMINARY_MATCH_PROGRESS_STEPS
    : showTailoringStepper
      ? PROFILE_TAILORING_PROGRESS_STEPS
      : AI_INGEST_PROGRESS_STEPS

  const stepLabel = showStepper
    ? showIngestStepper && isCompleted
      ? AI_INGEST_PROGRESS_COMPLETED_LABEL
      : showTailoringStepper && isCompleted
        ? PROFILE_TAILORING_PROGRESS_COMPLETED_LABEL
        : showVacancyMatchStepper
          ? getVacancyPreliminaryMatchStatusLabelFromPercent(displayPercent)
          : showTailoringStepper
            ? getProfileTailoringStatusLabelFromPercent(displayPercent)
            : getAiIngestStatusLabelFromPercent(displayPercent)
    : null

  const rounded = Math.round(displayPercent)
  const ariaValueText = stepLabel
    ? `${stepLabel}. ${t("percentComplete", { percent: rounded })}`
    : t("percentComplete", { percent: rounded })

  const isBusy = !isCompleted && rounded < 100

  const currentStepIndex = showVacancyMatchStepper
    ? getVacancyPreliminaryMatchStepIndexFromPercent(displayPercent)
    : showTailoringStepper
      ? getProfileTailoringStepIndexFromPercent(displayPercent)
      : getAiIngestStepIndexFromPercent(displayPercent)

  const stepperNavAriaLabel = showVacancyMatchStepper
    ? t("preliminaryStepsAria")
    : showTailoringStepper
      ? t("tailoringStepsAria")
      : t("processingStepsAria")

  const classNames = (...classes: Array<string | boolean>) =>
    classes.filter(Boolean).join(" ")

  return (
    <div
      className={`mt-2.5 w-full ${className}`.trim()}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={rounded}
      aria-valuetext={ariaValueText}
      aria-busy={isBusy}
      aria-label={resolvedAriaLabel}
    >
      {showStepper ? (
        <div className="w-full space-y-3">
          <nav aria-label={stepperNavAriaLabel} className="w-full">
            <ol
              role="list"
              className="flex w-full min-h-8 items-center"
            >
              {steps.map((name, stepIdx) => {
                const isComplete = showIngestStepper && isCompleted
                  ? stepIdx <= currentStepIndex
                  : stepIdx < currentStepIndex
                const isCurrent =
                  !isCompleted && stepIdx === currentStepIndex && !(showIngestStepper && isCompleted)
                const isUpcoming = stepIdx > currentStepIndex
                const isLast = stepIdx === steps.length - 1

                return (
                  <li
                    key={name}
                    className={classNames(
                      "relative flex items-center",
                      !isLast && "min-w-0 flex-1"
                    )}
                  >
                    {isComplete ? (
                      <div className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-vo-purple shadow-sm shadow-vo-purple/25">
                        <Check className="h-3.5 w-3.5 text-white" aria-hidden />
                        <span className="sr-only">{name}</span>
                      </div>
                    ) : isCurrent ? (
                      <div
                        aria-current="step"
                        className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-vo-purple bg-background shadow-sm"
                      >
                        <span
                          aria-hidden
                          className="absolute inset-0 rounded-full border border-vo-purple/50 motion-safe:animate-ping"
                        />
                        <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-vo-purple" />
                        <span className="sr-only">{name}</span>
                      </div>
                    ) : (
                      <div className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/35 bg-background">
                        <span
                          aria-hidden
                          className={classNames(
                            "h-2 w-2 rounded-full transition-colors",
                            isUpcoming ? "bg-transparent" : "bg-muted-foreground/30"
                          )}
                        />
                        <span className="sr-only">{name}</span>
                      </div>
                    )}
                    {!isLast ? (
                      <div
                        aria-hidden
                        className="mx-1.5 h-1 min-w-2 flex-1 overflow-hidden rounded-full bg-muted-foreground/25"
                      >
                        <span
                          className={classNames(
                            "block h-full rounded-full transition-[width] duration-300",
                            isComplete
                              ? "w-full bg-vo-purple"
                              : isCurrent
                                ? "w-1/2 animate-apply-shimmer bg-[linear-gradient(90deg,transparent,#438C39,#6EB940,transparent)]"
                                : "w-0 bg-transparent"
                          )}
                        />
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </nav>
          {stepLabel ? (
            <p
              className="inline-flex max-w-full items-center gap-2 rounded-md border border-vo-purple/20 bg-vo-purple/10 px-2.5 py-1.5 font-sans text-xs font-semibold text-foreground"
              aria-live="polite"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-vo-purple" aria-hidden />
              <span className="truncate">{stepLabel}</span>
            </p>
          ) : null}
        </div>
      ) : (
        <>
          {stepLabel ? (
            <p className="mb-1.5 font-sans text-xs font-medium text-foreground" aria-live="polite">
              {stepLabel}
            </p>
          ) : null}
          <ApplyStyleProgressBar
            theme="onLight"
            mode={isCompleted ? "success" : "loading"}
            percent={displayPercent}
          />
        </>
      )}
    </div>
  );
}

export function AiDisclosureBadge({
  label,
  className = "",
}: {
  label?: string
  className?: string
}) {
  const t = useTranslations("RecruiterPortal.aiDisclosure");
  const resolvedLabel = label ?? t("assistedByAi");
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-vo-purple/40 bg-vo-purple/15 px-2.5 py-1 font-sans text-xs font-semibold text-vo-purple ${className}`.trim()}
    >
      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {resolvedLabel}
    </span>
  );
}

export function AiDisclosureNotice({ title, description }) {
  return (
    <div className="rounded-lg border border-vo-purple/35 bg-vo-purple/10 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <AiDisclosureBadge />
        {title ? (
          <p className="font-sans text-sm font-semibold text-foreground">
            {title}
          </p>
        ) : null}
      </div>
      {description ? (
        <p className="mt-1.5 font-sans text-xs text-gray-600">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function AiKpiCard({ label, value, helper }) {
  return (
    <article className="rounded-lg border border-border bg-card px-3 py-2.5">
      <p className="font-sans text-[11px] font-medium uppercase tracking-wide text-gray-600">
        {label}
      </p>
      <p className="mt-1 font-sans text-base font-semibold text-foreground">
        {value}
      </p>
      {helper ? (
        <p className="mt-0.5 font-sans text-[11px] text-gray-600">
          {helper}
        </p>
      ) : null}
    </article>
  );
}
