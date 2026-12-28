"use client"

import type { ReactNode } from "react"
import { useCallback, useEffect, useId, useRef, useState } from "react"
import { FileDown, Loader2 } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { TechnicalSheetLoadingState } from "@/components/rrhh/technical-sheet/technical-sheet-loading-state"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  downloadCandidateProfileTechnicalSheetPdf,
  downloadTechnicalSheetPdfFromNextRoute,
  fetchTechnicalSheetDisplayCopy,
  fetchTechnicalSheetJson,
  slugifyVacancyForFilename,
  type TechnicalSheetPayload,
} from "@/lib/api/technical-sheet"
import {
  applyNormalizedOnlyTitleCase,
  applyTechnicalSheetDisplayCopyFields,
  type TechnicalSheetDisplayCopyResponse,
} from "@/lib/technical-sheet/apply-technical-sheet-display-copy"
import {
  isAbortError,
  resolveProofreadNotice,
} from "@/lib/technical-sheet/resolve-proofread-notice"
import { paginateTechnicalSheetArticleToPageBodies } from "@/lib/technical-sheet/paginate-technical-sheet-article-dom"
import { buildPaginatedTechnicalSheetSrcDoc } from "@/lib/technical-sheet/build-paginated-technical-sheet-src-doc"
import { fetchVisibleLogoDataUriClient } from "@/lib/technical-sheet/fetch-visible-logo-data-uri-client"
import { fetchVacancyCompanyBrandForTechnicalSheet } from "@/lib/technical-sheet/fetch-vacancy-company-brand-client"
import { renderTechnicalSheetSchemaToHtml } from "@/lib/technical-sheet/schema/render-technical-sheet-schema-to-html"
import { resolveTechnicalSheetSchema } from "@/lib/technical-sheet/schema/technical-sheet-schema"
import {
  buildTechnicalSheetPageHtml,
  type TechnicalSheetCompanyBrandHeader,
} from "@/lib/technical-sheet/technical-sheet-page-shell"
import { TECHNICAL_SHEET_CONTENT_AVAILABLE_HEIGHT_PX } from "@/lib/technical-sheet/technical-sheet-page-constants"
import { buildTechnicalSheetTemplateContext } from "@/lib/technical-sheet/template-interpolate"
import { mergeRecruiterGuideIntoTechnicalSheetPayload } from "@/lib/technical-sheet/merge-recruiter-guide-into-payload"
import type { RecruiterGuide } from "@/lib/vacancies/recruiter-guide"
import {
  fetchTemplatesList,
  findTechnicalSheetDocumentTemplate,
} from "@/lib/templates/technical-sheet-template"

export interface TechnicalSheetPanelProps {
  enabled: boolean
  candidateProfileId: string
  /**
   * Vacancy sheet mode. Required when `payload` is omitted.
   * Profile sheet mode: omit and pass `payload` instead.
   */
  vacancyId?: string
  vacancyTitle?: string | null
  candidateLabel?: string | null
  /**
   * Pre-built payload from the recruiter candidate profile (no vacancy fetch).
   * PDF still re-loads the profile on the server.
   */
  payload?: TechnicalSheetPayload | null
  /**
   * From vacancy detail (`applicants` / match). Sheet JSON has no match block;
   * merge into payload before template context when present.
   */
  recruiterGuide?: RecruiterGuide | null
  variant?: "modal" | "page"
  className?: string
  headerEnd?: ReactNode
  /** Fired when display-copy persisted corrections (`applied` / `partial`). */
  onDisplayCopySaved?: () => void
}

interface SheetPreviewMeta {
  header: {
    fullName: string
    address: string
    englishLevel: string
  }
  logoUrl: string
  companyBrand: TechnicalSheetCompanyBrandHeader | null
}

