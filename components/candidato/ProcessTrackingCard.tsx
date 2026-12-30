"use client"

import { Check, Circle, Clock, Minus, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import type {
  ApplicationStage,
  CandidatePortalApplicationRow,
} from "@/lib/candidate-dashboard"
import {
  translateStageName,
  getApplicationStatusDisplay,
} from "@/lib/candidate-portal-translations"

type StageStatus = ApplicationStage["status"]

const STAGE_STYLES: Record<
  StageStatus,
  { card: string; order: string; name: string; label: string }
> = {
  completed: {
    card: "border-emerald-200 bg-emerald-50/50",
    order: "text-emerald-600",
    name: "text-emerald-900",
    label: "text-emerald-600",
  },
  current: {
    card: "border-emerald-300 bg-emerald-50 shadow-sm",
    order: "text-emerald-600",
    name: "text-emerald-900",
    label: "text-emerald-600",
  },
  pending: {
    card: "border-gray-200 bg-background",
    order: "text-gray-500",
    name: "text-gray-700",
    label: "text-gray-500",
  },
  skipped: {
    card: "border-dashed border-gray-200 bg-gray-50 opacity-60",
    order: "text-gray-400",
    name: "text-gray-400 line-through",
    label: "text-gray-400",
  },
  rejected: {
    card: "border-red-300 bg-red-50 shadow-sm",
    order: "text-red-600",
    name: "text-red-900",
    label: "text-red-600",
  },
}

const STAGE_LABEL_KEY = {
  completed: "stageCompleted",
  current: "stageCurrent",
  pending: "stagePending",
  skipped: "stageSkipped",
  rejected: "stageRejected",
} as const

function resolveStatus(status: string): StageStatus {
  return status in STAGE_STYLES ? (status as StageStatus) : "pending"
}

function formatAppliedOn(raw: string | undefined, locale: string): string | null {
  const date = raw ? new Date(raw) : null
  if (!date || Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(date)
}

function StageStatusIcon({ status }: { status: StageStatus }) {
  if (status === "completed") {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
        <Check className="h-5 w-5 text-emerald-600" aria-hidden />
      </div>
    )
  }

  if (status === "current") {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
        <Circle className="h-5 w-5 fill-emerald-600 text-emerald-600" aria-hidden />
      </div>
    )
  }

  if (status === "rejected") {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-red-100">
        <X className="h-5 w-5 text-red-600" aria-hidden />
      </div>
    )
  }

  if (status === "skipped") {
    return (
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100">
        <Minus className="h-5 w-5 text-gray-400" aria-hidden />
      </div>
    )
  }

  return (
    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100">
      <Clock className="h-5 w-5 text-gray-400" aria-hidden />
    </div>
  )
}

function StageCard({
  stage,
  order,
}: {
  stage: ApplicationStage
  order: number
}) {
  const t = useTranslations("CandidatePortal.process")
  const status = resolveStatus(stage.status)
  const styles = STAGE_STYLES[status]

  return (
    <div
      className={`flex min-w-[140px] flex-col gap-3 rounded-lg border p-4 transition-all md:min-w-[160px] ${styles.card}`}
    >
      <div className="flex items-center justify-between gap-2">
        {/* La etapa de rechazo queda fuera de la numeración (p. ej. "Etapa 2 de 5"). */}
        <span className={`font-sans text-xs font-semibold ${styles.order}`}>
          {status === "rejected" ? "" : t("stageLabel", { order })}
        </span>
        <StageStatusIcon status={status} />
      </div>

      <div className="flex flex-col gap-1">
        <p className={`font-sans text-sm font-semibold leading-tight ${styles.name}`}>
          {translateStageName(stage.name)}
        </p>
        <p className={`font-sans text-xs ${styles.label}`}>
          {t(STAGE_LABEL_KEY[status])}
        </p>
      </div>
    </div>
  )
}

export default function ProcessTrackingCard({
  application,
}: {
  application: CandidatePortalApplicationRow | null
}) {
  const locale = useLocale()
  const t = useTranslations("CandidatePortal.process")
  if (!application) {
    return (
      <div className="rounded-lg border border-border bg-card p-6">
        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <Circle className="h-8 w-8 text-muted-foreground" aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="font-sans text-base font-semibold text-foreground">
              {t("emptyTitle")}
            </p>
            <p className="font-sans text-sm text-muted-foreground">
              {t("emptyDescription")}
            </p>
          </div>
        </div>
      </div>
    )
  }

  const statusDisplay = getApplicationStatusDisplay(application)
  const appliedOn = formatAppliedOn(application.appliedAt, locale)
  const stages = application.stages ?? []
  const hasStages = stages.length > 0
  const progressPercentage = application.totalStages > 0
    ? Math.round((application.progressCurrent / application.totalStages) * 100)
    : 0

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <h2 className="mb-6 font-sans text-lg font-semibold text-foreground">
        {t("title")}
      </h2>

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1">
            <h3 className="font-sans text-base font-semibold text-foreground">
              {application.jobTitle}
            </h3>
            {application.companyLine && (
              <p className="font-sans text-sm text-muted-foreground">
                {application.companyLine}
              </p>
            )}
            {appliedOn ? (
              <p className="mt-1 font-sans text-sm text-muted-foreground">
                {t("appliedOn", { date: appliedOn })}
              </p>
            ) : null}
          </div>
          <span
            className={`inline-flex self-start rounded-full px-3 py-1 font-sans text-xs font-medium ${statusDisplay.className}`}
          >
            {statusDisplay.label}
          </span>
        </div>

        {application.currentStageName && (
          <div className="rounded-lg bg-muted p-4">
            <p className="font-sans text-sm text-muted-foreground">
              {t("currentStagePrefix")}{" "}
              <span className="font-semibold text-foreground">
                {translateStageName(application.currentStageName)}
              </span>
            </p>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="font-sans text-sm font-medium text-foreground">
              {t("overallProgress")}
            </span>
            <span className="font-sans text-sm font-semibold text-foreground">
              {t("stageProgress", {
                current: application.progressCurrent,
                total: application.totalStages,
              })}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full rounded-full bg-linear-to-r from-ats-terracotta to-ats-cobre transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
              role="progressbar"
              aria-valuenow={progressPercentage}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t("progressAria", { percentage: progressPercentage })}
            />
          </div>
        </div>
      </div>

      {hasStages ? (
        <div className="space-y-3">
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("processStages")}
          </h3>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {[...stages]
              .sort((a, b) => a.order - b.order)
              .map((stage) => (
                <StageCard key={stage.id} stage={stage} order={stage.order} />
              ))}
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-muted p-4 text-center">
          <p className="font-sans text-sm text-muted-foreground">
            {t("stagesComingSoon")}
          </p>
        </div>
      )}
    </div>
  )
}
