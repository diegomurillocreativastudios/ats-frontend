"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import {
  listIpipInstruments,
  type IpipInstrumentSummary,
} from "@/lib/api/admin-ipip-instruments"
import { getApiErrorMessage } from "@/lib/api-error"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const RETRY_CLASS =
  "inline-flex h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

export function IpipInstrumentsList() {
  const t = useTranslations("PruebasPortal.ipipCatalog")

  const [rows, setRows] = useState<IpipInstrumentSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const instruments = await listIpipInstruments()
      setRows(instruments)
    } catch (error) {
      setRows([])
      setLoadError(getApiErrorMessage(error) || t("states.errorDescription"))
    } finally {
      setIsLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-ipip-instruments"
          title={t("title")}
          description={t("description")}
        />
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-ipip-instruments"
          title={t("title")}
          description={t("description")}
        />
        <ErrorState
          title={t("states.errorTitle")}
          description={loadError}
          action={
            <button type="button" className={RETRY_CLASS} onClick={() => void load()}>
              {t("states.retry")}
            </button>
          }
        />
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-ipip-instruments"
          title={t("title")}
          description={t("description")}
        />
        <EmptyState
          title={t("states.emptyTitle")}
          description={t("states.emptyDescription")}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-ipip-instruments"
        title={t("title")}
        description={t("description")}
      />

      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="min-w-full divide-y divide-border font-sans text-sm">
          <thead className="bg-muted/40">
            <tr>
              <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                {t("table.code")}
              </th>
              <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                {t("table.name")}
              </th>
              <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                {t("table.latestVersion")}
              </th>
              <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                {t("table.versionCount")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-background">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-muted/30">
                <td className="px-4 py-3 font-mono text-xs text-foreground">
                  {row.code}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`${PRUEBAS_HOME_HREF}/catalogo-ipip/${row.id}`}
                    className="font-medium text-foreground underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                    aria-label={t("table.openInstrument", { name: row.name })}
                  >
                    {row.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {row.latestPublishedVersionLabel ?? t("labels.unpublished")}
                </td>
                <td className="px-4 py-3 text-foreground">{row.versionCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
