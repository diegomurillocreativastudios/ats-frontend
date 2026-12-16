"use client"

import { useEffect, useState } from "react"
import { FileDown, Loader2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { Button } from "@/components/ui/Button"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  AiCostReportError,
  generateAiCostReport,
  resolveAiCostTemplateId,
} from "@/lib/ai-cost/generate-ai-cost-report"

interface AiCostReportButtonProps {
  /** Filtros del preview: clientId, dateFrom, dateTo (yyyy-MM-dd). */
  reportFilters: Record<string, string>
  disabled?: boolean
  onNotify: (variant: "success" | "error", message: string) => void
}

type TemplateState = "checking" | "ready" | "missing"

export function AiCostReportButton({
  reportFilters,
  disabled = false,
  onNotify,
}: AiCostReportButtonProps) {
  const t = useTranslations("AdminPortal.aiCost.report")
  const locale = useLocale()
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [templateState, setTemplateState] = useState<TemplateState>("checking")
  const [isGenerating, setIsGenerating] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const id = await resolveAiCostTemplateId()
        if (cancelled) return
        setTemplateId(id)
        setTemplateState(id ? "ready" : "missing")
      } catch {
        if (cancelled) return
        setTemplateState("missing")
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const handleGenerate = async () => {
    if (!templateId || isGenerating) return
    setIsGenerating(true)
    try {
      const result = await generateAiCostReport({
        templateId,
        filters: reportFilters,
        locale,
      })
      onNotify(result.savedToHistory ? "success" : "error", result.savedToHistory ? t("success") : t("historyWarning"))
    } catch (err: unknown) {
      console.error("[AI cost report]", err)
      if (err instanceof AiCostReportError) {
        onNotify(
          "error",
          err.code === "templateMissing"
            ? t("missingTemplate")
            : err.code === "templateInvalid"
              ? t("templateInvalid")
              : t("error")
        )
      } else {
        const status =
          typeof err === "object" && err !== null && "status" in err
            ? Number((err as { status?: number }).status)
            : 0
        onNotify(
          "error",
          status === 403 ? t("forbidden") : getApiErrorMessage(err) || t("error")
        )
      }
    } finally {
      setIsGenerating(false)
    }
  }

  const isMissing = templateState === "missing"
  const isChecking = templateState === "checking"

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button
        type="button"
        variant="primary"
        onClick={() => void handleGenerate()}
        disabled={disabled || isMissing || isChecking}
        loading={isGenerating}
        aria-describedby={isMissing ? "ai-cost-report-missing" : undefined}
      >
        {isChecking ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : isGenerating ? null : (
          <FileDown className="h-4 w-4" aria-hidden />
        )}
        {isGenerating ? t("generating") : isChecking ? t("checking") : t("generate")}
      </Button>
      {isMissing ? (
        <p
          id="ai-cost-report-missing"
          className="max-w-sm font-sans text-xs text-muted-foreground sm:text-right"
          role="status"
        >
          {t("missingTemplate")}
        </p>
      ) : null}
    </div>
  )
}