export function TechnicalSheetPanel({
  enabled,
  vacancyId,
  candidateProfileId,
  vacancyTitle,
  candidateLabel,
  payload: providedPayload = null,
  recruiterGuide = null,
  variant = "modal",
  className = "",
  headerEnd = null,
  onDisplayCopySaved,
}: TechnicalSheetPanelProps) {
  const t = useTranslations("RecruiterPortal.technicalSheet")
  const locale = useLocale()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const previewScrollRef = useRef<HTMLDivElement>(null)
  const onDisplayCopySavedRef = useRef(onDisplayCopySaved)
  onDisplayCopySavedRef.current = onDisplayCopySaved
  const [templateHtml, setTemplateHtml] = useState<string | null>(null)
  const [previewMeta, setPreviewMeta] = useState<SheetPreviewMeta | null>(null)
  const [paginatedSrcDoc, setPaginatedSrcDoc] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proofreadNotice, setProofreadNotice] = useState<string | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfActionError, setPdfActionError] = useState<string | null>(null)

  const isProfileSheet = providedPayload != null

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const cid = candidateProfileId?.trim()
      if (!cid) return
      if (!isProfileSheet && !vacancyId?.trim()) return

      const alive = () => !(signal?.aborted ?? false)

      setLoading(true)
      setError(null)
      setProofreadNotice(null)
      setTemplateHtml(null)
      setPreviewMeta(null)
      setPaginatedSrcDoc(null)
      try {
        const listPromise = fetchTemplatesList({ documentOnly: true })
        const companyBrandPromise =
          !isProfileSheet && vacancyId?.trim()
            ? fetchVacancyCompanyBrandForTechnicalSheet(vacancyId.trim())
            : Promise.resolve(null)

        let displayCopy: TechnicalSheetDisplayCopyResponse | null = null
        let displayCopyErrorStatus = 0
        try {
          displayCopy = await fetchTechnicalSheetDisplayCopy(cid, { signal })
        } catch (displayErr: unknown) {
          if (isAbortError(displayErr) || !alive()) return
          displayCopyErrorStatus =
            typeof displayErr === "object" &&
            displayErr !== null &&
            "status" in displayErr
              ? Number((displayErr as { status?: number }).status)
              : 0
          if (displayCopyErrorStatus === 403) {
            setError(t("errors.forbidden"))
            return
          }
          if (displayCopyErrorStatus === 404 && isProfileSheet) {
            setError(t("errors.generic"))
            return
          }
          if (displayCopyErrorStatus === 404 && !isProfileSheet) {
            // Vacancy sheet still loads via technical-sheet JSON; map 404 there.
          } else if (displayCopyErrorStatus === 429) {
            setProofreadNotice(resolveProofreadNotice(t, "quota"))
          } else if (displayCopyErrorStatus !== 404) {
            setProofreadNotice(resolveProofreadNotice(t, "unavailable"))
          }
        }

        if (!alive()) return

        let payload: TechnicalSheetPayload
        if (isProfileSheet) {
          payload = providedPayload as TechnicalSheetPayload
          if (displayCopy) {
            if (
              displayCopy.status === "cached" ||
              displayCopy.status === "applied" ||
              displayCopy.status === "partial"
            ) {
              payload = applyTechnicalSheetDisplayCopyFields(
                payload,
                displayCopy.fields
              )
            } else if (displayCopy.status === "normalized_only") {
              payload = applyTechnicalSheetDisplayCopyFields(
                payload,
                displayCopy.fields
              )
              payload = applyNormalizedOnlyTitleCase(payload)
              setProofreadNotice(resolveProofreadNotice(t, "unavailable"))
            }
            if (displayCopy.status === "partial") {
              setProofreadNotice(resolveProofreadNotice(t, "partial"))
            }
            if (
              displayCopy.status === "applied" ||
              displayCopy.status === "partial"
            ) {
              onDisplayCopySavedRef.current?.()
            }
          } else if (
            displayCopyErrorStatus === 429 ||
            (displayCopyErrorStatus !== 0 &&
              displayCopyErrorStatus !== 403 &&
              displayCopyErrorStatus !== 404)
          ) {
            // Soft fail: title-case only; never treat profile as saved.
            payload = applyNormalizedOnlyTitleCase(payload)
          }
        } else {
          // Vacancy: proofread first (may persist profile), then load filtered sheet JSON.
          if (displayCopy?.status === "partial") {
            setProofreadNotice(resolveProofreadNotice(t, "partial"))
          } else if (displayCopy?.status === "normalized_only") {
            setProofreadNotice(resolveProofreadNotice(t, "unavailable"))
          }
          if (
            displayCopy &&
            (displayCopy.status === "applied" || displayCopy.status === "partial")
          ) {
            onDisplayCopySavedRef.current?.()
          }
          try {
            payload = await fetchTechnicalSheetJson(vacancyId!.trim(), cid)
          } catch (sheetErr: unknown) {
            if (isAbortError(sheetErr) || !alive()) return
            const sheetStatus =
              typeof sheetErr === "object" &&
              sheetErr !== null &&
              "status" in sheetErr
                ? Number((sheetErr as { status?: number }).status)
                : 0
            if (sheetStatus === 404) {
              setError(t("errors.notPosted"))
              return
            }
            if (sheetStatus === 403) {
              setError(t("errors.forbidden"))
              return
            }
            throw sheetErr
          }
          if (!alive()) return
          if (displayCopy?.status === "normalized_only") {
            payload = applyNormalizedOnlyTitleCase(payload)
          } else if (
            !displayCopy &&
            (displayCopyErrorStatus === 429 ||
              (displayCopyErrorStatus !== 0 &&
                displayCopyErrorStatus !== 403 &&
                displayCopyErrorStatus !== 404))
          ) {
            payload = applyNormalizedOnlyTitleCase(payload)
          }
        }

        if (!alive()) return

        const [list, companyBrand] = await Promise.all([
          listPromise,
          companyBrandPromise,
        ])
        if (!alive()) return
        const picked = findTechnicalSheetDocumentTemplate(list)
        const rawTemplate = picked?.contentTemplate?.trim() ?? ""
        if (!picked || rawTemplate === "") {
          setError(t("errors.noTemplate"))
          return
        }
        const windowOrigin =
          typeof window !== "undefined"
            ? window.location.origin.replace(/\/$/, "")
            : ""
        const publicBase = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(
          /\/$/,
          ""
        )
        const origin = windowOrigin || publicBase
        const logoUrl = origin
          ? await fetchVisibleLogoDataUriClient(origin)
          : ""
        if (!alive()) return
        const sheetPayload = mergeRecruiterGuideIntoTechnicalSheetPayload(
          payload,
          recruiterGuide
        )
        const ctx = buildTechnicalSheetTemplateContext(sheetPayload, {
          vacancyTitleFallback: isProfileSheet ? null : (vacancyTitle ?? null),
          logoUrl,
        })
        const headerRecord = ctx.header as Record<string, unknown> | undefined
        const sheetFullName = String(headerRecord?.fullName ?? "").trim()
        setPreviewMeta({
          header: {
            fullName: sheetFullName,
            address: String(headerRecord?.address ?? ""),
            englishLevel: String(headerRecord?.englishLevel ?? ""),
          },
          logoUrl: String(ctx.logoUrl ?? ""),
          companyBrand: companyBrand
            ? {
                name: companyBrand.name,
                logoDataUri: companyBrand.logoDataUri,
              }
            : null,
        })
        // Vacancy kanban (and stale labels): refresh parent when sheet name differs
        // from the chrome label — includes display-copy `cached` after a prior heal.
        const label = candidateLabel != null ? String(candidateLabel).trim() : ""
        if (
          !isProfileSheet &&
          sheetFullName !== "" &&
          label !== "" &&
          sheetFullName !== label
        ) {
          onDisplayCopySavedRef.current?.()
        }
        const { schema } = resolveTechnicalSheetSchema(rawTemplate)
        setTemplateHtml(renderTechnicalSheetSchemaToHtml(schema, ctx))
      } catch (err: unknown) {
        if (isAbortError(err) || !alive()) return
        const status =
          typeof err === "object" && err !== null && "status" in err
            ? Number((err as { status?: number }).status)
            : 0
        if (status === 404) {
          setError(isProfileSheet ? t("errors.generic") : t("errors.notPosted"))
        } else if (status === 403) {
          setError(t("errors.forbidden"))
        } else {
          setError(getApiErrorMessage(err) || t("errors.generic"))
        }
      } finally {
        if (alive()) setLoading(false)
      }
    },
    [
      vacancyId,
      candidateProfileId,
      vacancyTitle,
      candidateLabel,
      providedPayload,
      recruiterGuide,
      isProfileSheet,
      t,
    ]
  )

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    load(controller.signal).catch(() => {})
    return () => {
      controller.abort()
    }
  }, [enabled, load])

  useEffect(() => {
    if (!templateHtml || !previewMeta) {
      setPaginatedSrcDoc(null)
      return
    }

    const iframe = document.createElement("iframe")
    iframe.sandbox = "allow-same-origin"
    iframe.setAttribute("aria-hidden", "true")
    iframe.style.cssText =
      "position:fixed;left:-9999px;top:0;width:816px;height:1200px;visibility:hidden;pointer-events:none;border:0;opacity:0"

    const handleLoad = () => {
      try {
        const doc = iframe.contentDocument
        const article = doc?.querySelector("article.ts-article") || doc?.querySelector("article")
        const bodies = paginateTechnicalSheetArticleToPageBodies(
          article ?? null,
          TECHNICAL_SHEET_CONTENT_AVAILABLE_HEIGHT_PX
        )
        const safeLogo = previewMeta.logoUrl.replace(/"/g, "")
        const pages = bodies.map((body) =>
          buildTechnicalSheetPageHtml({
            bodyHtml: body,
            header: previewMeta.header,
            logoUrl: safeLogo,
            companyBrand: previewMeta.companyBrand,
          })
        )
        setPaginatedSrcDoc(buildPaginatedTechnicalSheetSrcDoc(pages, locale))
      } finally {
        iframe.remove()
      }
    }

    iframe.addEventListener("load", handleLoad, { once: true })
    iframe.srcdoc = templateHtml
    document.body.appendChild(iframe)

    return () => {
      iframe.removeEventListener("load", handleLoad)
      iframe.remove()
    }
  }, [templateHtml, previewMeta, locale])

  useEffect(() => {
    if (!enabled || variant !== "modal" || !panelRef.current) return
    const el = panelRef.current.querySelector<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    el?.focus()
  }, [enabled, variant, loading, error, paginatedSrcDoc])

  const handleDownloadPdf = useCallback(async () => {
    const cid = candidateProfileId?.trim()
    if (!cid || !paginatedSrcDoc || !panelRef.current) return
    setPdfActionError(null)
    setPdfBusy(true)
    try {
      if (isProfileSheet) {
        const name = `ficha-tecnica-perfil-${cid.slice(0, 8)}.pdf`
        await downloadCandidateProfileTechnicalSheetPdf(cid, name)
      } else {
        const vid = vacancyId?.trim()
        if (!vid) return
        const slug = slugifyVacancyForFilename(vacancyTitle ?? "vacante")
        const name = `ficha-tecnica-${slug}-${cid.slice(0, 8)}.pdf`
        await downloadTechnicalSheetPdfFromNextRoute(vid, cid, name, {
          vacancyTitle: vacancyTitle ?? null,
        })
      }
    } catch {
      setPdfActionError(t("errors.pdfExportFailed"))
    } finally {
      setPdfBusy(false)
    }
  }, [
    vacancyId,
    candidateProfileId,
    paginatedSrcDoc,
    vacancyTitle,
    isProfileSheet,
    t,
  ])

  const busy = loading
  const iframeDoc = paginatedSrcDoc ?? templateHtml

  // page: fill the portal main column (never 90vw — that overflows under the sidebar).
  // modal: viewport-relative box centered in the dialog overlay (glass + enter anim).
  const shell =
    variant === "page"
      ? `min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-background text-foreground shadow-sm ${className}`
      : `ts-sheet-panel-in glass-modal relative h-[90vh] w-[90vw] max-h-[90vh] max-w-[90vw] flex-col overflow-hidden rounded-2xl text-foreground ${className}`

  const candidateLine = (() => {
    const fromSheet = previewMeta?.header.fullName?.trim()
    if (fromSheet) return fromSheet
    if (candidateLabel != null && String(candidateLabel).trim() !== "") {
      return String(candidateLabel).trim()
    }
    return null
  })()

  return (
    <div
      ref={panelRef}
      className={`flex min-h-0 ${shell}`}
      role="region"
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
    >
      <div className="flex flex-col border-b border-border/80 bg-linear-to-br from-white/90 via-card to-muted/25">
        <div className="flex items-start justify-between gap-3 px-5 py-4 md:px-6">
          <div className="min-w-0 flex-1 pr-2">
            <h2
              id={titleId}
              className="font-brand text-2xl font-semibold tracking-tight text-foreground"
            >
              {t("title")}
            </h2>
            {candidateLine ? (
              <p className="mt-1.5 line-clamp-2 font-serif text-base text-muted-foreground">
                {candidateLine}
              </p>
            ) : null}
            <div
              className="mt-3 h-0.5 w-10 rounded-full bg-vo-purple"
              aria-hidden
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {paginatedSrcDoc && !loading ? (
              <button
                type="button"
                onClick={() => {
                  void handleDownloadPdf()
                }}
                disabled={pdfBusy}
                className="inline-flex min-h-11 items-center gap-2 rounded-md bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                aria-busy={pdfBusy || undefined}
              >
                {pdfBusy ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-white" aria-hidden />
                ) : (
                  <FileDown className="h-4 w-4 shrink-0 text-white" aria-hidden />
                )}
                {pdfBusy ? t("loadingStates.downloadingPdf") : t("actions.downloadPdf")}
              </button>
            ) : null}
            {headerEnd ? <div className="shrink-0">{headerEnd}</div> : null}
          </div>
        </div>
        {pdfActionError ? (
          <p className="px-5 pb-3 font-sans text-sm text-destructive md:px-6" role="alert">
            {pdfActionError}
          </p>
        ) : null}
        {proofreadNotice ? (
          <p
            className="px-5 pb-3 font-sans text-sm text-muted-foreground md:px-6"
            aria-live="polite"
          >
            {proofreadNotice}
          </p>
        ) : null}
      </div>

      <div
        ref={previewScrollRef}
        className="ts-sheet-stage flex min-h-0 flex-1 flex-col overflow-y-auto scroll-smooth px-5 py-5 md:px-6"
      >
        {loading ? (
          <div className="flex min-h-0 w-full flex-1 flex-col">
            <TechnicalSheetLoadingState label={t("loadingStates.loading")} />
          </div>
        ) : error ? (
          <div className="mx-auto flex w-full max-w-[816px] flex-1 flex-col items-center justify-center rounded-lg border border-border bg-white px-8 py-16 shadow-sm">
            <p className="text-center font-sans text-sm text-destructive" role="alert">
              {error}
            </p>
          </div>
        ) : iframeDoc ? (
          <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-6">
            <div className="flex min-h-0 w-full max-w-[816px] flex-1 flex-col overflow-hidden rounded-lg border border-border bg-transparent shadow-sm">
              <iframe
                title={t("title")}
                sandbox="allow-same-origin"
                srcDoc={iframeDoc}
                className="min-h-0 w-full flex-1 border-0 bg-transparent"
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
