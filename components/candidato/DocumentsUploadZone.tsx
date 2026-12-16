"use client"

import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useId,
  type ReactNode,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react"
import { flushSync } from "react-dom"
import { useTranslations } from "next-intl"
import { Upload, X, Sparkles, Loader2, Check } from "lucide-react"
import { getApiErrorMessage, isSilentError } from "@/lib/api-error"
import { prepareMultipartPdfFile } from "@/lib/document-prevalidation"
import {
  PDF_DOCX_ACCEPT,
  PDF_DOCX_EXTENSIONS,
  PDF_DOCX_TYPES,
  UPLOAD_MAX_BYTES_35_MB,
  formatCvSizeMegabytes,
  getUploadApiErrorMessage,
  validateUploadFile,
} from "@/lib/upload-constraints"

const CV_KEYWORDS = ["cv", "curriculum", "curriculum vitae", "resume", "hoja de vida", "hojadevida"]

const isResumeLikeFile = (fileName: string) => {
  const lower = (fileName || "").toLowerCase();
  return CV_KEYWORDS.some((keyword) => lower.includes(keyword));
};

const ACCEPTED_TYPES = [...PDF_DOCX_TYPES]
const ACCEPTED_EXTENSIONS = [...PDF_DOCX_EXTENSIONS]

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface UploadValidationResult {
  valid: boolean
  reason?: "type" | "size" | "empty"
  size?: string
}

const validateFile = (
  file: File,
  allowedTypes: string[],
  allowedExtensions: string[],
  maxSizeBytes: number
): UploadValidationResult => {
  const result = validateUploadFile(file, {
    types: allowedTypes,
    extensions: allowedExtensions,
    maxBytes: maxSizeBytes,
  })
  if (!result.valid && result.reason === "size") {
    return {
      valid: false,
      reason: "size",
      size: formatFileSize(file.size),
    }
  }
  return result
};

function createIngestCycleKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `ingest-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

function createStagedFileId(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}-${createIngestCycleKey()}`
}

/** Identity for duplicate detection in the staging queue (name + size + mtime). */
function stagedFileKey(file: File): string {
  return `${file.name.trim().toLowerCase()}|${file.size}|${file.lastModified}`
}

/** Collect File objects from a drop — `files` first, then `items` as fallback. */
function filesFromDataTransfer(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return []
  if (dataTransfer.files?.length) return Array.from(dataTransfer.files)
  if (!dataTransfer.items?.length) return []
  const fromItems: File[] = []
  for (let i = 0; i < dataTransfer.items.length; i++) {
    const item = dataTransfer.items[i]
    if (item.kind !== "file") continue
    const file = item.getAsFile()
    if (file) fromItems.push(file)
  }
  return fromItems
}

interface StagedFile {
  id: string
  file: File
}

/**
 * Merge incoming staged files into the queue without duplicates.
 * When `limit === 1`, replaces the queue with the first incoming file.
 */
function mergeStagedWithoutDuplicates(
  prev: StagedFile[],
  incoming: StagedFile[],
  limit: number | null
): { next: StagedFile[]; skippedDuplicates: number } {
  if (limit === 1) {
    if (incoming.length === 0) return { next: prev, skippedDuplicates: 0 }
    return { next: incoming.slice(0, 1), skippedDuplicates: 0 }
  }

  const seen = new Set(prev.map((entry) => stagedFileKey(entry.file)))
  const unique: StagedFile[] = []
  let skippedDuplicates = 0
  for (const entry of incoming) {
    const key = stagedFileKey(entry.file)
    if (seen.has(key)) {
      skippedDuplicates += 1
      continue
    }
    seen.add(key)
    unique.push(entry)
  }

  if (unique.length === 0) return { next: prev, skippedDuplicates }

  const merged = [...prev, ...unique]
  const next = limit != null ? merged.slice(-limit) : merged
  return { next, skippedDuplicates }
}

export interface DocumentsUploadZoneLeftContext {
  files: File[]
  clearStagedFiles: () => void
}

/** Metadatos por archivo al procesar con IA (modal RRHH y otros consumidores de `onProcess`). */
export interface AiIngestProcessBatchMeta {
  batchIndex: number
  batchTotal: number
  isLastInBatch: boolean
  currentFileName: string
  cycleKey: string
}

