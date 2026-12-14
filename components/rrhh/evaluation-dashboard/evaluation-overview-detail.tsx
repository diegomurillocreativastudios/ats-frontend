"use client"

import { forwardRef, useRef, useState } from "react"
import { useTranslations } from "next-intl"
import { Download, Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/Button"
import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import {
  formatEvaluationPercent,
  getDashboardRankingStates,
  hasAxisData,
  orderEvaluationAxes,
  resolveHighlightCode,
} from "@/lib/rrhh/evaluation-dashboard"
import { downloadElementAsPdf } from "@/lib/pdf/download-element-as-pdf"

export interface EvaluationOverviewDetailProps {
  dashboard: EvaluationDashboardDto | null
  isLoading?: boolean
  hasError?: boolean
  onClose: () => void
}

const AXIS_COLOR: Record<string, string> = {
  cv: "var(--eval-axis-cv)",
  technical: "var(--eval-axis-technical)",
  psychometric: "var(--eval-axis-psychometric)",
  interview: "var(--eval-axis-interview)",
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
}

function PositionDelta({ change }: { change: number | null }) {
  const t = useTranslations("PruebasPortal.evaluationDashboard.ranking")
  if (change === null || change === 0) return null
  const improved = change > 0
  return (
    <span
      className={
        improved
          ? "text-[color:var(--color-green-deep)]"
          : "text-destructive"
      }
      aria-label={
        improved
          ? t("changeImproved", { count: change })
          : t("changeDeclined", { count: Math.abs(change) })
      }
    >
      <span aria-hidden>{improved ? "▲" : "▼"}</span>
    </span>
  )
}

const DetailBody = forwardRef<
  HTMLDivElement,
  {
    dashboard: EvaluationDashboardDto
    onClose: () => void
    onExport: () => void
    exporting: boolean
  }
>(function DetailBody({ dashboard, onClose, onExport, exporting }, ref) {
  const t = useTranslations("PruebasPortal.evaluationOverview.detail")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tDash = useTranslations("PruebasPortal.evaluationDashboard")
  const axes = orderEvaluationAxes(dashboard.axes)
  const rankingStates = getDashboardRankingStates(dashboard)
  const firstSummary = dashboard.report.aiSummaries[0] ?? null

  const highlightTexts = dashboard.report.highlights
    .map((raw) => {
      const code = resolveHighlightCode(raw)
      if (!code) return null
      if (code === "ranking_improved") {
        return tDash("report.highlights.ranking_improved", {
          count: dashboard.report.positionChange ?? 0,
        })
      }
      if (code === "ranking_declined") {
        return tDash("report.highlights.ranking_declined", {
          count: Math.abs(dashboard.report.positionChange ?? 0),
        })
      }
      if (code === "missing_axes") {
        const axesNames = dashboard.report.missingAxisKeys
          .map((key) => tDash(`axes.labels.${key}`))
          .join(", ")
        return tDash("report.highlights.missing_axes", { axes: axesNames })
      }
      return tDash(`report.highlights.${code}`)
    })
    .filter((text): text is string => Boolean(text))

  return (
    <div ref={ref} className="flex flex-col">
      <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <p className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("heading")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ats-arena font-display text-sm font-bold text-[color:var(--color-green-deep)]">
              {initialsFromName(dashboard.candidateName)}
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-foreground">
                {dashboard.candidateName}
              </h2>
              <p className="truncate font-sans text-sm text-muted-foreground">
                {dashboard.vacancyTitle}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          aria-label={t("close")}
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="space-y-5 px-4 py-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-ats-arena/40 p-3">
            <p className="font-sans text-xs text-muted-foreground">{t("overall")}</p>
            <p className="mt-2 font-display text-3xl font-bold tabular-nums leading-none text-[color:var(--color-green-deep)]">
              {dashboard.overallPercent !== null &&
              Number.isFinite(dashboard.overallPercent)
                ? formatEvaluationPercent(dashboard.overallPercent)
                : tOverview("noData")}
            </p>
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="font-sans text-xs text-muted-foreground">{t("position")}</p>
            <p className="mt-2 flex flex-wrap items-center gap-1 font-display text-xl font-bold tabular-nums leading-none text-foreground">
              <span>
                {rankingStates.initial === "ranked" &&
                dashboard.ranking.initialPosition !== null
                  ? `#${dashboard.ranking.initialPosition}`
                  : tOverview("emDash")}
              </span>
              <span aria-hidden className="font-sans text-base text-muted-foreground">
                →
              </span>
              <span>
                {rankingStates.final === "ranked" &&
                dashboard.ranking.finalPosition !== null
                  ? `#${dashboard.ranking.finalPosition}`
                  : tOverview("emDash")}
              </span>
              <PositionDelta change={dashboard.ranking.positionChange} />
            </p>
            {dashboard.ranking.finalPosition !== null ? (
              <p className="mt-2 font-sans text-xs text-muted-foreground">
                {t("rankOf", {
                  position: dashboard.ranking.finalPosition,
                  total: dashboard.ranking.finalRankedCount,
                })}
              </p>
            ) : null}
          </div>
        </div>

        {highlightTexts.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {highlightTexts.map((text) => (
              <li
                key={text}
                className="rounded-full bg-muted px-2.5 py-1 font-sans text-xs text-foreground"
              >
                {text}
              </li>
            ))}
          </ul>
        ) : null}

        <div>
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("axes")}
          </h3>
          <ul className="mt-2 space-y-3">
            {axes.map((axis) => {
              const has = hasAxisData(axis)
              return (
                <li key={axis.key}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-sans text-xs text-muted-foreground">
                      {tDash(`axes.labels.${axis.key}`)}
                      {axis.provisional ? (
                        <span className="ml-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px]">
                          {t("provisional")}
                        </span>
                      ) : null}
                    </span>
                    <span className="font-sans text-xs font-medium tabular-nums text-foreground">
                      {has
                        ? formatEvaluationPercent(axis.percent!)
                        : tOverview("noData")}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: has ? `${axis.percent}%` : "0%",
                        backgroundColor: AXIS_COLOR[axis.key],
                        opacity: has ? 1 : 0,
                      }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("tests")}
          </h3>
          {dashboard.tests.length === 0 ? (
            <p className="mt-2 font-sans text-sm text-muted-foreground">
              {tOverview("noData")}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {dashboard.tests.map((test) => (
                <li
                  key={test.assignmentId}
                  className="rounded-lg border border-border px-3 py-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-sans text-sm font-medium text-foreground">
                        {test.title}
                      </p>
                      <p className="font-sans text-xs text-muted-foreground">
                        {tDash(`tests.statuses.${test.status}`)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-sans text-sm tabular-nums text-foreground">
                        {test.percent !== null && Number.isFinite(test.percent)
                          ? formatEvaluationPercent(test.percent)
                          : tOverview("emDash")}
                      </p>
                      <p className="font-sans text-xs text-muted-foreground">
                        {test.passed === true
                          ? tDash("tests.passed")
                          : test.passed === false
                            ? tDash("tests.failed")
                            : tDash("tests.notApplicable")}
                      </p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("traits")}
          </h3>
          {dashboard.psychometricTraits.length === 0 ? (
            <p className="mt-2 font-sans text-sm text-muted-foreground">
              {tOverview("noData")}
            </p>
          ) : (
            <ul className="mt-2 space-y-3">
              {dashboard.psychometricTraits.map((trait) => (
                <li key={trait.key}>
                  <div className="mb-1 flex justify-between gap-2">
                    <span className="font-sans text-xs text-muted-foreground">
                      {trait.displayName}
                    </span>
                    <span className="font-sans text-xs tabular-nums text-foreground">
                      {formatEvaluationPercent(trait.percent)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-[color:var(--color-green-primary)]"
                      style={{ width: `${Math.min(100, trait.percent)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("aiSummary")}
          </h3>
          {firstSummary ? (
            <div className="mt-2 rounded-lg border border-border bg-background p-3">
              <p className="font-sans text-sm font-medium text-foreground">
                {firstSummary.title}
              </p>
              <p className="mt-1 font-sans text-sm text-muted-foreground">
                {firstSummary.overview}
              </p>
            </div>
          ) : (
            <p className="mt-2 font-sans text-sm text-muted-foreground">
              {tOverview("noData")}
            </p>
          )}
        </div>

        <div>
          <h3 className="font-sans text-sm font-semibold text-foreground">
            {t("strengths")}
          </h3>
          <p className="mt-2 font-sans text-sm text-muted-foreground">
            {tOverview("noData")}
          </p>
        </div>
      </div>

      <div className="border-t border-border p-4">
        <Button
          className="w-full"
          onClick={onExport}
          disabled={exporting}
          aria-busy={exporting}
        >
          {exporting ? (
            <Loader2
              className="mr-2 size-4 motion-safe:animate-spin"
              aria-hidden
            />
          ) : (
            <Download className="mr-2 size-4" aria-hidden />
          )}
          {exporting ? tOverview("exportingPdf") : tOverview("exportCandidatePdf")}
        </Button>
      </div>
    </div>
  )
})

function PlaceholderDetail({
  onClose,
  isLoading,
  hasError,
}: {
  onClose: () => void
  isLoading?: boolean
  hasError?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.detail")
  const message = hasError
    ? t("loadError")
    : isLoading
      ? t("loading")
      : t("selectPlaceholder")
  const showClose = Boolean(isLoading || hasError)
  return (
    <div className="flex min-h-72 flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <p className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("heading")}
        </p>
        {showClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            aria-label={t("close")}
          >
            <X className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>
      <p
        className="flex flex-1 items-center justify-center px-6 py-10 text-center font-sans text-sm text-muted-foreground"
        role={hasError ? "alert" : undefined}
        aria-live={isLoading ? "polite" : undefined}
      >
        {message}
      </p>
    </div>
  )
}

export function EvaluationOverviewDetail({
  dashboard,
  isLoading,
  hasError,
  onClose,
}: EvaluationOverviewDetailProps) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    if (!bodyRef.current) return
    setExporting(true)
    try {
      await downloadElementAsPdf({
        element: bodyRef.current,
        fileName: `evaluacion-${dashboard?.candidateName ?? "candidato"}.pdf`,
        marginMm: 8,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="min-w-0 rounded-xl border border-border bg-card shadow-xs">
      {dashboard ? (
        <DetailBody
          ref={bodyRef}
          dashboard={dashboard}
          onClose={onClose}
          onExport={() => void handleExport()}
          exporting={exporting}
        />
      ) : (
        <PlaceholderDetail
          onClose={onClose}
          isLoading={isLoading}
          hasError={hasError}
        />
      )}
    </section>
  )
}
