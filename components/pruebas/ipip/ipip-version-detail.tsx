"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { IpipVersionStatusBadge } from "@/components/pruebas/ipip/ipip-version-status-badge"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import {
  getIpipHttpStatus,
  getIpipInstrumentVersion,
  groupIpipItemsByScale,
  type IpipInstrumentVersionDetail,
} from "@/lib/api/admin-ipip-instruments"
import { getApiErrorMessage } from "@/lib/api-error"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

const ACTION_CLASS =
  "inline-flex h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const REVERSED_BADGE_CLASS =
  "inline-flex w-fit shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 font-sans text-xs font-medium text-amber-800"

interface IpipVersionDetailProps {
  instrumentId: string
  versionId: string
}

export function IpipVersionDetailScreen({
  instrumentId,
  versionId,
}: IpipVersionDetailProps) {
  const t = useTranslations("PruebasPortal.ipipCatalog")

  const [detail, setDetail] = useState<IpipInstrumentVersionDetail | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorKind, setErrorKind] = useState<"not_found" | "error" | null>(
    null,
  )
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const versionsHref = `${PRUEBAS_HOME_HREF}/catalogo-ipip/${instrumentId}`

  const load = useCallback(async () => {
    setIsLoading(true)
    setErrorKind(null)
    setErrorMessage(null)
    try {
      const row = await getIpipInstrumentVersion(instrumentId, versionId)
      setDetail(row)
    } catch (error) {
      setDetail(null)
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
  }, [instrumentId, t, versionId])

  useEffect(() => {
    void load()
  }, [load])

  const groups = useMemo(() => {
    if (!detail) return []
    return groupIpipItemsByScale(
      detail.scales,
      detail.items,
      t("labels.ungroupedScale"),
    )
  }, [detail, t])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-version-detail" title={t("title")} />
        <LoadingSkeleton rows={6} />
      </div>
    )
  }

  if (errorKind === "not_found") {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-version-detail" title={t("title")} />
        <ErrorState
          title={t("states.notFoundVersionTitle")}
          description={t("states.notFoundVersionDescription")}
          action={
            <Link href={versionsHref} className={ACTION_CLASS}>
              {t("labels.backToVersions")}
            </Link>
          }
        />
      </div>
    )
  }

  if (errorKind === "error" || !detail) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-ipip-version-detail" title={t("title")} />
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

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-ipip-version-detail"
        title={detail.versionLabel}
        description={t("labels.scaleRange", {
          min: detail.scaleMin,
          max: detail.scaleMax,
        })}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <IpipVersionStatusBadge
              status={detail.status}
              label={t(`status.${detail.status}`)}
            />
            <Link href={versionsHref} className={ACTION_CLASS}>
              {t("labels.backToVersions")}
            </Link>
          </div>
        }
      />

      <section
        aria-labelledby="ipip-instructions-heading"
        className="glass-card flex flex-col gap-3 rounded-2xl p-5 md:p-6"
      >
        <h2
          id="ipip-instructions-heading"
          className="font-display text-base font-semibold text-foreground"
        >
          {t("labels.instructions")}
        </h2>
        <p className="font-sans text-sm text-muted-foreground whitespace-pre-wrap">
          {detail.instructions}
        </p>
      </section>

      <section aria-labelledby="ipip-scales-heading" className="flex flex-col gap-4">
        <h2
          id="ipip-scales-heading"
          className="font-display text-lg font-semibold text-foreground"
        >
          {t("labels.scalesTitle")}
        </h2>
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="min-w-full divide-y divide-border font-sans text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.scale")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.code")}
                </th>
                <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                  {t("table.expectedItems")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-background">
              {[...detail.scales]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((scale) => (
                  <tr key={scale.key}>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {scale.displayName}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {scale.key}
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {scale.expectedItemCount}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="ipip-items-heading" className="flex flex-col gap-6">
        <h2
          id="ipip-items-heading"
          className="font-display text-lg font-semibold text-foreground"
        >
          {t("labels.itemsTitle")}
        </h2>

        {groups.map((group) => (
          <div key={group.key} className="flex flex-col gap-3">
            <h3 className="font-display text-base font-semibold text-foreground">
              {group.displayName}
              {group.scale ? (
                <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">
                  ({group.scale.key})
                </span>
              ) : null}
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="min-w-full divide-y divide-border font-sans text-sm">
                <thead className="bg-muted/40">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                      {t("table.itemCode")}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                      {t("table.prompt")}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                      {t("table.weight")}
                    </th>
                    <th scope="col" className="px-4 py-3 text-left font-medium text-muted-foreground">
                      {t("table.reverseScored")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-background">
                  {group.items.map((item) => (
                    <tr key={item.itemCode}>
                      <td className="px-4 py-3 font-mono text-xs text-foreground">
                        {item.itemCode}
                      </td>
                      <td className="px-4 py-3 text-foreground">{item.prompt}</td>
                      <td className="px-4 py-3 text-foreground">{item.weight}</td>
                      <td className="px-4 py-3">
                        {item.reverseScored ? (
                          <span
                            data-testid="ipip-item-reversed"
                            className={REVERSED_BADGE_CLASS}
                          >
                            {t("labels.reversed")}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {t("labels.notReversed")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
