"use client"

import { useCallback, useState } from "react"
import { useTranslations } from "next-intl"
import { FileSpreadsheet, Loader2 } from "lucide-react"
import { exportXlsx, type ExportXlsxParams } from "@/lib/export/export-xlsx"

export interface ExportXlsxButtonProps {
  /** Ruta del backend, p. ej. `/api/recruiter/candidates/all/export`. */
  endpoint: string
  /** Filtros aplicados (sin page ni pageSize). */
  params: ExportXlsxParams
  disabled?: boolean
  /** Mensaje para un 404 (solo candidatos de vacante). */
  notFoundMessage?: string
  className?: string
}

const baseButtonClass =
  "inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"

export function ExportXlsxButton({
  endpoint,
  params,
  disabled = false,
  notFoundMessage,
  className = "",
}: ExportXlsxButtonProps) {
  const t = useTranslations("RecruiterPortal.export")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleClick = useCallback(async () => {
    if (disabled || busy) return
    setBusy(true)
    setError(null)
    try {
      await exportXlsx(endpoint, params, {
        messages: {
          invalidFilters: t("errors.invalidFilters"),
          notFound: notFoundMessage,
          generic: t("errors.generic"),
        },
      })
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : t("errors.generic"))
    } finally {
      setBusy(false)
    }
  }, [busy, disabled, endpoint, notFoundMessage, params, t])

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => {
          void handleClick()
        }}
        disabled={disabled || busy}
        className={[baseButtonClass, className].filter(Boolean).join(" ")}
        aria-busy={busy || undefined}
        aria-label={t("aria")}
        title={t("tooltip")}
      >
        {busy ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-vo-purple" aria-hidden />
        ) : (
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-vo-purple" aria-hidden />
        )}
        {busy ? t("exporting") : t("button")}
      </button>
      {error ? (
        <p className="max-w-xs font-sans text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