export interface AiProcessingBarState {
  active: boolean
  /** `null` while running a single file (avance simulado por tiempo en la barra RRHH) */
  percent: number | null
  /** Etapa visible simulada (opcional; si no se envía, la barra RRHH puede derivarla del %) */
  statusLabel?: string
  /** Éxito final: barra al 100% en modo completado antes de cerrar el modal */
  isCompleted?: boolean
  batchIndex?: number
  batchTotal?: number
  currentFileName?: string
  /** Clave única por archivo para remount del stepper (`key={cycleKey}` en el padre). */
  cycleKey?: string
}

interface DocumentsUploadZoneProps {
  onProcess?: (file: File, index: number, meta?: AiIngestProcessBatchMeta) => void | Promise<void>
  onProcessAll?: (files: File[]) => void | Promise<void>
  /** Fired when “Procesar” / “Procesar todos” starts and ends so parents (e.g. RRHH modal) can show the IA pill progress bar */
  onAiProcessingBarChange?: (state: AiProcessingBarState) => void
  acceptedTypes?: string[]
  acceptedExtensions?: string[]
  accept?: string
  helperText?: string
  processAllAcceptedFiles?: boolean
  leftActions?:
    | ReactNode
    | ((context: DocumentsUploadZoneLeftContext) => ReactNode)
  /** Solo staging: oculta botones de procesar con IA del componente */
  stagingOnly?: boolean
  /** Límite de archivos en cola (p. ej. 1 para vacante) */
  maxFiles?: number
  /** Notifica al padre cuando cambia la lista de archivos staged */
  onFilesChange?: (files: File[]) => void
  /** Índice del archivo que un padre está procesando (p. ej. ingest en modal RRHH) */
  externalProcessingIndex?: number | null
  /** Tamaño máximo por archivo. Por defecto 35 MB (BE-SEC-016). */
  maxSizeBytes?: number
  /** Marca el dropzone como inválido (p. ej. campo obligatorio vacío). */
  hasError?: boolean
  /** `id` del mensaje de error externo para `aria-describedby`. */
  describedBy?: string
  /** Indica que el dropzone es obligatorio. */
  isRequired?: boolean
}

