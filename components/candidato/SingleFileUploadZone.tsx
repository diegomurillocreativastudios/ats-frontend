"use client"

import {
  useRef,
  useState,
  useCallback,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react"
import { useTranslations } from "next-intl"
import { Upload, X, FileText } from "lucide-react"
import { prepareMultipartPdfFile } from "@/lib/document-prevalidation"
import {
  UPLOAD_MAX_BYTES_35_MB,
  validateUploadFile,
} from "@/lib/upload-constraints"

const DEFAULT_MAX_SIZE_BYTES = UPLOAD_MAX_BYTES_35_MB

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface ValidationResult {
  valid: boolean
  reason?: "type" | "size" | "empty"
}

const validateSingleFile = (
  file: File,
  allowedTypes: string[],
  allowedExtensions: string[],
  maxSizeBytes: number
): ValidationResult => {
  return validateUploadFile(file, {
    types: allowedTypes,
    extensions: allowedExtensions,
    maxBytes: maxSizeBytes,
  })
}

interface SingleFileUploadZoneProps {
  /** Archivo actualmente seleccionado. */
  file: File | null
  /** Notifica al padre el cambio de archivo (null al quitar). */
  onFileChange: (file: File | null) => void
  /** MIME types aceptados para validación (p. ej. ["application/pdf"]). */
  acceptedTypes?: string[]
  /** Extensiones aceptadas (incluye el punto, p. ej. [".pdf"]). */
  acceptedExtensions?: string[]
  /** Valor para el atributo `accept` del input file. */
  accept?: string
  /** Texto secundario debajo del prompt principal (p. ej. "Solo archivos PDF hasta 35 MB"). */
  helperText?: string
  /** Texto principal del dropzone (p. ej. "Arrastra el documento aquí o haz clic para subir"). */
  primaryText?: string
  /** Etiqueta accesible para el botón del dropzone. */
  ariaLabel?: string
  /** Tamaño máximo permitido. Por defecto 35 MB. */
  maxSizeBytes?: number
  /** Mensaje de error a mostrar cuando el tipo de archivo no es válido. */
  typeErrorMessage?: string
  /** Inhabilita las interacciones (durante envío, por ejemplo). */
  disabled?: boolean
  /** ID del input para asociar con un label externo. */
  inputId?: string
  /** Marca el dropzone como inválido (p. ej. campo obligatorio vacío). */
  hasError?: boolean
  /** `id` del mensaje de error externo para `aria-describedby`. */
  describedBy?: string
  /** Indica que el dropzone es obligatorio. */
  isRequired?: boolean
}

/**
 * Dropzone reutilizable para subir un único archivo. Reemplaza la selección
 * previa al volver a soltar/seleccionar y muestra un resumen del archivo con
 * acción para quitarlo.
 */
export default function SingleFileUploadZone({
  file,
  onFileChange,
  acceptedTypes = [],
  acceptedExtensions = [],
  accept,
  helperText,
  primaryText,
  ariaLabel,
  maxSizeBytes = DEFAULT_MAX_SIZE_BYTES,
  typeErrorMessage,
  disabled = false,
  inputId,
  hasError = false,
  describedBy,
  isRequired = false,
}: SingleFileUploadZoneProps) {
  const t = useTranslations("CandidatePortal.documents.singleUpload")
  const resolvedPrimaryText = primaryText ?? t("dropPrompt")
  const resolvedAriaLabel = ariaLabel ?? t("dropzoneAria")
  const resolvedTypeErrorMessage = typeErrorMessage ?? t("typeNotAllowed")
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [inputEpoch, setInputEpoch] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const bumpInputEpoch = useCallback(() => {
    setInputEpoch((epoch) => epoch + 1)
  }, [])

  const handleFiles = useCallback(
    (incoming: FileList | File[] | null) => {
      if (!incoming) return
      const list = Array.from(incoming)
      if (list.length === 0) return
      const selected = list[0]
      void (async () => {
        const next = await prepareMultipartPdfFile(selected)
        const { valid, reason } = validateSingleFile(
          next,
          acceptedTypes,
          acceptedExtensions,
          maxSizeBytes
        )
        if (!valid) {
          if (reason === "size") {
            setError(
              t("tooLarge", {
                max: formatFileSize(maxSizeBytes),
                size: formatFileSize(next.size),
              })
            )
            return
          }
          setError(resolvedTypeErrorMessage)
          return
        }
        setError(null)
        onFileChange(next)
        bumpInputEpoch()
      })()
    },
    [
      acceptedTypes,
      acceptedExtensions,
      bumpInputEpoch,
      maxSizeBytes,
      onFileChange,
      resolvedTypeErrorMessage,
      t,
    ]
  )

  const handleClick = () => {
    if (disabled) return
    setError(null)
    inputRef.current?.click()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      handleClick()
    }
  }

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files)
  }

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    setIsDragging(true)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const rel = event.relatedTarget
    if (rel instanceof Node && event.currentTarget.contains(rel)) return
    setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    handleFiles(event.dataTransfer?.files ?? null)
  }

  const handleRemove = () => {
    if (disabled) return
    onFileChange(null)
    setError(null)
    bumpInputEpoch()
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label={resolvedAriaLabel}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        aria-required={isRequired || undefined}
        className={`relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-5 transition-colors md:gap-3 md:p-6 ${
          isDragging
            ? "border-vo-purple bg-ats-arena/70"
            : hasError
              ? "border-destructive bg-destructive/5"
              : "border-border bg-muted hover:border-muted-foreground/30"
        } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          key={inputEpoch}
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          className="sr-only"
          aria-hidden
          tabIndex={-1}
          disabled={disabled}
          data-upload-epoch={inputEpoch}
          onChange={handleInputChange}
        />
        <div className="pointer-events-none flex flex-col items-center justify-center gap-2 md:gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted-foreground/10 md:h-12 md:w-12">
            <Upload
              className="h-5 w-5 text-muted-foreground md:h-6 md:w-6"
              aria-hidden
            />
          </div>
          <p className="text-center font-sans text-sm font-medium text-muted-foreground md:text-base">
            {isDragging ? t("dropActive") : resolvedPrimaryText}
          </p>
          {helperText ? (
            <p className="text-center font-sans text-xs text-muted-foreground">
              {helperText}
            </p>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="font-sans text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {file ? (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-vo-purple/10">
            <FileText className="h-4 w-4 text-vo-purple" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-sans text-sm font-medium text-foreground">
              {file.name}
            </p>
            <p className="font-sans text-xs text-muted-foreground">
              {formatFileSize(file.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRemove}
            disabled={disabled}
            className="shrink-0 rounded-md p-1 hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t("removeFileAria", { fileName: file.name })}
          >
            <X className="h-4 w-4 text-muted-foreground" aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  )
}
