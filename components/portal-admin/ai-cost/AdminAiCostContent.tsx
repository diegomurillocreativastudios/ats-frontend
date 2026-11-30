"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { ChevronDown, ChevronUp, CircleDollarSign, Info } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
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
import { AiCostModuleDetailPanel } from "@/components/portal-admin/ai-cost/AiCostModuleDetailPanel"
import { AiCostReportButton } from "@/components/portal-admin/ai-cost/AiCostReportButton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import { Button } from "@/components/ui/Button"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  fetchAdminCompaniesList,
  type AdminCompany,
} from "@/lib/api/admin-companies"
import {
  fetchAiCostMonthly,
  fetchAiCostOverview,
  type AiCostMonthly,
  type AiCostOverview,
} from "@/lib/api/admin-ai-cost"
import {
  buildAiCostApiFilters,
  buildAiCostReportFilters,
  formatAiCost,
  formatAiMonth,
  formatAiTokens,
  formatAiUtcDate,
  isAiCostRangeInvalid,
  type AiCostDateRangeInput,
} from "@/lib/ai-cost/ai-cost-format"

const FIELD_CLASS =
  "h-10 w-full rounded-md border border-input bg-background px-3 font-sans text-sm text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-vo-purple"

function getStatus(err: unknown): number {
  return typeof err === "object" && err !== null && "status" in err
    ? Number((err as { status?: number }).status)
    : 0
}

