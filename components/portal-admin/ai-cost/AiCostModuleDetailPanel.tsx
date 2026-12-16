"use client"

import { useCallback, useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import {
  ADMIN_TD_CLASS,
  ADMIN_TH_CLASS,
  ADMIN_THEAD_CLASS,
  ADMIN_TR_CLASS,
  AdminErrorPanel,
  AdminLoadingState,
} from "@/components/portal-admin/admin-page-chrome"
import { Button } from "@/components/ui/Button"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  AI_COST_DETAIL_PAGE_SIZE_DEFAULT,
  fetchAiCostModuleDetail,
  type AiCostFilters,
  type AiCostModuleDetail,
} from "@/lib/api/admin-ai-cost"
import {
  formatAiCost,
  formatAiTokens,
  formatAiUtcDate,
} from "@/lib/ai-cost/ai-cost-format"

interface AiCostModuleDetailPanelProps {
  module: string
  label: string
  filters: AiCostFilters
}

export function AiCostModuleDetailPanel({
  module,
  label,
  filters,
}: AiCostModuleDetailPanelProps) {
  const t = useTranslations("AdminPortal.aiCost")
  const locale = useLocale()
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState<AiCostModuleDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    async (targetPage: number) => {
      setIsLoading(true)
      setError(null)
      try {
        const result = await fetchAiCostModuleDetail(module, filters, {
          page: targetPage,
          pageSize: AI_COST_DETAIL_PAGE_SIZE_DEFAULT,
        })
        setDetail(result)
      } catch (err: unknown) {
        setError(getApiErrorMessage(err) || t("errors.detail"))
      } finally {
        setIsLoading(false)
      }
    },
    [filters, module, t]
  )

  useEffect(() => {
    void load(page)
  }, [load, page])

  if (isLoading && !detail) {
    return <AdminLoadingState label={t("detail.title", { module: label })} className="py-8" />
  }

  if (error) {
    return (
      <AdminErrorPanel
        message={error}
        onRetry={() => void load(page)}
        retryLabel={t("errors.retry")}
        ariaLabel={t("detail.title", { module: label })}
      />
    )
  }

  if (!detail) return null

  const totalPages = Math.max(
    1,
    Math.ceil(detail.totalItems / Math.max(1, detail.pageSize))
  )

  return (
    <div
      className="flex flex-col gap-3 border-t border-border bg-muted/20 p-4"
      aria-busy={isLoading || undefined}
      data-testid={`ai-cost-detail-${module}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 font-sans text-sm">
        <span className="text-muted-foreground">
          {t("detail.units", { count: formatAiTokens(detail.totalItems, locale) })}
        </span>
        <span className="font-medium text-foreground">
          {t("detail.moduleTotal")}:{" "}
          {formatAiCost(detail.totalEstimatedCost, detail.currency, locale)}
        </span>
      </div>

      {detail.items.length === 0 ? (
        <p className="font-sans text-sm text-muted-foreground">{t("detail.empty")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full border-collapse text-left font-sans text-sm">
            <thead className={ADMIN_THEAD_CLASS}>
              <tr>
                <th className={ADMIN_TH_CLASS}>{t("detail.colTitle")}</th>
                <th className={ADMIN_TH_CLASS}>{t("detail.colCompany")}</th>
                <th className={ADMIN_TH_CLASS}>{t("detail.colActor")}</th>
                <th className={ADMIN_TH_CLASS}>{t("detail.colDate")}</th>
                <th className={`${ADMIN_TH_CLASS} text-right`}>{t("detail.colTokens")}</th>
                <th className={`${ADMIN_TH_CLASS} text-right`}>{t("detail.colCost")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((item, index) => (
                <tr
                  key={`${item.referenceType}-${item.referenceId ?? "none"}-${index}`}
                  className={ADMIN_TR_CLASS}
                >
                  <td className={ADMIN_TD_CLASS}>{item.title}</td>
                  <td className={ADMIN_TD_CLASS}>
                    {item.companyName ?? t("detail.platform")}
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    {item.actorName ?? t("detail.system")}
                  </td>
                  <td className={ADMIN_TD_CLASS}>
                    {formatAiUtcDate(item.lastUsedAtUtc, locale)}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} text-right tabular-nums`}>
                    {formatAiTokens(item.totalTokens, locale)}
                  </td>
                  <td className={`${ADMIN_TD_CLASS} text-right tabular-nums`}>
                    {formatAiCost(item.estimatedCost, detail.currency, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <nav
          className="flex items-center justify-end gap-2 font-sans text-sm"
          aria-label={t("detail.title", { module: label })}
        >
          <Button
            type="button"
            variant="outline"
            className="px-3 py-2"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {t("detail.previous")}
          </Button>
          <span className="text-muted-foreground">
            {t("detail.pageOf", { page: detail.page, pages: totalPages })}
          </span>
          <Button
            type="button"
            variant="outline"
            className="px-3 py-2"
            disabled={page >= totalPages || isLoading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            {t("detail.next")}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Button>
        </nav>
      ) : null}
    </div>
  )
}