export default function DocumentsUploadZone({
  onProcess,
  onProcessAll,
  onAiProcessingBarChange,
  acceptedTypes,
  acceptedExtensions,
  accept,
  helperText,
  processAllAcceptedFiles = false,
  leftActions,
  stagingOnly = false,
  maxFiles,
  onFilesChange,
  externalProcessingIndex = null,
  maxSizeBytes = UPLOAD_MAX_BYTES_35_MB,
  hasError = false,
  describedBy,
  isRequired = false,
}: DocumentsUploadZoneProps = {}) {
  const t = useTranslations("CandidatePortal.documents.upload")
  const reactId = useId()
  const resolvedInputId = `documents-upload-${reactId}`
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepthRef = useRef(0)
  const [isDragging, setIsDragging] = useState(false)
  const [stagedFiles, setStagedFiles] = useState<StagedFile[]>([])
  /** Mutator-only mirror of stagedFiles — never written during render. */
  const stagedFilesRef = useRef<StagedFile[]>([])
  const [error, setError] = useState<string | null>(null)
  const [processingIndex, setProcessingIndex] = useState<number | null>(null)
  const [isProcessingAll, setIsProcessingAll] = useState(false)
  const [processedIndices, setProcessedIndices] = useState(() => new Set<number>())
  const onFilesChangeRef = useRef(onFilesChange)
  const files = stagedFiles.map((entry) => entry.file)

  const clearNativeInputValue = useCallback(() => {
    const input = inputRef.current
    if (input) input.value = ""
  }, [])

  useEffect(() => {
    onFilesChangeRef.current = onFilesChange
  }, [onFilesChange])

  useEffect(() => {
    onFilesChangeRef.current?.(stagedFiles.map((entry) => entry.file))
  }, [stagedFiles])

  useEffect(() => {
    const endDrag = () => {
      dragDepthRef.current = 0
      setIsDragging(false)
    }
    window.addEventListener("dragend", endDrag)
    return () => window.removeEventListener("dragend", endDrag)
  }, [])

  const effectiveAcceptedTypes =
    Array.isArray(acceptedTypes) && acceptedTypes.length > 0
      ? acceptedTypes
      : ACCEPTED_TYPES;
  const effectiveAcceptedExtensions =
    Array.isArray(acceptedExtensions) && acceptedExtensions.length > 0
      ? acceptedExtensions
      : ACCEPTED_EXTENSIONS;

  const processFiles = useCallback((fileList: File[]) => {
    if (!fileList?.length) return
    void (async () => {
      const newEntries: StagedFile[] = []
      let firstError: string | null = null
      for (let i = 0; i < fileList.length; i++) {
        const selected = fileList[i]
        const file = await prepareMultipartPdfFile(selected)
        const { valid, reason } = validateFile(
          file,
          effectiveAcceptedTypes,
          effectiveAcceptedExtensions,
          maxSizeBytes
        );
        if (valid) {
          newEntries.push({ id: createStagedFileId(file), file })
        } else if (!firstError) {
          firstError =
            reason === "size"
              ? t("errorTooLarge", { size: formatCvSizeMegabytes(file.size) })
              : t("errorTypeNotAllowed");
        }
      }

      if (newEntries.length === 0) {
        if (firstError) setError(firstError)
        clearNativeInputValue()
        return
      }

      const limit = maxFiles != null && maxFiles > 0 ? maxFiles : null
      let skippedDuplicates = 0

      // Commit queue + ref in one synchronous turn so a follow-up drop/click
      // never merges against a stale queue after clear/remove.
      flushSync(() => {
        setStagedFiles((prev) => {
          const result = mergeStagedWithoutDuplicates(prev, newEntries, limit)
          skippedDuplicates = result.skippedDuplicates
          stagedFilesRef.current = result.next
          return result.next
        })
      })

      if (firstError) setError(firstError)
      else if (skippedDuplicates > 0) {
        setError(t("errorDuplicate", { count: skippedDuplicates }))
      } else {
        setError(null)
      }
      clearNativeInputValue()
    })()
  }, [
    clearNativeInputValue,
    effectiveAcceptedTypes,
    effectiveAcceptedExtensions,
    maxFiles,
    maxSizeBytes,
    t,
  ])

  /** Clear native value only — avoid setState here (re-render can cancel the file dialog). */
  const preparePicker = useCallback(() => {
    clearNativeInputValue()
  }, [clearNativeInputValue])

  const handleKeyDown = (e: KeyboardEvent<HTMLLabelElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      preparePicker()
      inputRef.current?.click()
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files
    if (!selected?.length) return
    const copied = Array.from(selected)
    e.target.value = ""
    processFiles(copied)
  };

  const handleDragEnter = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"
    dragDepthRef.current += 1
    setIsDragging(true)
  }

  const handleDragOver = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"
  }

  const handleDragLeave = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDragging(false)
  }

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = 0
    setIsDragging(false)
    const dropped = filesFromDataTransfer(e.dataTransfer)
    if (dropped.length) processFiles(dropped)
  }

  const removeFile = (index: number) => {
    flushSync(() => {
      const next = stagedFilesRef.current.filter((_, i) => i !== index)
      stagedFilesRef.current = next
      setStagedFiles(next)
      setError(null)
      setIsDragging(false)
      dragDepthRef.current = 0
      setProcessedIndices((prev) => {
        const nextIndices = new Set<number>()
        prev.forEach((i) => {
          if (i < index) nextIndices.add(i)
          if (i > index) nextIndices.add(i - 1)
        })
        return nextIndices
      })
      if (processingIndex === index) setProcessingIndex(null)
      else if (processingIndex !== null && processingIndex > index)
        setProcessingIndex((p) => (p !== null ? p - 1 : null))
    })
    clearNativeInputValue()
  }

  const clearAll = () => {
    flushSync(() => {
      stagedFilesRef.current = []
      setStagedFiles([])
      setError(null)
      setIsDragging(false)
      dragDepthRef.current = 0
      setProcessedIndices(new Set())
      setProcessingIndex(null)
    })
    clearNativeInputValue()
  }

  const resolvedLeftActions =
    typeof leftActions === "function"
      ? leftActions({ files, clearStagedFiles: clearAll })
      : leftActions

  const processableFiles =
    stagingOnly || !onProcess
      ? []
      : processAllAcceptedFiles
        ? files.map((file, index) => ({ file, index }))
        : files
            .map((file, index) => ({ file, index }))
            .filter(({ file }) => isResumeLikeFile(file.name))

  const handleProcessClick = async (file: File, index: number) => {
    if (!onProcess || processingIndex !== null || isProcessingAll) return;
    setError(null);
    setProcessingIndex(index);
    const cycleKey = createIngestCycleKey()
    const meta: AiIngestProcessBatchMeta = {
      batchIndex: 1,
      batchTotal: 1,
      isLastInBatch: true,
      currentFileName: file.name,
      cycleKey,
    }
    onAiProcessingBarChange?.({
      active: true,
      percent: null,
      isCompleted: false,
      batchIndex: meta.batchIndex,
      batchTotal: meta.batchTotal,
      currentFileName: meta.currentFileName,
      cycleKey: meta.cycleKey,
    })
    try {
      await Promise.resolve(onProcess(file, index, meta));
      setProcessedIndices((prev) => new Set([...prev, index]));
    } catch (err: unknown) {
      if (isSilentError(err)) return
      const detail = getUploadApiErrorMessage(err) || getApiErrorMessage(err) || t("processError")
      setError(t("processErrorSingle", { fileName: file.name, detail }))
    } finally {
      setProcessingIndex(null);
      onAiProcessingBarChange?.({ active: false, percent: null })
    }
  };

  const handleProcessAllClick = async () => {
    if (!onProcess || processableFiles.length < 2 || isProcessingAll || processingIndex !== null) return;
    setError(null);
    setIsProcessingAll(true);
    const total = processableFiles.length;
    let lastTriedFile: File | null = null
    try {
      for (let k = 0; k < processableFiles.length; k++) {
        const { file, index } = processableFiles[k];
        lastTriedFile = file
        const cycleKey = createIngestCycleKey()
        const batchIndex = k + 1
        const meta: AiIngestProcessBatchMeta = {
          batchIndex,
          batchTotal: total,
          isLastInBatch: k === total - 1,
          currentFileName: file.name,
          cycleKey,
        }
        onAiProcessingBarChange?.({
          active: true,
          percent: null,
          isCompleted: false,
          batchIndex: meta.batchIndex,
          batchTotal: meta.batchTotal,
          currentFileName: meta.currentFileName,
          cycleKey: meta.cycleKey,
        })
        setProcessingIndex(index);
        await Promise.resolve(onProcess(file, index, meta));
        setProcessedIndices((prev) => new Set([...prev, index]));
      }
    } catch (err: unknown) {
      if (isSilentError(err)) return
      const detail =
        getUploadApiErrorMessage(err) || getApiErrorMessage(err) || t("processErrorMany")
      const label = lastTriedFile?.name ?? t("fileFallback")
      setError(t("processErrorSingle", { fileName: label, detail }))
    } finally {
      setProcessingIndex(null);
      setIsProcessingAll(false);
      onAiProcessingBarChange?.({ active: false, percent: null })
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        id={resolvedInputId}
        ref={inputRef}
        type="file"
        accept={accept || PDF_DOCX_ACCEPT}
        multiple
        className="sr-only"
        tabIndex={-1}
        data-testid="documents-upload-input"
        onChange={handleInputChange}
      />
      <label
        htmlFor={resolvedInputId}
        tabIndex={0}
        className={`relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-5 transition-colors md:gap-3 md:p-6 ${
          isDragging
            ? "border-vo-purple bg-ats-arena/70"
            : hasError
              ? "border-destructive bg-destructive/5"
              : "border-border bg-muted hover:border-muted-foreground/30"
        }`}
        onClick={preparePicker}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label={t("dropzoneAria")}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        aria-required={isRequired || undefined}
      >
        <div className="pointer-events-none flex flex-col items-center justify-center gap-2 md:gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted-foreground/10 md:h-12 md:w-12">
            <Upload className="h-5 w-5 text-muted-foreground md:h-6 md:w-6" aria-hidden />
          </div>
          <p className="text-center font-sans text-sm font-medium text-muted-foreground md:text-base">
            {isDragging ? t("dropActive") : t("dropPrompt")}
          </p>
          <p className="text-center font-sans text-xs text-muted-foreground">
            {helperText || t("helperDefault")}
          </p>
        </div>
      </label>

      {error && (
        <p className="font-sans text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {resolvedLeftActions}
              <span className="font-sans text-sm font-medium text-foreground">
                {t("selectedCount", { count: files.length })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {processableFiles.length >= 2 && onProcess && (
                <button
                  type="button"
                  onClick={handleProcessAllClick}
                  disabled={isProcessingAll || processingIndex !== null}
                  className="flex shrink-0 items-center gap-1.5 rounded-md border border-vo-yellow bg-vo-yellow px-2.5 py-1.5 font-sans text-xs font-medium text-vo-yellow-foreground hover:bg-vo-yellow/90 disabled:opacity-60 disabled:cursor-not-allowed"
                  aria-label={t("processAllAria")}
                  aria-busy={isProcessingAll}
                >
                  {isProcessingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-vo-yellow-foreground" aria-hidden />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-vo-yellow-foreground" aria-hidden />
                  )}
                  {isProcessingAll ? t("processing") : t("processAll")}
                </button>
              )}
              <button
                type="button"
                onClick={clearAll}
                className="font-sans text-sm font-medium text-vo-purple hover:underline"
              >
                {t("removeAll")}
              </button>
            </div>
          </div>
          <div
            className="max-h-[min(280px,45vh)] overflow-y-auto overscroll-y-contain pr-1"
            role="region"
            aria-label={t("selectedListAria")}
          >
            <ul className="flex flex-col gap-2">
            {stagedFiles.map((entry, index) => {
              const { file, id } = entry
              const showProcessButton =
                Boolean(onProcess) &&
                !stagingOnly &&
                (processAllAcceptedFiles || isResumeLikeFile(file.name))
              const isExternallyProcessing = externalProcessingIndex === index
              const isExternallyCompleted =
                externalProcessingIndex != null && index < externalProcessingIndex
              const showExternalStatus =
                externalProcessingIndex != null &&
                (isExternallyProcessing || isExternallyCompleted)
              return (
                <li
                  key={id}
                  className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${
                    isExternallyProcessing
                      ? "border-vo-purple bg-vo-purple/5 ring-1 ring-vo-purple/30"
                      : isExternallyCompleted
                        ? "border-success/40 bg-success/5"
                        : "border-border bg-card"
                  }`}
                >
                  <span className="min-w-0 flex-1 truncate font-sans text-sm text-foreground">
                    {file.name}
                  </span>
                  <span className="shrink-0 font-sans text-xs text-muted-foreground">
                    {formatFileSize(file.size)}
                  </span>
                  {showExternalStatus ? (
                    isExternallyCompleted ? (
                      <span
                        className="flex shrink-0 items-center gap-1.5 rounded-md border border-success bg-success/10 px-2.5 py-1.5 font-sans text-xs font-medium text-success"
                        aria-label={t("processedAria", { fileName: file.name })}
                      >
                        <Check className="h-3.5 w-3.5 text-success" aria-hidden />
                        {t("done")}
                      </span>
                    ) : (
                      <span
                        className="flex shrink-0 items-center gap-1.5 rounded-md border border-vo-purple bg-vo-purple/10 px-2.5 py-1.5 font-sans text-xs font-medium text-vo-purple"
                        aria-busy
                        aria-label={t("processingAria", { fileName: file.name })}
                      >
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-vo-purple" aria-hidden />
                        {t("processing")}
                      </span>
                    )
                  ) : null}
                  {showProcessButton && (
                    <>
                      {processedIndices.has(index) ? (
                        <span
                          className="flex shrink-0 items-center gap-1.5 rounded-md border border-success bg-success/10 px-2.5 py-1.5 font-sans text-xs font-medium text-success"
                          aria-label={t("processedAria", { fileName: file.name })}
                        >
                          <Check className="h-3.5 w-3.5 text-success" aria-hidden />
                          {t("done")}
                        </span>
                      ) : processingIndex === index ? (
                        <span
                          className="flex shrink-0 items-center gap-1.5 rounded-md border border-vo-yellow bg-vo-yellow px-2.5 py-1.5 font-sans text-xs font-medium text-vo-yellow-foreground"
                          aria-busy
                          aria-label={t("processingAria", { fileName: file.name })}
                        >
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-vo-yellow-foreground" aria-hidden />
                          {t("processing")}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleProcessClick(file, index)}
                          disabled={processingIndex !== null || isProcessingAll}
                          className="flex shrink-0 items-center gap-1.5 rounded-md border border-vo-yellow bg-vo-yellow px-2.5 py-1.5 font-sans text-xs font-medium text-vo-yellow-foreground hover:bg-vo-yellow/90 disabled:opacity-60 disabled:cursor-not-allowed"
                          aria-label={t("processAria", { fileName: file.name })}
                        >
                          <Sparkles className="h-3.5 w-3.5 text-vo-yellow-foreground" aria-hidden />
                          {t("process")}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    disabled={externalProcessingIndex !== null}
                    className="shrink-0 rounded-md p-1 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={t("removeFileAria", { fileName: file.name })}
                  >
                    <X className="h-4 w-4 text-muted-foreground" aria-hidden />
                  </button>
                </li>
              );
            })}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
