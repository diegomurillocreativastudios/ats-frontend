"use client"

import Link from "next/link"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import { flushSync } from "react-dom"
import { useLocale, useTranslations } from "next-intl"
import { FileText, LoaderCircle, Mail, X } from "lucide-react"
import { PORTAL_HOME_HREF } from "@/lib/portal-access"
import {
  formatPublicApplyMinSalaryDisplay,
  getPublicApplyErrorMessage,
  isAllowedCvFile,
  isAlreadyAppliedConflict,
  isCvFileWithinSizeLimit,
  isValidEmailFormat,
  parsePublicApplyFieldErrors,
  parsePublicApplyMinSalary,
  sanitizePublicApplySalaryInput,
  submitPublicVacancyApplication,
  type PublicVacancyApplyValues,
} from "@/lib/public-vacancy-apply"
import { parseRetryAfterSeconds } from "@/lib/auth/retry-after"
import { formatCvSizeMegabytes } from "@/lib/upload-constraints"
import {
  APPLY_LOADING_TICK_MS,
  APPLY_LONG_WAIT_HINT_MS,
  getLoadingBarPercent,
} from "@/lib/apply-loading-bar"
import {
  PublicApplicationSubmitProgress,
  applySubmitProgressPanelClass,
} from "@/components/public/public-application-submit-progress"
import { ApplyEmailConfirmationModal } from "@/components/public/ApplyEmailConfirmationModal"
import { downloadCandidateProfileCvAsFile } from "@/lib/candidate-profile-cv"
import {
  DEFAULT_APPLY_PHONE_COUNTRY_ISO2,
  type PublicApplyProfileFields,
} from "@/lib/public-vacancy-apply-from-profile"
import {
  ConsentAuthorizationModal,
  type ConsentAuthorizationInitialValues,
  type ConsentAuthorizationSubmitPayload,
} from "@/components/candidato/consent-authorization-modal"
import DocumentPrevalidationPanel from "@/components/candidato/document-prevalidation-panel"
import Modal from "@/components/ui/Modal"
import { getApiErrorCode } from "@/lib/candidate-auth-consent"
import {
  getCvOutputLanguageErrorKind,
  omitCvOutputLanguageFieldError,
  toCvOutputLanguage,
} from "@/lib/cv-output-language"
import {
  getDocumentFileIdentityKey,
  prepareMultipartPdfFile,
  prevalidateDocumentFile,
  type DocumentBatchItem,
} from "@/lib/document-prevalidation"
import {
  listIdentityDocumentTypes,
  type IdentityDocumentTypeOptionDto,
} from "@/lib/api/identity-document-types"
import { PhoneCountryInput } from "@/components/ui/PhoneCountryInput"
import { isValidNationalPhone } from "@/lib/phone-format"
import {
  PDF_ONLY_ACCEPT,
  PDF_ONLY_EXTENSIONS,
  PDF_ONLY_TYPES,
  UPLOAD_MAX_BYTES_35_MB,
} from "@/lib/upload-constraints"

const APPLY_CV_ALLOWLIST = {
  types: [...PDF_ONLY_TYPES],
  extensions: [...PDF_ONLY_EXTENSIONS],
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
}

const DEFAULT_PHONE_COUNTRY_ISO2 = DEFAULT_APPLY_PHONE_COUNTRY_ISO2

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

export type PublicVacancyApplicationFormTheme = "dark" | "light"

export type PublicVacancyApplicationFormInitialValues = Partial<
  PublicApplyProfileFields & {
    documentTypeId: string
    source: string
    notes: string
  }
>

const SOURCE_OPTION_KEYS = ["social", "friends", "jobFair", "other"] as const

function buildApplyConsentSnapshot(values: {
  firstName: string
  lastName: string
  email: string
  phone: string
  phoneCountryIso2: string
  nationalId: string
}): string {
  return JSON.stringify({
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    email: values.email.trim().toLowerCase(),
    phone: values.phone.trim(),
    phoneCountryIso2: values.phoneCountryIso2.trim().toUpperCase() || DEFAULT_PHONE_COUNTRY_ISO2,
    nationalId: values.nationalId.trim(),
  })
}

interface PublicVacancyApplicationFormState {
  firstName: string
  lastName: string
  email: string
  phone: string
  phoneCountryIso2: string
  documentTypeId: string
  nationalId: string
  linkedinUrl: string
  websiteUrl: string
  /** Salary expectation as text (digits / one dot); parsed on submit. */
  minSalary: string
  source: string
  notes: string
}

type FieldKey = keyof PublicVacancyApplicationFormState | "cvFile"

const initialState: PublicVacancyApplicationFormState = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  phoneCountryIso2: DEFAULT_PHONE_COUNTRY_ISO2,
  documentTypeId: "",
  nationalId: "",
  linkedinUrl: "",
  websiteUrl: "",
  minSalary: "",
  source: "",
  notes: "",
}

function themeFieldClass(theme: PublicVacancyApplicationFormTheme): string {
  if (theme === "dark") {
    return "h-11 w-full rounded-2xl border border-border bg-muted/35 px-4 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-ats-cobre"
  }
  return "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-ats-terracotta"
}

function themeLabelClass(theme: PublicVacancyApplicationFormTheme): string {
  if (theme === "dark") return "text-sm font-medium text-foreground"
  return "text-sm font-medium text-foreground"
}

function themeErrorClass(theme: PublicVacancyApplicationFormTheme): string {
  if (theme === "dark") return "text-xs text-ats-terracotta-soft"
  return "text-xs text-destructive"
}

function themeSelectClass(theme: PublicVacancyApplicationFormTheme): string {
  if (theme === "dark") {
    return "h-11 w-full rounded-2xl border border-border bg-muted/35 px-4 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ats-cobre [&>option]:bg-[#2A2B2E] [&>option]:text-foreground"
  }
  return "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition focus:ring-2 focus:ring-ats-terracotta"
}