export default function AdminAiCostContent() {
  const t = useTranslations("AdminPortal.aiCost")
  const locale = useLocale()

  const [draft, setDraft] = useState<AiCostDateRangeInput>({})
  const [applied, setApplied] = useState<AiCostDateRangeInput>({})
  const [companies, setCompanies] = useState<AdminCompany[]>([])
  const [overview, setOverview] = useState<AiCostOverview | null>(null)
  const [monthly, setMonthly] = useState<AiCostMonthly | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [monthlyError, setMonthlyError] = useState<string | null>(null)
  const [openModule, setOpenModule] = useState<string | null>(null)
  const [snackbar, setSnackbar] = useState<{
    open: boolean
    variant: "success" | "error"
    message: string
  }>({ open: false, variant: "success", message: "" })

  const draftRangeInvalid = isAiCostRangeInvalid(draft)
  const apiFilters = useMemo(() => buildAiCostApiFilters(applied), [applied])
  const reportFilters = useMemo(() => buildAiCostReportFilters(applied), [applied])

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    setMonthlyError(null)
    setOpenModule(null)
    const [overviewResult, monthlyResult] = await Promise.allSettled([
      fetchAiCostOverview(apiFilters),
      fetchAiCostMonthly(apiFilters),
    ])

    if (overviewResult.status === "fulfilled") {
      setOverview(overviewResult.value)
    } else {
      setOverview(null)
      setError(
        getStatus(overviewResult.reason) === 403
          ? t("errors.forbidden")
          : getApiErrorMessage(overviewResult.reason) || t("errors.overview")
      )
    }

    if (monthlyResult.status === "fulfilled") {
      setMonthly(monthlyResult.value)
    } else {
      setMonthly(null)
      setMonthlyError(getApiErrorMessage(monthlyResult.reason) || t("errors.monthly"))
    }
    setIsLoading(false)
  }, [apiFilters, t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetchAdminCompaniesList({ pageSize: 100, includeInactive: true })
        if (!cancelled) setCompanies(res.items)
      } catch {
        // El filtro de empresa es opcional; sin catálogo la pantalla sigue operativa.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleApply = () => {
    if (draftRangeInvalid) return
    setApplied({ ...draft })
  }

  const handleClear = () => {
    setDraft({})
    setApplied({})
  }

  const currency = overview?.currency ?? monthly?.currency ?? "USD"
  const money = (value: number) => formatAiCost(value, currency, locale)
  const hasModules = (overview?.modules.length ?? 0) > 0

  return (
    <AdminPageFrame labelledBy="portal-admin-ai-cost-heading">
      <PortalPageHeader
        id="portal-admin-ai-cost-heading"
        title={t("page.title")}
        description={t("page.description")}
        layout="split"
        contentClassName="max-w-3xl"
        actions={
          <AiCostReportButton
            reportFilters={reportFilters}
            disabled={isLoading || error != null}
            onNotify={(variant, message) =>
              setSnackbar({ open: true, variant, message })
            }
          />
        }
      />

      <p
        className="flex items-start gap-2 font-sans text-sm text-muted-foreground"
        role="note"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {t("estimateNote")}
      </p>

      <form
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.5fr_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          handleApply()
        }}
        aria-label={t("page.title")}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="ai-cost-from" className="font-sans text-sm font-medium">
            {t("filters.from")}
          </label>
          <input
            id="ai-cost-from"
            type="date"
            className={FIELD_CLASS}
            value={draft.dateFrom ?? ""}
            max={draft.dateTo || undefined}
            onChange={(e) => setDraft((d) => ({ ...d, dateFrom: e.target.value }))}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="ai-cost-to" className="font-sans text-sm font-medium">
            {t("filters.to")}
          </label>
          <input
            id="ai-cost-to"
            type="date"
            className={FIELD_CLASS}
            value={draft.dateTo ?? ""}
            min={draft.dateFrom || undefined}
            onChange={(e) => setDraft((d) => ({ ...d, dateTo: e.target.value }))}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="ai-cost-company" className="font-sans text-sm font-medium">
            {t("filters.company")}
          </label>
          <select
            id="ai-cost-company"
            className={FIELD_CLASS}
            value={draft.companyId ?? ""}
            onChange={(e) => setDraft((d) => ({ ...d, companyId: e.target.value }))}
          >
            <option value="">{t("filters.allCompanies")}</option>
            {companies.map((company) => (
              <option key={company.companyId} value={company.companyId}>
                {company.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <Button type="submit" variant="primary" className="py-2" disabled={draftRangeInvalid}>
            {t("filters.apply")}
          </Button>
          <Button type="button" variant="outline" className="py-2" onClick={handleClear}>
            {t("filters.clear")}
          </Button>
        </div>
        {draftRangeInvalid ? (
          <p className="font-sans text-sm text-destructive sm:col-span-2 lg:col-span-4" role="alert">
            {t("errors.invalidRange")}
          </p>
        ) : null}
      </form>

      {isLoading ? (
        <AdminLoadingState label={t("modules.title")} testId="ai-cost-loading" />
      ) : error ? (
        <AdminErrorPanel
          message={error}
          onRetry={() => void load()}
          retryLabel={t("errors.retry")}
          ariaLabel={t("modules.title")}
        />
      ) : overview ? (
        <>
          <section
            aria-label={t("summary.totalCost")}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            <SummaryTile
              label={t("summary.totalCost")}
              value={money(overview.totalEstimatedCost)}
              emphasis
            />
            <SummaryTile
              label={t("summary.totalCalls")}
              value={formatAiTokens(overview.totalCalls, locale)}
            />
            <SummaryTile
              label={t("summary.totalTokens")}
              value={formatAiTokens(overview.totalTokens, locale)}
              caption={`${t("summary.period")}: ${formatAiUtcDate(overview.fromUtc, locale)} – ${formatAiUtcDate(overview.toUtc, locale)}`}
            />
          </section>

          <AdminSurface aria-label={t("modules.ariaList")}>
            <h2 className="border-b border-border px-4 py-3 font-sans text-base font-semibold text-foreground">
              {t("modules.title")}
            </h2>
            {!hasModules ? (
              <AdminEmptyState
                icon={CircleDollarSign}
                title={t("modules.empty")}
              />
            ) : (
              <ul>
                {overview.modules.map((mod) => {
                  const isOpen = openModule === mod.module
                  const panelId = `ai-cost-panel-${mod.module}`
                  return (
                    <li key={mod.module} className="border-b border-border last:border-0">
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="min-w-0">
                          <p className="font-sans text-sm font-medium text-foreground">
                            {mod.label}
                          </p>
                          <p className="font-sans text-xs text-muted-foreground">
                            {t("modules.calls", { count: formatAiTokens(mod.totalCalls, locale) })}
                            {mod.failedCalls > 0
                              ? ` · ${t("modules.failed", { count: formatAiTokens(mod.failedCalls, locale) })}`
                              : ""}
                            {` · ${formatAiTokens(mod.totalTokens, locale)} ${t("detail.colTokens").toLowerCase()}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-sans text-sm font-semibold tabular-nums text-foreground">
                            {money(mod.estimatedCost)}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            className="px-3 py-2"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() => setOpenModule(isOpen ? null : mod.module)}
                          >
                            {isOpen ? t("modules.hide") : t("modules.details")}
                            {isOpen ? (
                              <ChevronUp className="h-4 w-4" aria-hidden />
                            ) : (
                              <ChevronDown className="h-4 w-4" aria-hidden />
                            )}
                          </Button>
                        </div>
                      </div>
                      {isOpen ? (
                        <div id={panelId}>
                          <AiCostModuleDetailPanel
                            module={mod.module}
                            label={mod.label}
                            filters={apiFilters}
                          />
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </AdminSurface>

          <AdminSurface aria-label={t("monthly.title")}>
            <h2 className="border-b border-border px-4 py-3 font-sans text-base font-semibold text-foreground">
              {t("monthly.title")}
            </h2>
            {monthlyError ? (
              <p className="px-4 py-4 font-sans text-sm text-destructive" role="alert">
                {monthlyError}
              </p>
            ) : !monthly || monthly.items.length === 0 ? (
              <p className="px-4 py-4 font-sans text-sm text-muted-foreground">
                {t("monthly.empty")}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-sans text-sm">
                  <thead className={ADMIN_THEAD_CLASS}>
                    <tr>
                      <th className={ADMIN_TH_CLASS}>{t("monthly.colMonth")}</th>
                      <th className={ADMIN_TH_CLASS}>{t("monthly.colCompany")}</th>
                      <th className={`${ADMIN_TH_CLASS} text-right`}>{t("monthly.colCalls")}</th>
                      <th className={`${ADMIN_TH_CLASS} text-right`}>{t("monthly.colTokens")}</th>
                      <th className={`${ADMIN_TH_CLASS} text-right`}>{t("monthly.colCost")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.items.map((item, index) => (
                      <tr key={`${item.month}-${item.companyId ?? "platform"}-${index}`} className={ADMIN_TR_CLASS}>
                        <td className={ADMIN_TD_CLASS}>{formatAiMonth(item.month, locale)}</td>
                        <td className={ADMIN_TD_CLASS}>
                          {item.companyName ?? t("monthly.platform")}
                        </td>
                        <td className={`${ADMIN_TD_CLASS} text-right tabular-nums`}>
                          {formatAiTokens(item.totalCalls, locale)}
                        </td>
                        <td className={`${ADMIN_TD_CLASS} text-right tabular-nums`}>
                          {formatAiTokens(item.totalTokens, locale)}
                        </td>
                        <td className={`${ADMIN_TD_CLASS} text-right tabular-nums`}>
                          {formatAiCost(item.estimatedCost, monthly.currency, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminSurface>
        </>
      ) : null}

      <Snackbar
        open={snackbar.open}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        variant={snackbar.variant}
        message={snackbar.message}
      />
    </AdminPageFrame>
  )
}

function SummaryTile({
  label,
  value,
  caption,
  emphasis = false,
}: {
  label: string
  value: string
  caption?: string
  emphasis?: boolean
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <p className="font-sans text-sm text-muted-foreground">{label}</p>
      <p
        className={`mt-1 font-sans font-semibold tabular-nums text-foreground ${
          emphasis ? "text-2xl" : "text-xl"
        }`}
      >
        {value}
      </p>
      {caption ? (
        <p className="mt-1 font-sans text-xs text-muted-foreground">{caption}</p>
      ) : null}
    </div>
  )
}
