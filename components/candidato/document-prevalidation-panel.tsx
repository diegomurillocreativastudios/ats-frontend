"use client"

import { useRef, type ChangeEvent } from "react"
import { useTranslations } from "next-intl"
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react"
import {
  documentFormatLabel,
  formatDocumentFileSize,
  type DocumentBatchItem,
  type DocumentPrevalidationReason,
  type DocumentProcessStatus,
  type DocumentReviewStatus,
} from "@/lib/document-prevalidation"

export type DocumentPrevalidationCopy = {
  pending: string
  validating: string
  valid: string
  invalid: string
  processing: string
  processed: string
  processError: string
  remove: string
  replace: string
  sizeLabel: string
  formatLabel: string
  reasons: Record<DocumentPrevalidationReason, string>
}

type DocumentPrevalidationPanelProps = {
  items: DocumentBatchItem[]
  /** Optional heading above the list (e.g. "Currículum"). */
  heading?: string
  /** When false, hide replace/remove while submitting. */
  allowEdit?: boolean
  /** Accept attribute for the hidden replace input. */
  accept?: string
  onRemove?: (id: string) => void
  onReplace?: (id: string, file: File) => void
  className?: string
}

function ReviewStatusIcon({
  status,
  spinning,
}: {
  status: DocumentReviewStatus | DocumentProcessStatus
  spinning: boolean
}) {
  const className = `h-3.5 w-3.5 shrink-0 ${spinning ? "animate-spin" : ""}`
  switch (status) {
    case "validating":
    case "processing":
    case "pending":
      return <Loader2 className={className} aria-hidden />
    case "valid":
    case "processed":
      return <CheckCircle2 className={className} aria-hidden />
    case "invalid":
    case "error":
      return <XCircle className={className} aria-hidden />
    default:
      return <AlertCircle className={className} aria-hidden />
  }
}

function resolveDisplayStatus(
  item: DocumentBatchItem
): DocumentReviewStatus | DocumentProcessStatus {
  if (item.processStatus) return item.processStatus
  return item.reviewStatus
}

function statusLabel(
  item: DocumentBatchItem,
  copy: DocumentPrevalidationCopy
): string {
  if (item.processStatus === "processing") return copy.processing
  if (item.processStatus === "processed") return copy.processed
  if (item.processStatus === "error") return copy.processError
  if (item.reviewStatus === "pending") return copy.pending
  if (item.reviewStatus === "validating") return copy.validating
  if (item.reviewStatus === "valid") return copy.valid
  return copy.invalid
}

function reasonMessage(
  item: DocumentBatchItem,
  copy: DocumentPrevalidationCopy
): string | null {
  if (item.message) return item.message
  if (item.reason) return copy.reasons[item.reason]
  return null
}

function rowSurfaceClass(
  status: DocumentReviewStatus | DocumentProcessStatus
): string {
  switch (status) {
    case "valid":
    case "processed":
      return "border-emerald-200/80 bg-emerald-50/40 border-l-4 border-l-emerald-500"
    case "invalid":
    case "error":
      return "border-destructive/25 bg-destructive/5 border-l-4 border-l-destructive"
    case "processing":
      return "border-amber-200/80 bg-amber-50/50 border-l-4 border-l-amber-500"
    case "validating":
    case "pending":
      return "border-border bg-card/60 border-l-4 border-l-muted-foreground/40"
    default:
      return "border-border bg-card/60 border-l-4 border-l-border"
  }
}

function fileIconTileClass(
  status: DocumentReviewStatus | DocumentProcessStatus
): string {
  switch (status) {
    case "valid":
    case "processed":
      return "bg-emerald-100 text-emerald-800"
    case "invalid":
    case "error":
      return "bg-destructive/15 text-destructive"
    case "processing":
      return "bg-amber-100 text-amber-800"
    default:
      return "bg-muted text-muted-foreground"
  }
}

function statusPillClass(
  status: DocumentReviewStatus | DocumentProcessStatus
): string {
  switch (status) {
    case "valid":
    case "processed":
      return "border-emerald-200 bg-emerald-50 text-emerald-800"
    case "invalid":
    case "error":
      return "border-destructive/20 bg-destructive/10 text-destructive"
    case "processing":
      return "border-amber-200 bg-amber-50 text-amber-800"
    case "validating":
    case "pending":
      return "border-border bg-muted text-muted-foreground"
    default:
      return "border-border bg-muted text-muted-foreground"
  }
}