function themeTextareaClass(theme: PublicVacancyApplicationFormTheme): string {
  if (theme === "dark") {
    return "min-h-[120px] w-full rounded-[22px] border border-border bg-muted/35 px-4 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ats-cobre"
  }
  return "min-h-[120px] w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ats-terracotta"
}

function formatCvFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function themeCvDropzoneClass(
  theme: PublicVacancyApplicationFormTheme,
  opts: {
    isDragging: boolean
    hasFile: boolean
    hasError: boolean
    disabled: boolean
  }
): string {
  const radius = theme === "dark" ? "rounded-[22px]" : "rounded-lg"
  const focusRing =
    theme === "dark"
      ? "focus-visible:outline-ats-cobre"
      : "focus-visible:outline-ats-terracotta"
  const surface = opts.hasError
    ? "border-destructive bg-destructive/5"
    : opts.isDragging
      ? theme === "dark"
        ? "border-ats-cobre bg-ats-cobre/10"
        : "border-ats-terracotta bg-ats-terracotta/8"
      : opts.hasFile
        ? theme === "dark"
          ? "border-ats-cobre/45 bg-muted/35"
          : "border-ats-terracotta/40 bg-ats-terracotta/5"
        : theme === "dark"
          ? "border-border bg-muted/20 hover:border-foreground/30"
          : "border-border bg-background hover:border-muted-foreground/45"
  const interaction = opts.disabled
    ? "cursor-not-allowed opacity-60"
    : "cursor-pointer"

  return `relative block w-full ${radius} border-2 border-dashed p-10 text-center transition focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 ${focusRing} ${surface} ${interaction}`
}

