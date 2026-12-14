"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Activity, Bell, RefreshCw } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  ADMIN_THEAD_CLASS,
  ADMIN_TR_CLASS,
  AdminEmptyState,
  AdminErrorPanel,
  AdminLoadingState,
  AdminPageFrame,
  AdminSurface,
} from "@/components/portal-admin/admin-page-chrome"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { Button } from "@/components/ui/Button"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  fetchAdminOpsAlerts,
  fetchAdminOpsUsage,
  type AdminOpsAlert,
  type AdminOpsUsage,
} from "@/lib/api/admin-ops"
import {
  buildOpsApiFilters,
  formatOpsCount,
  formatOpsDurationSeconds,
  formatOpsFailureRate,
  formatOpsUtcDay,
  formatOpsUtcTimestamp,
  isOpsRangeInvalid,
  type OpsDateRangeInput,
} from "@/lib/ops/ops-format"

const FIELD_CLASS =
  "h-10 w-full rounded-md border border-input bg-background px-3 font-sans text-sm text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-vo-purple"

const COLOR_TOTAL = "#6EB940"
const COLOR_FAILED = "#DC2626"

function getStatus(err: unknown): number {
  return typeof err === "object" && err !== null && "status" in err
    ? Number((err as { status?: number }).status)
    : 0
}

function formatAlertMetric(code: string, value: number, locale: string): string {
  if (code === "ai_failure_rate") return formatOpsFailureRate(value, locale)
  if (code === "ai_latency") return formatOpsDurationSeconds(value, locale)
  return formatOpsCount(value, locale)
}