/**
 * Lists selected documents with review/process status and optional edit actions.
 */
export function DocumentPrevalidationPanel({
  items,
  heading,
  allowEdit = true,
  accept,
  onRemove,
  onReplace,
  className = "",
}: DocumentPrevalidationPanelProps) {
  const t = useTranslations("DocumentPrevalidation")
  const copy: DocumentPrevalidationCopy = {
    pending: t("status.pending"),
    validating: t("status.validating"),
    valid: t("status.valid"),
    invalid: t("status.invalid"),
    processing: t("status.processing"),
    processed: t("status.processed"),
    processError: t("status.processError"),
    remove: t("actions.remove"),
    replace: t("actions.replace"),
    sizeLabel: t("fields.size"),
    formatLabel: t("fields.format"),
    reasons: {
      empty: t("reasons.empty"),
      size: t("reasons.size"),
      type: t("reasons.type"),
      extension: t("reasons.extension"),
      content: t("reasons.content"),
      duplicate: t("reasons.duplicate"),
    },
  }

  if (items.length === 0) {
    return null
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`.trim()}>
      {heading ? (
        <h3 className="font-sans text-sm font-semibold text-foreground">
          {heading}
        </h3>
      ) : null}
      <ul className="flex flex-col gap-2" role="list">
        {items.map((item) => (
          <DocumentPrevalidationRow
            key={item.id}
            item={item}
            copy={copy}
            allowEdit={allowEdit}
            accept={accept}
            onRemove={onRemove}
            onReplace={onReplace}
          />
        ))}
      </ul>
    </div>
  )
}

function DocumentPrevalidationRow({
  item,
  copy,
  allowEdit,
  accept,
  onRemove,
  onReplace,
}: {
  item: DocumentBatchItem
  copy: DocumentPrevalidationCopy
  allowEdit: boolean
  accept?: string
  onRemove?: (id: string) => void
  onReplace?: (id: string, file: File) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const displayStatus = resolveDisplayStatus(item)
  const spinning =
    displayStatus === "validating" ||
    displayStatus === "processing" ||
    displayStatus === "pending"
  const message = reasonMessage(item, copy)
  const extension = item.file.name.includes(".")
    ? `.${item.file.name.split(".").pop() ?? ""}`.toLowerCase()
    : ""
  const canEdit =
    allowEdit &&
    item.processStatus !== "processing" &&
    item.processStatus !== "processed"

  const handleReplaceChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0]
    event.target.value = ""
    if (!next || !onReplace) return
    onReplace(item.id, next)
  }

  return (
    <li
      className={`flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-start sm:justify-between ${rowSurfaceClass(displayStatus)}`}
    >
      <div className="flex min-w-0 flex-1 gap-3">
        <div
          className={`mt-0.5 shrink-0 rounded-md p-2 ${fileIconTileClass(displayStatus)}`}
        >
          <FileText className="h-4 w-4" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-sans text-sm font-medium text-foreground">
            {item.file.name}
          </p>
          <p className="mt-0.5 font-sans text-xs text-muted-foreground">
            {copy.sizeLabel}: {formatDocumentFileSize(item.file.size)}
            {" · "}
            {copy.formatLabel}: {documentFormatLabel(extension)}
          </p>
          <span
            className={`mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium ${statusPillClass(displayStatus)}`}
          >
            <ReviewStatusIcon status={displayStatus} spinning={spinning} />
            <span>{statusLabel(item, copy)}</span>
          </span>
          {message &&
          (item.reviewStatus === "invalid" ||
            item.processStatus === "error") ? (
            <p className="mt-1.5 font-sans text-xs text-destructive" role="alert">
              {message}
            </p>
          ) : null}
        </div>
      </div>

      {canEdit && (onRemove || onReplace) ? (
        <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
          {onReplace ? (
            <>
              <input
                ref={inputRef}
                type="file"
                accept={accept}
                className="sr-only"
                onChange={handleReplaceChange}
                tabIndex={-1}
              />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                aria-label={`${copy.replace}: ${item.file.name}`}
              >
                <RefreshCw className="h-4 w-4" aria-hidden />
              </button>
            </>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
              aria-label={`${copy.remove}: ${item.file.name}`}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

export default DocumentPrevalidationPanel