function CvDropzoneGlyph() {
  return (
    <svg
      fill="none"
      stroke="currentColor"
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="mx-auto size-12 text-muted-foreground"
    >
      <path
        d="M16 8h11.172a2 2 0 0 1 1.414.586l7.828 7.828A2 2 0 0 1 37 17.828V38a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M27 8v8a2 2 0 0 0 2 2h8M24 26v10m-5-5h10"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function formatInitialMinSalary(
  value: number | null | undefined
): string {
  if (value == null) return ""
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return ""
  return formatPublicApplyMinSalaryDisplay(String(n))
}

function mergeInitialFormState(
  seed?: PublicVacancyApplicationFormInitialValues | null
): PublicVacancyApplicationFormState {
  if (!seed) return initialState
  return {
    firstName: seed.firstName?.trim() ?? "",
    lastName: seed.lastName?.trim() ?? "",
    email: seed.email?.trim() ?? "",
    phone: seed.phone?.trim() ?? "",
    phoneCountryIso2:
      seed.phoneCountryIso2?.trim().toUpperCase() || DEFAULT_PHONE_COUNTRY_ISO2,
    documentTypeId: seed.documentTypeId?.trim() ?? "",
    nationalId: seed.nationalId?.trim() ?? "",
    linkedinUrl: seed.linkedinUrl?.trim() ?? "",
    websiteUrl: seed.websiteUrl?.trim() ?? "",
    minSalary: formatInitialMinSalary(seed.minSalary),
    source: seed.source?.trim() ?? "",
    notes: seed.notes?.trim() ?? "",
  }
}

export function PublicVacancyApplicationForm({
  vacancyId,
  theme = "light",
  onRequestClose,
  initialValues,
  isEmailLocked = false,
  skipEmailConfirmation = false,
  useSavedProfileCv = false,
}: {
  vacancyId: string
  theme?: PublicVacancyApplicationFormTheme
  /** Tras éxito o al cerrar desde el modal. */
  onRequestClose?: () => void
  /** Prefill from candidate profile (logged-in fallback). */
  initialValues?: PublicVacancyApplicationFormInitialValues | null
  /** When true, email comes from the account and cannot be edited. */
  isEmailLocked?: boolean
  /** Logged-in apply: consent then submit, without email confirm modal. */
  skipEmailConfirmation?: boolean
  /** Logged-in apply: reuse CV already stored on the candidate profile. */
  useSavedProfileCv?: boolean
}) {
  const t = useTranslations("PublicOpportunities.applicationForm")
  const tReview = useTranslations("DocumentPrevalidation.review")
  const tCvLanguage = useTranslations("CvOutputLanguage")
  const locale = useLocale()
  const outputLanguage = toCvOutputLanguage(locale)
  const [values, setValues] = useState<PublicVacancyApplicationFormState>(() =>
    mergeInitialFormState(initialValues)
  )
  const [cvFile, setCvFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [showAlreadyAppliedLink, setShowAlreadyAppliedLink] = useState(false)
  const [rateLimitSecondsLeft, setRateLimitSecondsLeft] = useState(0)
  const [submitPhase, setSubmitPhase] = useState<"idle" | "loading" | "success">("idle")
  const [loadingOverlay, setLoadingOverlay] = useState({ percent: 0, longWait: false })
  const [isConfirmEmailModalOpen, setIsConfirmEmailModalOpen] = useState(false)
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false)
  const [isCvReviewModalOpen, setIsCvReviewModalOpen] = useState(false)
  const [isSavedCvConfirmOpen, setIsSavedCvConfirmOpen] = useState(false)
  const [cvReviewItems, setCvReviewItems] = useState<DocumentBatchItem[]>([])
  const [isCvReviewValidating, setIsCvReviewValidating] = useState(false)
  const [cvReviewIdentityKey, setCvReviewIdentityKey] = useState<string | null>(
    null
  )
  const [acceptedConsent, setAcceptedConsent] = useState<{
    payload: ConsentAuthorizationSubmitPayload
    snapshot: string
  } | null>(null)
  const loadingStartedAtRef = useRef(0)
  const cvInputRef = useRef<HTMLInputElement>(null)
  const cvDragDepthRef = useRef(0)
  const [isCvDragging, setIsCvDragging] = useState(false)
  const [documentTypes, setDocumentTypes] = useState<IdentityDocumentTypeOptionDto[]>([])
  const [isLoadingDocumentTypes, setIsLoadingDocumentTypes] = useState(true)

  const clearCvNativeInputValue = useCallback(() => {
    const input = cvInputRef.current
    if (input) input.value = ""
  }, [])

  useEffect(() => {
    const endDrag = () => {
      cvDragDepthRef.current = 0
      setIsCvDragging(false)
    }
    window.addEventListener("dragend", endDrag)
    return () => window.removeEventListener("dragend", endDrag)
  }, [])

  const inputClass = themeFieldClass(theme)
  const selectClass = themeSelectClass(theme)
  const textareaClass = themeTextareaClass(theme)
  const labelClass = themeLabelClass(theme)
  const errClass = themeErrorClass(theme)

  useEffect(() => {
    let isCancelled = false

    async function loadDocumentTypes() {
      setIsLoadingDocumentTypes(true)
      try {
        const types = await listIdentityDocumentTypes()
        if (!isCancelled) {
          setDocumentTypes(types)
        }
      } catch (error) {
        if (!isCancelled) {
          setDocumentTypes([])
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingDocumentTypes(false)
        }
      }
    }

    void loadDocumentTypes()

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (submitPhase !== "loading") return
    loadingStartedAtRef.current = Date.now()
    const tick = () => {
      const elapsedMs = Date.now() - loadingStartedAtRef.current
      setLoadingOverlay({
        percent: getLoadingBarPercent(elapsedMs),
        longWait: elapsedMs >= APPLY_LONG_WAIT_HINT_MS,
      })
    }
    tick()
    const id = window.setInterval(tick, APPLY_LOADING_TICK_MS)
    return () => window.clearInterval(id)
  }, [submitPhase])

  useEffect(() => {
    if (rateLimitSecondsLeft <= 0) return
    const id = window.setInterval(() => {
      setRateLimitSecondsLeft((s) => (s <= 1 ? 0 : s - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [rateLimitSecondsLeft])

  const handleChange = useCallback(
    (
      event: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >
    ) => {
      const { name, value } = event.target
      const key = name as keyof PublicVacancyApplicationFormState
      if (isEmailLocked && key === "email") return
      const nextValue =
        key === "minSalary" ? sanitizePublicApplySalaryInput(value) : value
      setValues((prev) => ({ ...prev, [key]: nextValue }))
      setErrors((prev) => ({ ...prev, [key]: undefined, cvFile: undefined }))
      setServerError(null)
    },
    [isEmailLocked]
  )

  const handleMinSalaryBlur = useCallback(() => {
    setValues((prev) => {
      const formatted = formatPublicApplyMinSalaryDisplay(prev.minSalary)
      if (!formatted) return prev
      return { ...prev, minSalary: formatted }
    })
  }, [])

  const handlePhoneChange = useCallback((phone: string) => {
    setValues((prev) => ({ ...prev, phone }))
    setErrors((prev) => ({ ...prev, phone: undefined }))
    setServerError(null)
  }, [])

  const handlePhoneCountryChange = useCallback((iso2: string) => {
    setValues((prev) => ({ ...prev, phoneCountryIso2: iso2 }))
    setErrors((prev) => ({ ...prev, phone: undefined }))
    setServerError(null)
  }, [])

  const applyCvFile = useCallback(
    async (file: File | null) => {
      const resolved =
        file == null ? null : await prepareMultipartPdfFile(file)
      if (resolved && !isAllowedCvFile(resolved)) {
        flushSync(() => {
          setCvFile(null)
          setErrors((prev) => ({ ...prev, cvFile: t("validation.fileType") }))
          setServerError(null)
          setIsCvDragging(false)
          cvDragDepthRef.current = 0
        })
        clearCvNativeInputValue()
        return
      }
      if (resolved && !isCvFileWithinSizeLimit(resolved)) {
        flushSync(() => {
          setCvFile(null)
          setErrors((prev) => ({
            ...prev,
            cvFile: t("validation.fileTooLarge", {
              size: formatCvSizeMegabytes(resolved.size),
            }),
          }))
          setServerError(null)
          setIsCvDragging(false)
          cvDragDepthRef.current = 0
        })
        clearCvNativeInputValue()
        return
      }
      // Commit in one synchronous turn so clear → immediate re-drop never races.
      flushSync(() => {
        setCvFile(resolved)
        setErrors((prev) => ({ ...prev, cvFile: undefined }))
        setServerError(null)
        setIsCvDragging(false)
        cvDragDepthRef.current = 0
        setCvReviewIdentityKey(null)
      })
      clearCvNativeInputValue()
    },
    [clearCvNativeInputValue, t]
  )

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files?.[0] ?? null
      event.target.value = ""
      if (!selected) return
      void applyCvFile(selected)
    },
    [applyCvFile]
  )

  /** Clear native value only — avoid setState here (re-render can cancel the file dialog). */
  const prepareCvPicker = useCallback(() => {
    if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
    clearCvNativeInputValue()
  }, [clearCvNativeInputValue, rateLimitSecondsLeft, submitPhase])

  const openCvPicker = useCallback(() => {
    if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
    // Reset before opening so selecting the same path fires `change` again.
    prepareCvPicker()
    cvInputRef.current?.click()
  }, [prepareCvPicker, rateLimitSecondsLeft, submitPhase])

  const handleCvDragEnter = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
      event.preventDefault()
      event.stopPropagation()
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
      cvDragDepthRef.current += 1
      setIsCvDragging(true)
    },
    [rateLimitSecondsLeft, submitPhase]
  )

  const handleCvDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
      event.preventDefault()
      event.stopPropagation()
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
    },
    [rateLimitSecondsLeft, submitPhase]
  )

  const handleCvDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    cvDragDepthRef.current = Math.max(0, cvDragDepthRef.current - 1)
    if (cvDragDepthRef.current === 0) setIsCvDragging(false)
  }, [])

  const handleCvDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
      event.preventDefault()
      event.stopPropagation()
      cvDragDepthRef.current = 0
      setIsCvDragging(false)
      const dropped = filesFromDataTransfer(event.dataTransfer)
      if (dropped.length) void applyCvFile(dropped[0] ?? null)
    },
    [applyCvFile, rateLimitSecondsLeft, submitPhase]
  )

  const handleCvDropzoneKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        openCvPicker()
      }
    },
    [openCvPicker, rateLimitSecondsLeft, submitPhase]
  )

  const handleRemoveCvFile = useCallback(() => {
    if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return
    void applyCvFile(null)
  }, [applyCvFile, rateLimitSecondsLeft, submitPhase])

  const validateClient = useCallback((): Partial<Record<FieldKey, string>> => {
    const next: Partial<Record<FieldKey, string>> = {}
    if (!values.firstName.trim()) next.firstName = t("validation.firstNameRequired")
    if (!values.lastName.trim()) next.lastName = t("validation.lastNameRequired")
    if (!values.email.trim()) next.email = t("validation.emailRequired")
    else if (!isValidEmailFormat(values.email)) next.email = t("validation.emailInvalid")
    if (!values.phone.trim()) next.phone = t("validation.phoneRequired")
    else if (!isValidNationalPhone(values.phone, values.phoneCountryIso2)) {
      next.phone = t("validation.phoneInvalid")
    }
    if (!values.documentTypeId.trim()) {
      next.documentTypeId = t("validation.documentTypeRequired")
    }
    if (!values.nationalId.trim()) {
      next.nationalId = t("validation.documentNumberRequired")
    }
    if (!values.minSalary.trim()) {
      next.minSalary = t("validation.minSalaryRequired")
    } else if (parsePublicApplyMinSalary(values.minSalary) == null) {
      next.minSalary = t("validation.minSalaryInvalid")
    }
    if (!useSavedProfileCv) {
      if (!cvFile) next.cvFile = t("validation.cvRequired")
      else if (!isAllowedCvFile(cvFile)) next.cvFile = t("validation.fileType")
      else if (!isCvFileWithinSizeLimit(cvFile))
        next.cvFile = t("validation.fileTooLarge", {
          size: formatCvSizeMegabytes(cvFile.size),
        })
    }

    return next
  }, [
    values.firstName,
    values.lastName,
    values.email,
    values.phone,
    values.phoneCountryIso2,
    values.documentTypeId,
    values.nationalId,
    values.minSalary,
    cvFile,
    useSavedProfileCv,
    t,
  ])

  const executeSubmit = useCallback(async (
    consentOverride?: ConsentAuthorizationSubmitPayload
  ) => {
    const authConsent = consentOverride ?? acceptedConsent?.payload
    if (!authConsent) return
    if (!useSavedProfileCv && !cvFile) return

    setSubmitPhase("loading")
    setLoadingOverlay({ percent: 0, longWait: false })
    setServerError(null)
    setShowAlreadyAppliedLink(false)
    setErrors({})
    setIsConfirmEmailModalOpen(false)

    const minSalary = parsePublicApplyMinSalary(values.minSalary)
    if (minSalary == null) {
      setSubmitPhase("idle")
      return
    }

    let resolvedCvFile = cvFile
    if (useSavedProfileCv) {
      try {
        resolvedCvFile = await prepareMultipartPdfFile(
          await downloadCandidateProfileCvAsFile()
        )
      } catch {
        setSubmitPhase("idle")
        setServerError(t("validation.fileInvalid"))
        return
      }
      if (!isAllowedCvFile(resolvedCvFile)) {
        setSubmitPhase("idle")
        setServerError(t("validation.fileType"))
        return
      }
      if (!isCvFileWithinSizeLimit(resolvedCvFile)) {
        setSubmitPhase("idle")
        setServerError(
          t("validation.fileTooLarge", {
            size: formatCvSizeMegabytes(resolvedCvFile.size),
          })
        )
        return
      }
    }

    if (!resolvedCvFile) {
      setSubmitPhase("idle")
      return
    }

    const payload: PublicVacancyApplyValues = {
      firstName: consentOverride?.firstNames ?? values.firstName,
      lastName: consentOverride?.lastNames ?? values.lastName,
      email: values.email,
      phone: consentOverride?.phoneNationalNumber || values.phone,
      documentTypeId: values.documentTypeId,
      nationalId: consentOverride?.identityDocument || values.nationalId,
      linkedinUrl: values.linkedinUrl,
      websiteUrl: values.websiteUrl,
      source: values.source,
      notes: values.notes,
      minSalary,
      cvFile: resolvedCvFile,
      authConsent,
    }

    try {
      await submitPublicVacancyApplication(vacancyId, payload, outputLanguage)
      setValues(initialState)
      setCvFile(null)
      setAcceptedConsent(null)
      setSubmitPhase("success")
    } catch (err: unknown) {
      setSubmitPhase("idle")
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: number }).status)
          : 0
      const body =
        typeof err === "object" && err !== null && "body" in err
          ? (err as { body?: unknown }).body
          : undefined
      const retryAfter =
        typeof err === "object" && err !== null && "retryAfter" in err
          ? Number((err as { retryAfter?: number }).retryAfter)
          : undefined

      const cvLanguageError = getCvOutputLanguageErrorKind(err)
      if (cvLanguageError) {
        setServerError(tCvLanguage(cvLanguageError))
        return
      }

      const consentCode = getApiErrorCode(err)
      if (consentCode === "AUTH_CONSENT_VERSION_MISMATCH") {
        setServerError(t("validation.consentVersionMismatch"))
        return
      }
      if (consentCode === "AUTH_CONSENT_NATIONAL_ID_CONFLICT") {
        setServerError(t("validation.consentNationalIdConflict"))
        return
      }
      if (consentCode === "AUTH_CONSENT_VALIDATION") {
        setServerError(t("validation.consentValidation"))
        return
      }

      if (isAlreadyAppliedConflict(status, body)) {
        setServerError(t("validation.alreadyApplied"))
        setShowAlreadyAppliedLink(true)
        return
      }

      if (status === 404) {
        setServerError(t("validation.vacancyUnavailable"))
        return
      }

      if (status === 429) {
        const seconds = parseRetryAfterSeconds(
          retryAfter != null && Number.isFinite(retryAfter)
            ? String(retryAfter)
            : null
        )
        setRateLimitSecondsLeft(seconds)
        const apiMessage = getPublicApplyErrorMessage(status, body, undefined, locale)
        setServerError(
          apiMessage ||
            t("validation.rateLimited", { seconds: String(seconds) })
        )
        return
      }

      if (status === 413) {
        const sizeBytes = resolvedCvFile?.size ?? cvFile?.size
        setErrors((prev) => ({
          ...prev,
          cvFile: t("validation.fileTooLarge", {
            size: formatCvSizeMegabytes(sizeBytes ?? 0),
          }),
        }))
        setServerError(getPublicApplyErrorMessage(status, body, sizeBytes, locale))
        return
      }

      if (status === 415) {
        setErrors((prev) => ({
          ...prev,
          cvFile: t("validation.fileInvalid"),
        }))
        setServerError(getPublicApplyErrorMessage(status, body, undefined, locale))
        return
      }

      if (status === 400) {
        const fieldMap = omitCvOutputLanguageFieldError(
          parsePublicApplyFieldErrors(body)
        )
        if (Object.keys(fieldMap).length > 0) {
          setErrors(fieldMap as Partial<Record<FieldKey, string>>)
          setServerError(t("validation.reviewFields"))
          return
        }
        setServerError(getPublicApplyErrorMessage(status, body, undefined, locale))
        return
      }

      setServerError(getPublicApplyErrorMessage(status, body, undefined, locale))
    }
  }, [
    cvFile,
    values,
    vacancyId,
    t,
    tCvLanguage,
    locale,
    outputLanguage,
    acceptedConsent,
    useSavedProfileCv,
  ])

  const continueAfterDocumentConfirm = useCallback(() => {
    const snapshot = buildApplyConsentSnapshot(values)
    if (acceptedConsent?.snapshot === snapshot) {
      if (skipEmailConfirmation) {
        void executeSubmit()
        return
      }
      setIsConfirmEmailModalOpen(true)
      return
    }
    setIsConsentModalOpen(true)
  }, [acceptedConsent, executeSubmit, skipEmailConfirmation, values])

  const openCvReviewModal = useCallback(
    async (file: File) => {
      setIsCvReviewValidating(true)
      setIsCvReviewModalOpen(true)
      setCvReviewItems([
        {
          id: "apply-cv",
          file,
          role: "cv",
          reviewStatus: "validating",
        },
      ])
      try {
        const result = await prevalidateDocumentFile(file, APPLY_CV_ALLOWLIST)
        setCvFile(result.file)
        setCvReviewItems([
          {
            id: "apply-cv",
            file: result.file,
            role: "cv",
            reviewStatus: result.valid ? "valid" : "invalid",
            reason: result.reason,
          },
        ])
        setCvReviewIdentityKey(getDocumentFileIdentityKey(result.file))
      } finally {
        setIsCvReviewValidating(false)
      }
    },
    []
  )

  const handleReplaceApplyCv = useCallback(
    async (_id: string, file: File) => {
      const prepared = await prepareMultipartPdfFile(file)
      await applyCvFile(prepared)
      if (!isAllowedCvFile(prepared) || !isCvFileWithinSizeLimit(prepared)) {
        setIsCvReviewModalOpen(false)
        setCvReviewItems([])
        setCvReviewIdentityKey(null)
        return
      }
      setIsCvReviewValidating(true)
      setCvReviewItems([
        {
          id: "apply-cv",
          file: prepared,
          role: "cv",
          reviewStatus: "validating",
        },
      ])
      try {
        const result = await prevalidateDocumentFile(prepared, APPLY_CV_ALLOWLIST)
        setCvFile(result.file)
        setCvReviewItems([
          {
            id: "apply-cv",
            file: result.file,
            role: "cv",
            reviewStatus: result.valid ? "valid" : "invalid",
            reason: result.reason,
          },
        ])
        setCvReviewIdentityKey(getDocumentFileIdentityKey(result.file))
      } finally {
        setIsCvReviewValidating(false)
      }
    },
    [applyCvFile]
  )

  const handleConfirmCvReview = useCallback(() => {
    const item = cvReviewItems[0]
    if (!item || item.reviewStatus !== "valid" || isCvReviewValidating) return
    setIsCvReviewModalOpen(false)
    continueAfterDocumentConfirm()
  }, [continueAfterDocumentConfirm, cvReviewItems, isCvReviewValidating])

  const handleConfirmSavedCv = useCallback(() => {
    setIsSavedCvConfirmOpen(false)
    continueAfterDocumentConfirm()
  }, [continueAfterDocumentConfirm])

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (submitPhase === "loading" || rateLimitSecondsLeft > 0) return

      const clientErrors = validateClient()
      if (Object.keys(clientErrors).length > 0) {
        setErrors(clientErrors)
        setServerError(null)
        return
      }

      if (useSavedProfileCv) {
        setIsSavedCvConfirmOpen(true)
        return
      }

      if (!cvFile) return

      const identityKey = getDocumentFileIdentityKey(cvFile)
      if (
        cvReviewIdentityKey === identityKey &&
        cvReviewItems[0]?.reviewStatus === "valid" &&
        cvReviewItems[0]?.file === cvFile
      ) {
        continueAfterDocumentConfirm()
        return
      }

      await openCvReviewModal(cvFile)
    },
    [
      submitPhase,
      rateLimitSecondsLeft,
      validateClient,
      useSavedProfileCv,
      cvFile,
      cvReviewIdentityKey,
      cvReviewItems,
      continueAfterDocumentConfirm,
      openCvReviewModal,
    ]
  )

  const consentInitialValues = useMemo<ConsentAuthorizationInitialValues>(
    () => ({
      firstNames: values.firstName,
      lastNames: values.lastName,
      documentId: values.nationalId,
      email: values.email,
      phone: values.phone,
      phoneCountryIso2: values.phoneCountryIso2,
    }),
    [
      values.firstName,
      values.lastName,
      values.nationalId,
      values.email,
      values.phone,
      values.phoneCountryIso2,
    ]
  )

  const handleCloseConsent = useCallback(() => {
    setIsConsentModalOpen(false)
  }, [])

  const handleAcceptConsent = useCallback(
    async (payload: ConsentAuthorizationSubmitPayload) => {
      setValues((prev) => ({
        ...prev,
        firstName: payload.firstNames,
        lastName: payload.lastNames,
        nationalId: payload.identityDocument || prev.nationalId,
        phone: payload.phoneNationalNumber || prev.phone,
        phoneCountryIso2:
          payload.phoneCountryIso2 || prev.phoneCountryIso2,
      }))
      setAcceptedConsent({
        payload,
        snapshot: buildApplyConsentSnapshot({
          firstName: payload.firstNames,
          lastName: payload.lastNames,
          email: values.email,
          phone: payload.phoneNationalNumber || values.phone,
          phoneCountryIso2:
            payload.phoneCountryIso2 || values.phoneCountryIso2,
          nationalId: payload.identityDocument || values.nationalId,
        }),
      })
      setIsConsentModalOpen(false)
      if (skipEmailConfirmation) {
        await executeSubmit(payload)
        return
      }
      setIsConfirmEmailModalOpen(true)
    },
    [
      values.email,
      values.phone,
      values.phoneCountryIso2,
      values.nationalId,
      skipEmailConfirmation,
      executeSubmit,
    ]
  )

  if (submitPhase === "success") {
    return (
      <div className="space-y-6">
        <div
          className={applySubmitProgressPanelClass(theme)}
          role="status"
          aria-live="polite"
        >
          <PublicApplicationSubmitProgress mode="success" theme={theme} />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link
            href="/portal-oportunidades"
            className={
              theme === "dark"
                ? "inline-flex items-center justify-center rounded-full bg-ats-warm-white px-5 py-2.5 text-sm font-medium text-ats-grafito transition hover:opacity-95"
                : "inline-flex items-center justify-center rounded-lg bg-ats-terracotta px-5 py-2.5 text-sm font-medium text-ats-warm-white hover:opacity-95"
            }
          >
            {t("actions.backToList")}
          </Link>
          {onRequestClose ? (
            <button
              type="button"
              onClick={onRequestClose}
              className={
                theme === "dark"
                  ? "inline-flex items-center justify-center rounded-full border border-border px-5 py-2.5 text-sm font-medium text-foreground/88 hover:bg-muted/45"
                  : "inline-flex items-center justify-center rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              }
            >
              {t("actions.close")}
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  const disabled = submitPhase === "loading" || rateLimitSecondsLeft > 0
  const showProgressOverlay = submitPhase === "loading"

  return (
    <div className="relative">
      {showProgressOverlay ? (
        <div className={applySubmitProgressPanelClass(theme, { absolute: true })}>
          <PublicApplicationSubmitProgress
            mode="loading"
            theme={theme}
            loadingBarPercent={loadingOverlay.percent}
            showLongWaitHint={loadingOverlay.longWait}
          />
        </div>
      ) : null}
      <form
        onSubmit={handleSubmit}
        aria-busy={showProgressOverlay}
        className={`grid grid-cols-1 gap-x-4 gap-y-5 transition-opacity duration-200 sm:grid-cols-2 ${showProgressOverlay ? "pointer-events-none select-none opacity-[0.38] blur-[0.5px]" : ""}`}
      >
      {serverError ? (
        <div className="sm:col-span-2 space-y-2" role="alert">
          <p className={errClass}>{serverError}</p>
          {showAlreadyAppliedLink ? (
            <Link
              href={PORTAL_HOME_HREF.candidate}
              className="inline-flex text-sm font-medium text-ats-cobre underline-offset-4 hover:underline"
            >
              {t("validation.alreadyAppliedCta")}
            </Link>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
          <label htmlFor="apply-firstName" className={labelClass}>
            {t("fields.firstName")}
          </label>
          <input
            id="apply-firstName"
            name="firstName"
            value={values.firstName}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled}
            autoComplete="given-name"
            placeholder={t("placeholders.firstName")}
            aria-invalid={Boolean(errors.firstName)}
            aria-describedby={errors.firstName ? "apply-firstName-err" : undefined}
          />
          {errors.firstName ? (
            <p id="apply-firstName-err" className={errClass} role="alert">
              {errors.firstName}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="apply-lastName" className={labelClass}>
            {t("fields.lastName")}
          </label>
          <input
            id="apply-lastName"
            name="lastName"
            value={values.lastName}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled}
            autoComplete="family-name"
            placeholder={t("placeholders.lastName")}
            aria-invalid={Boolean(errors.lastName)}
            aria-describedby={errors.lastName ? "apply-lastName-err" : undefined}
          />
          {errors.lastName ? (
            <p id="apply-lastName-err" className={errClass} role="alert">
              {errors.lastName}
            </p>
          ) : null}
        </div>
      <div className="space-y-2">
          <label htmlFor="apply-email" className={labelClass}>
            {t("fields.email")}
          </label>
          <input
            id="apply-email"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled || isEmailLocked}
            readOnly={isEmailLocked}
            autoComplete="email"
            placeholder={t("placeholders.email")}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "apply-email-err" : undefined}
          />
          {errors.email ? (
            <p id="apply-email-err" className={errClass} role="alert">
              {errors.email}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="apply-phone" className={labelClass}>
            {t("fields.phone")}
          </label>
          <PhoneCountryInput
            id="apply-phone"
            name="phone"
            phone={values.phone}
            countryIso2={values.phoneCountryIso2}
            onPhoneChange={handlePhoneChange}
            onCountryChange={handlePhoneCountryChange}
            disabled={disabled}
            countryAriaLabel={t("aria.phoneCountry")}
            loadingLabel={t("placeholders.loadingCountries")}
            searchPlaceholder={t("placeholders.searchCountry")}
            emptyResultsLabel={t("placeholders.noCountries")}
            surface={theme === "dark" ? "public-dark" : "public-light"}
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? "apply-phone-err" : undefined}
          />
          {errors.phone ? (
            <p id="apply-phone-err" className={errClass} role="alert">
              {errors.phone}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="apply-documentTypeId" className={labelClass}>
            {t("fields.documentType")}
          </label>
          <select
            id="apply-documentTypeId"
            name="documentTypeId"
            value={values.documentTypeId}
            onChange={handleChange}
            className={selectClass}
            disabled={disabled || isLoadingDocumentTypes}
            aria-invalid={Boolean(errors.documentTypeId)}
            aria-describedby={errors.documentTypeId ? "apply-documentTypeId-err" : undefined}
          >
            <option value="">
              {isLoadingDocumentTypes
                ? t("placeholders.loadingDocTypes")
                : documentTypes.length === 0
                  ? t("placeholders.noDocTypes")
                  : t("placeholders.selectDocType")}
            </option>
            {documentTypes.map((docType) => (
              <option key={docType.id} value={docType.id}>
                {docType.name}
              </option>
            ))}
          </select>
          {errors.documentTypeId ? (
            <p id="apply-documentTypeId-err" className={errClass} role="alert">
              {errors.documentTypeId}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="apply-nationalId" className={labelClass}>
            {t("fields.documentNumber")}
          </label>
          <input
            id="apply-nationalId"
            name="nationalId"
            value={values.nationalId}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled}
            placeholder={t("placeholders.documentNumber")}
            aria-invalid={Boolean(errors.nationalId)}
            aria-describedby={errors.nationalId ? "apply-nationalId-err" : undefined}
          />
          {errors.nationalId ? (
            <p id="apply-nationalId-err" className={errClass} role="alert">
              {errors.nationalId}
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <label htmlFor="apply-source" className={labelClass}>
            {t("fields.source")}
          </label>
          <select
            id="apply-source"
            name="source"
            value={values.source}
            onChange={handleChange}
            className={selectClass}
            disabled={disabled}
            aria-invalid={Boolean(errors.source)}
            aria-describedby={errors.source ? "apply-source-err" : undefined}
          >
            <option value="">{t("placeholders.selectOption")}</option>
            {SOURCE_OPTION_KEYS.map((key) => (
              <option key={key} value={t(`sources.${key}`)}>
                {t(`sources.${key}`)}
              </option>
            ))}
          </select>
          {errors.source ? (
            <p id="apply-source-err" className={errClass} role="alert">
              {errors.source}
            </p>
          ) : null}
        </div>
      <div className="space-y-2">
          <label htmlFor="apply-linkedin" className={labelClass}>
            {t("fields.linkedin")}
          </label>
          <input
            id="apply-linkedin"
            name="linkedinUrl"
            value={values.linkedinUrl}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled}
            placeholder="https://linkedin.com/in/…"
          />
        </div>
      <div className="space-y-2">
          <label htmlFor="apply-website" className={labelClass}>
            {t("fields.website")}
          </label>
          <input
            id="apply-website"
            name="websiteUrl"
            value={values.websiteUrl}
            onChange={handleChange}
            className={inputClass}
            disabled={disabled}
            placeholder="https://…"
          />
        </div>
      <div className="space-y-2">
        <label htmlFor="apply-minSalary" className={labelClass}>
          {t("fields.minSalary")}
        </label>
        <div
          className={
            theme === "dark"
              ? "flex h-11 items-center rounded-2xl border border-border bg-muted/35 px-3 focus-within:ring-2 focus-within:ring-ats-cobre"
              : "flex h-11 items-center rounded-lg border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-ats-terracotta"
          }
        >
          <div
            className="shrink-0 select-none text-sm text-muted-foreground"
            aria-hidden
          >
            $
          </div>
          <input
            id="apply-minSalary"
            name="minSalary"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={values.minSalary}
            onChange={handleChange}
            onBlur={handleMinSalaryBlur}
            className="block min-w-0 grow bg-transparent py-2 pl-1 pr-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
            disabled={disabled}
            placeholder={t("placeholders.minSalary")}
            aria-invalid={Boolean(errors.minSalary)}
            aria-describedby={
              errors.minSalary
                ? "apply-minSalary-currency apply-minSalary-err"
                : "apply-minSalary-currency"
            }
          />
          <div
            id="apply-minSalary-currency"
            className="shrink-0 select-none text-sm text-muted-foreground"
          >
            {t("fields.minSalaryCurrency")}
          </div>
        </div>
        {errors.minSalary ? (
          <p id="apply-minSalary-err" className={errClass} role="alert">
            {errors.minSalary}
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <label htmlFor="apply-notes" className={labelClass}>
          {t("fields.notes")}
        </label>
        <textarea
          id="apply-notes"
          name="notes"
          value={values.notes}
          onChange={handleChange}
          rows={4}
          disabled={disabled}
          className={textareaClass}
        />
        {errors.notes ? (
          <p className={errClass} role="alert">
            {errors.notes}
          </p>
        ) : null}
      </div>

      {useSavedProfileCv ? null : (
        <div className="space-y-2 sm:col-span-2">
          <label htmlFor="apply-cv" className={labelClass}>
            {t("fields.resume")}
          </label>
          <div className="relative">
            {/*
              Dropzone stays a div (not label[htmlFor]): dropping onto a label
              tied to <input type="file"> often opens the picker instead of
              accepting the file. Click still opens via prepare + input.click().
            */}
            <div
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-disabled={disabled || undefined}
              onClick={openCvPicker}
              onKeyDown={handleCvDropzoneKeyDown}
              onDragEnter={handleCvDragEnter}
              onDragOver={handleCvDragOver}
              onDragLeave={handleCvDragLeave}
              onDrop={handleCvDrop}
              aria-label={
                isCvDragging
                  ? t("file.dropActive")
                  : cvFile
                    ? cvFile.name
                    : t("file.selectPdf")
              }
              aria-describedby={
                errors.cvFile ? "apply-cv-helper apply-cv-err" : "apply-cv-helper"
              }
              aria-invalid={Boolean(errors.cvFile) || undefined}
              className={themeCvDropzoneClass(theme, {
                isDragging: isCvDragging,
                hasFile: Boolean(cvFile),
                hasError: Boolean(errors.cvFile),
                disabled,
              })}
            >
              <div className="pointer-events-none">
                {cvFile ? (
                  <FileText
                    className={
                      theme === "dark"
                        ? "mx-auto size-12 text-ats-cobre"
                        : "mx-auto size-12 text-ats-terracotta"
                    }
                    strokeWidth={1.5}
                    aria-hidden
                  />
                ) : (
                  <CvDropzoneGlyph />
                )}
                <span className="mt-2 block text-sm font-semibold text-foreground">
                  {isCvDragging
                    ? t("file.dropActive")
                    : cvFile
                      ? cvFile.name
                      : t("file.selectPdf")}
                </span>
                <span
                  id="apply-cv-helper"
                  className="mt-1 block text-xs text-muted-foreground"
                >
                  {cvFile
                    ? `${formatCvFileSize(cvFile.size)} · ${t("file.changeFile")}`
                    : t("file.helper")}
                </span>
              </div>
            </div>
            {cvFile ? (
              <button
                type="button"
                onClick={handleRemoveCvFile}
                disabled={disabled}
                className={
                  theme === "dark"
                    ? "pointer-events-auto absolute right-3 top-3 z-10 rounded-lg p-1.5 text-muted-foreground transition hover:bg-muted/60 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                    : "pointer-events-auto absolute right-3 top-3 z-10 rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                }
                aria-label={t("file.removeAria", { fileName: cvFile.name })}
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
            <input
              ref={cvInputRef}
              id="apply-cv"
              name="cvFile"
              type="file"
              accept={PDF_ONLY_ACCEPT}
              onChange={handleFileChange}
              className="pointer-events-none sr-only"
              tabIndex={-1}
              disabled={disabled}
              data-testid="apply-cv-input"
            />
          </div>
          {errors.cvFile ? (
            <p id="apply-cv-err" className={errClass} role="alert">
              {errors.cvFile}
            </p>
          ) : null}
        </div>
      )}

      <div
        className={`flex flex-col gap-3 border-t pt-4 sm:col-span-2 sm:flex-row sm:items-center ${
          theme === "dark" ? "border-border" : "border-border"
        }`}
      >
        <button
          type="submit"
          disabled={disabled}
          className={
            theme === "dark"
              ? "inline-flex w-full items-center justify-center gap-2 rounded-full bg-ats-warm-white px-6 py-3 text-sm font-medium text-ats-grafito disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              : "inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ats-terracotta px-6 py-3 text-sm font-medium text-ats-warm-white disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          }
          aria-live="polite"
        >
          {disabled && submitPhase === "loading" ? (
            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
          ) : (
            <Mail className="h-4 w-4 shrink-0" aria-hidden />
          )}
          {submitPhase === "loading"
            ? t("actions.submitting")
            : rateLimitSecondsLeft > 0
              ? t("actions.retryIn", { seconds: String(rateLimitSecondsLeft) })
              : t("actions.submit")}
        </button>
        {submitPhase === "loading" ? (
          <p
            className={
              theme === "dark"
                ? "text-xs text-muted-foreground sm:ml-1"
                : "text-xs text-muted-foreground sm:ml-1"
            }
            role="status"
            aria-live="polite"
          >
            {t("steps.processingHint")}
          </p>
        ) : null}
      </div>
    </form>
    
    <ApplyEmailConfirmationModal
      isOpen={isConfirmEmailModalOpen}
      onConfirm={() => {
        void executeSubmit()
      }}
      onCancel={() => setIsConfirmEmailModalOpen(false)}
      email={values.email}
      theme={theme}
      isSubmitting={submitPhase === "loading"}
    />
    <ConsentAuthorizationModal
      isOpen={isConsentModalOpen}
      onClose={handleCloseConsent}
      onAccept={handleAcceptConsent}
      initialValues={consentInitialValues}
      variant="public"
      isDismissible
    />
    <Modal
      isOpen={isCvReviewModalOpen}
      onClose={() => {
        if (isCvReviewValidating) return
        setIsCvReviewModalOpen(false)
      }}
      title={tReview("titleApply")}
      size="md"
      overlayZIndexClass="z-[100]"
      closeOnEscape={!isCvReviewValidating}
      closeOnOverlayClick={!isCvReviewValidating}
      footer={
        <div className="flex w-full justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsCvReviewModalOpen(false)}
            disabled={isCvReviewValidating}
            className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:cursor-not-allowed disabled:opacity-60"
          >
            {tReview("back")}
          </button>
          <button
            type="button"
            onClick={handleConfirmCvReview}
            disabled={
              isCvReviewValidating ||
              cvReviewItems[0]?.reviewStatus !== "valid"
            }
            className="inline-flex items-center justify-center rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:cursor-not-allowed disabled:opacity-60"
          >
            {tReview("confirmApply")}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="font-sans text-sm text-foreground">
          {tReview("applyConfirmNote")}
        </p>
        <DocumentPrevalidationPanel
          items={cvReviewItems}
          allowEdit={!isCvReviewValidating}
          accept={PDF_ONLY_ACCEPT}
          onReplace={handleReplaceApplyCv}
        />
      </div>
    </Modal>
    <Modal
      isOpen={isSavedCvConfirmOpen}
      onClose={() => setIsSavedCvConfirmOpen(false)}
      title={tReview("titleApplySaved")}
      size="sm"
      overlayZIndexClass="z-[100]"
      footer={
        <div className="flex w-full justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsSavedCvConfirmOpen(false)}
            className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            {tReview("back")}
          </button>
          <button
            type="button"
            onClick={handleConfirmSavedCv}
            className="inline-flex items-center justify-center rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            {tReview("confirmApplySaved")}
          </button>
        </div>
      }
    >
      <p className="font-sans text-sm text-foreground">
        {tReview("applySavedBody")}
      </p>
    </Modal>
    </div>
  )
}
