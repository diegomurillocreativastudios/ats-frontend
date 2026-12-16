"use client"

import { Download, Loader2, RefreshCw } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"

import { Button } from "@/components/ui/Button"
import { useCountUp } from "@/hooks/use-count-up"
import { formatEvaluationPercent } from "@/lib/rrhh/evaluation-dashboard"

export interface EvaluationOverviewKpis {
  totalApplications: number
  uniqueCandidates: number
  avgCv: number | null
  avgCvSample: number
  avgCombined: number | null
  avgCombinedSample: number
  completed: number
  passed: number
  pendingReview: number
  improved: number
}

export interface EvaluationOverviewHeaderProps {
  generatedAtUtc: string | null
  kpis: EvaluationOverviewKpis | null
  isLoading: boolean
  isRefreshing: boolean
  onRefresh: () => void
  onExportPdf: () => void
  isExportingPdf: boolean
}

function KpiCard({
  label,
  value,
  format,
  sample,
  isLoading,
}: {
  label: string
  value: number | null
  format: "int" | "score"
  sample?: number
  isLoading: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const animated = useCountUp(isLoading ? null : value)

  let display = t("noData")
  if (isLoading) {
    display = "…"
  } else if (animated !== null) {
    if (format === "int") display = Math.round(animated).toLocaleString()
    else display = formatEvaluationPercent(animated)
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <p className="font-display text-2xl font-bold tabular-nums text-foreground md:text-3xl">
        {display}
      </p>
      <p className="mt-1 font-sans text-xs text-muted-foreground md:text-sm">
        {label}
      </p>
      {sample !== undefined && sample > 0 && !isLoading ? (
        <p className="mt-0.5 font-sans text-[11px] tabular-nums text-foreground">
          {t("kpis.avgSample", { count: sample })}
        </p>
      ) : null}
    </div>
  )
}

function formatGeneratedAt(iso: string, locale: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function EvaluationOverviewHeader({
  generatedAtUtc,
  kpis,
  isLoading,
  isRefreshing,
  onRefresh,
  onExportPdf,
  isExportingPdf,
}: EvaluationOverviewHeaderProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview")
  const locale = useLocale()

  return (
    <header className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-foreground md:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 max-w-2xl font-sans text-sm text-muted-foreground">
            {t("lead")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {generatedAtUtc ? (
            <p className="font-sans text-xs text-muted-foreground">
              {t("generatedAt", {
                date: formatGeneratedAt(generatedAtUtc, locale),
              })}
            </p>
          ) : null}
          <Button
            variant="outline"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-busy={isRefreshing}
          >
            <RefreshCw
              className={`mr-2 size-4 ${isRefreshing ? "motion-safe:animate-spin" : ""}`}
              aria-hidden
            />
            {t("refresh")}
          </Button>
          <Button
            onClick={onExportPdf}
            disabled={isExportingPdf}
            aria-busy={isExportingPdf}
          >
            {isExportingPdf ? (
              <Loader2
                className="mr-2 size-4 motion-safe:animate-spin"
                aria-hidden
              />
            ) : (
              <Download className="mr-2 size-4" aria-hidden />
            )}
            {isExportingPdf ? t("exportingPdf") : t("exportPdf")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard
          label={t("kpis.applications")}
          value={kpis?.totalApplications ?? null}
          format="int"
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.uniqueCandidates")}
          value={kpis?.uniqueCandidates ?? null}
          format="int"
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.avgCv")}
          value={kpis?.avgCv ?? null}
          format="score"
          sample={kpis?.avgCvSample}
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.avgCombined")}
          value={kpis?.avgCombined ?? null}
          format="score"
          sample={kpis?.avgCombinedSample}
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.completed")}
          value={kpis?.completed ?? null}
          format="int"
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.passed")}
          value={kpis?.passed ?? null}
          format="int"
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.pendingReview")}
          value={kpis?.pendingReview ?? null}
          format="int"
          isLoading={isLoading}
        />
        <KpiCard
          label={t("kpis.rose")}
          value={kpis?.improved ?? null}
          format="int"
          isLoading={isLoading}
        />
      </div>
    </header>
  )
}
