"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"

import { IpipVersionStatusBadge } from "@/components/pruebas/ipip/ipip-version-status-badge"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import {
  getIpipHttpStatus,
  listIpipInstrumentVersions,
  listIpipInstruments,
  truncateContentHash,
  type IpipInstrumentSummary,
  type IpipInstrumentVersionSummary,
} from "@/lib/api/admin-ipip-instruments"
import { getApiErrorMessage } from "@/lib/api-error"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const ACTION_CLASS =
  "inline-flex h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

interface IpipVersionsListProps {
  instrumentId: string
}

export function IpipVersionsList({ instrumentId }: IpipVersionsListProps) {
  const t = useTranslations("PruebasPortal.ipipCatalog")
  const locale = useLocale()

  const [instrument, setInstrument] = useState<IpipInstrumentSummary | null>(
    null,
  )
  const [versions, setVersions] = useState<IpipInstrumentVersionSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorKind, setErrorKind] = useState<"not_found" | "error" | null>(
    null,
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const catalogHref = `${PRUEBAS_HOME_HREF}/catalogo-ipip`

  const load = useCallback(async () => {
    setIsLoading(true)
    setErrorKind(null)
    setErrorMessage(null)
    try {
      const [instruments, versionRows] = await Promise.all([
        listIpipInstruments(),
        listIpipInstrumentVersions(instrumentId),
      ])
      const match = instruments.find((row) => row.id === instrumentId) ?? null
      setInstrument(match)
      setVersions(versionRows)
    } catch (error) {
      setInstrument(null)
      setVersions([])
      const status = getIpipHttpStatus(error)
      if (status === 404) {
        setErrorKind("not_found")
      } else {
        setErrorKind("error")
        setErrorMessage(
          getApiErrorMessage(error) || t("states.errorDescription"),
        )
      }
    } finally {
      setIsLoading(false)
    }
  }, [instrumentId, t])

  useEffect(() => {
    void load()
  }, [load])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-versions" title={t("title")} />
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (errorKind === "not_found") {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-versions" title={t("title")} />
        <ErrorState
          title={t("states.notFoundInstrumentTitle")}
          description={t("states.notFoundInstrumentDescription")}
          action={
            <Link href={catalogHref} className={ACTION_CLASS}>
              {t("labels.backToInstruments")}
            </Link>
          }
        />
      </div>
    )
  }

  if (errorKind === "error") {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-versions" title={t("title")} />
        <ErrorState
          title={t("states.errorTitle")}
          description={errorMessage ?? t("states.errorDescription")}
          action={
            <button type="button" className={ACTION_CLASS} onClick={() => void load()}>
              {t("states.retry")}
            </button>
          }
        />
      </div>
    )
  }

  const title = instrument?.name ?? t("title")
  const description = instrument
    ? t("labels.instrumentMeta", {
        code: instrument.code,
        count: instrument.versionCount,
      })
    : undefined

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-ipip-versions"
        title={title}
        description={description}
        actions={
          <Link href={catalogHref} className={ACTION_CLASS}>
            {t("labels.backToInstruments")}
          </Link>
        }
      />

      {versions.length === 0 ? (
        <EmptyState
          title={t("states.emptyVersionsTitle")}
          description={t("states.emptyVersionsDescription")}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="min-w-full divide-y divide-border font-sans text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.versionLabel")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.status")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.itemCount")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.publishedAt")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.contentHash")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.materialized")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-background">
              {versions.map((version) => (
                <tr key={version.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link
                      href={`${catalogHref}/${instrumentId}/versiones/${version.id}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                      aria-label={t("table.openVersion", {
                        label: version.versionLabel,
                      })}
                    >
                      {version.versionLabel}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <IpipVersionStatusBadge
                      status={version.status}
                      label={t(`status.${version.status}`)}
                    />
                  </td>
                  <td className="px-4 py-3 text-foreground">{version.itemCount}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {version.publishedAtUtc
                      ? formatMockDate(version.publishedAtUtc, locale)
                      : t("labels.noDate")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="font-mono text-xs text-muted-foreground"
                      title={version.contentHash}
                    >
                      {truncateContentHash(version.contentHash)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {version.assessmentTestId
                      ? t("labels.materializedYes")
                      : t("labels.materializedNo")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