export default function AdminOpsContent() {
  const t = useTranslations("AdminPortal.metricsAlerts")
  const locale = useLocale()

  const [draft, setDraft] = useState<OpsDateRangeInput>({})
  const [applied, setApplied] = useState<OpsDateRangeInput>({})
  const [usage, setUsage] = useState<AdminOpsUsage | null>(null)
  const [alerts, setAlerts] = useState<AdminOpsAlert[] | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [usageError, setUsageError] = useState<string | null>(null)
  const [alertsError, setAlertsError] = useState<string | null>(null)

  const draftRangeInvalid = isOpsRangeInvalid(draft)
  const apiFilters = useMemo(() => buildOpsApiFilters(applied), [applied])

  const load = useCallback(async () => {
    setIsLoading(true)
    setUsageError(null)
    setAlertsError(null)

    const [usageResult, alertsResult] = await Promise.allSettled([
      fetchAdminOpsUsage(apiFilters),
      fetchAdminOpsAlerts(),
    ])

    if (usageResult.status === "fulfilled") {
      setUsage(usageResult.value)
    } else {
      setUsage(null)
      setUsageError(
        getStatus(usageResult.reason) === 403
          ? t("errors.forbidden")
          : getApiErrorMessage(usageResult.reason) || t("errors.usage")
      )
    }

    if (alertsResult.status === "fulfilled") {
      setAlerts(alertsResult.value)
    } else {
      setAlerts(null)
      setAlertsError(
        getStatus(alertsResult.reason) === 403
          ? t("errors.forbidden")
          : getApiErrorMessage(alertsResult.reason) || t("errors.alerts")
      )
    }

    setIsLoading(false)
  }, [apiFilters, t])

  useEffect(() => {
    void load()
  }, [load])

  const handleApply = () => {
    if (draftRangeInvalid) return
    setApplied({ ...draft })
  }

  const handleClear = () => {
    setDraft({})
    setApplied({})
  }

  const chartData = useMemo(() => {
    if (!usage) return []
    return usage.series.map((item) => ({
      day: item.day,
      dayLabel: formatOpsUtcDay(item.day, locale),
      totalCalls: item.totalCalls,
      failedCalls: item.failedCalls,
      averageDurationSeconds: Number((item.averageDurationMs / 1000).toFixed(1)),
    }))
  }, [usage, locale])

  const resolveAlertLabel = (alert: AdminOpsAlert): string => {
    if (alert.code === "ai_failure_rate") return t("alerts.codes.ai_failure_rate")
    if (alert.code === "ai_latency") return t("alerts.codes.ai_latency")
    return alert.message || alert.code
  }

  const hasCalls = (usage?.totals.totalCalls ?? 0) > 0 && chartData.length > 0

  return (
    <AdminPageFrame labelledBy="portal-admin-ops-heading">
      <PortalPageHeader
        id="portal-admin-ops-heading"
        title={t("page.title")}
        description={t("page.description")}
        layout="split"
        contentClassName="max-w-3xl"
        actions={
          <Button
            type="button"
            variant="outline"
            className="py-2"
            onClick={() => void load()}
            disabled={isLoading}
          >
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
            {t("page.refresh")}
          </Button>
        }
      />

      <form
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          handleApply()
        }}
        aria-label={t("page.title")}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="ops-from" className="font-sans text-sm font-medium">
            {t("filters.from")}
          </label>
          <input
            id="ops-from"
            type="date"
            className={FIELD_CLASS}
            value={draft.dateFrom ?? ""}
            max={draft.dateTo || undefined}
            onChange={(e) => setDraft((d) => ({ ...d, dateFrom: e.target.value }))}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="ops-to" className="font-sans text-sm font-medium">
            {t("filters.to")}
          </label>
          <input
            id="ops-to"
            type="date"
            className={FIELD_CLASS}
            value={draft.dateTo ?? ""}
            min={draft.dateFrom || undefined}
            onChange={(e) => setDraft((d) => ({ ...d, dateTo: e.target.value }))}
          />
        </div>
        <div className="flex items-end gap-2">
          <Button
            type="submit"
            variant="primary"
            className="py-2"
            disabled={draftRangeInvalid || isLoading}
          >
            {t("filters.apply")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="py-2"
            onClick={handleClear}
            disabled={isLoading}
          >
            {t("filters.clear")}
          </Button>
        </div>
        {draftRangeInvalid ? (
          <p
            className="font-sans text-sm text-destructive sm:col-span-2 lg:col-span-3"
            role="alert"
          >
            {t("errors.invalidRange")}
          </p>
        ) : null}
      </form>

      {isLoading ? (
        <AdminLoadingState label={t("page.title")} testId="admin-ops-loading" />
      ) : (
        <>
          {usageError ? (
            <AdminErrorPanel
              message={usageError}
              onRetry={() => void load()}
              retryLabel={t("errors.retry")}
              ariaLabel={t("summary.ariaLabel")}
            />
          ) : usage ? (
            <>
              <section
                aria-label={t("summary.ariaLabel")}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
              >
                <SummaryTile
                  label={t("summary.totalCalls")}
                  value={formatOpsCount(usage.totals.totalCalls, locale)}
                  emphasis
                />
                <SummaryTile
                  label={t("summary.failedCalls")}
                  value={formatOpsCount(usage.totals.failedCalls, locale)}
                />
                <SummaryTile
                  label={t("summary.failureRate")}
                  value={formatOpsFailureRate(usage.totals.failureRate, locale)}
                />
                <SummaryTile
                  label={t("summary.averageDuration")}
                  value={formatOpsDurationSeconds(
                    usage.totals.averageDurationMs,
                    locale
                  )}
                />
                <SummaryTile
                  label={t("summary.maxDuration")}
                  value={formatOpsDurationSeconds(usage.totals.maxDurationMs, locale)}
                />
              </section>

              {!hasCalls ? (
                <AdminSurface aria-label={t("charts.callsTitle")}>
                  <AdminEmptyState
                    icon={Activity}
                    title={t("charts.emptyTitle")}
                    description={t("charts.emptyDescription")}
                  />
                </AdminSurface>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <AdminSurface aria-label={t("charts.callsTitle")}>
                    <h2 className="border-b border-border px-4 py-3 font-sans text-base font-semibold text-foreground">
                      {t("charts.callsTitle")}
                    </h2>
                    <div className="h-64 w-full p-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="dayLabel" />
                          <YAxis allowDecimals={false} />
                          <Tooltip />
                          <Legend />
                          <Bar
                            dataKey="totalCalls"
                            name={t("charts.callsTotal")}
                            fill={COLOR_TOTAL}
                            radius={[4, 4, 0, 0]}
                          />
                          <Bar
                            dataKey="failedCalls"
                            name={t("charts.callsFailed")}
                            fill={COLOR_FAILED}
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </AdminSurface>

                  <AdminSurface aria-label={t("charts.latencyTitle")}>
                    <h2 className="border-b border-border px-4 py-3 font-sans text-base font-semibold text-foreground">
                      {t("charts.latencyTitle")}
                    </h2>
                    <div className="h-64 w-full p-4">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="dayLabel" />
                          <YAxis unit=" s" />
                          <Tooltip />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="averageDurationSeconds"
                            name={t("charts.latencyAverage")}
                            stroke={COLOR_TOTAL}
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </AdminSurface>
                </div>
              )}
            </>
          ) : null}

          {alertsError ? (
            <AdminErrorPanel
              message={alertsError}
              onRetry={() => void load()}
              retryLabel={t("errors.retry")}
              ariaLabel={t("alerts.title")}
            />
          ) : alerts ? (
            <AdminSurface aria-label={t("alerts.ariaList")}>
              <h2 className="border-b border-border px-4 py-3 font-sans text-base font-semibold text-foreground">
                {t("alerts.title")}
              </h2>
              {alerts.length === 0 ? (
                <AdminEmptyState
                  icon={Bell}
                  title={t("alerts.emptyTitle")}
                  description={t("alerts.emptyDescription")}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className={ADMIN_THEAD_CLASS}>
                      <tr>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.alert")}
                        </th>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.status")}
                        </th>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.observed")}
                        </th>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.threshold")}
                        </th>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.openedAt")}
                        </th>
                        <th className={ADMIN_TH_CLASS}>
                          {t("alerts.columns.resolvedAt")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {alerts.map((alert) => {
                        const isOpen = alert.status === "open"
                        return (
                          <tr
                            key={`${alert.code}-${alert.openedAtUtc}-${alert.status}`}
                            className={ADMIN_TR_CLASS}
                          >
                            <td className={ADMIN_TD_CLASS}>
                              {resolveAlertLabel(alert)}
                            </td>
                            <td className={ADMIN_TD_CLASS}>
                              <span
                                className={
                                  isOpen
                                    ? "inline-flex items-center rounded-full bg-destructive/15 px-2.5 py-0.5 font-sans text-xs font-medium text-destructive"
                                    : "inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-sans text-xs font-medium text-muted-foreground"
                                }
                              >
                                {isOpen
                                  ? t("alerts.status.open")
                                  : t("alerts.status.resolved")}
                              </span>
                            </td>
                            <td className={ADMIN_TD_CLASS}>
                              {formatAlertMetric(
                                alert.code,
                                alert.observedValue,
                                locale
                              )}
                            </td>
                            <td className={ADMIN_TD_CLASS}>
                              {formatAlertMetric(
                                alert.code,
                                alert.threshold,
                                locale
                              )}
                            </td>
                            <td className={ADMIN_TD_CLASS}>
                              {formatOpsUtcTimestamp(alert.openedAtUtc, locale)}
                            </td>
                            <td className={ADMIN_TD_CLASS}>
                              {alert.resolvedAtUtc
                                ? formatOpsUtcTimestamp(
                                    alert.resolvedAtUtc,
                                    locale
                                  )
                                : "—"}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminSurface>
          ) : null}
        </>
      )}
    </AdminPageFrame>
  )
}

function SummaryTile({
  label,
  value,
  emphasis = false,
}: {
  label: string
  value: string
  emphasis?: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <p className="font-sans text-xs font-medium text-muted-foreground">
        {label}
      </p>
      <p
        className={
          emphasis
            ? "mt-1 font-sans text-2xl font-bold text-foreground"
            : "mt-1 font-sans text-xl font-semibold text-foreground"
        }
      >
        {value}
      </p>
    </div>
  )
}
