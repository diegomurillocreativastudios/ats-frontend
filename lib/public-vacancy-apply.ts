import { normalizePlatformLocale, type PlatformLocale } from "@/lib/platform-locale-format"
import { apiClient } from "@/lib/api"
import type { CandidateAuthConsentSubmitBody } from "@/lib/candidate-auth-consent"
import {
  CV_OUTPUT_LANGUAGE_FIELD,
  type CvOutputLanguage,
} from "@/lib/cv-output-language"
import { sanitizePhoneDigits } from "@/lib/phone-format"
import { MIME_PDF, UPLOAD_MAX_BYTES_35_MB, formatCvTooLargeMessage } from "@/lib/upload-constraints"

/** Límite alineado con backend security-hardening (CV ≤ 35 MiB). */
export const PUBLIC_CV_MAX_BYTES = UPLOAD_MAX_BYTES_35_MB

export interface PublicVacancyApplyValues {
  firstName: string
  lastName: string
  email: string
  phone?: string
  documentTypeId?: string
  nationalId?: string
  linkedinUrl?: string
  websiteUrl?: string
  source?: string
  notes?: string
  /** Salary expectation (USD). Required on the public form; optional on logged-in apply. */
  minSalary?: number
  cvFile: File
  /** Evidencia de consent and auth aceptada antes de postular (misma forma que POST auth-consent). */
  authConsent?: CandidateAuthConsentSubmitBody
}

export interface PublicVacancyApplySuccess {
  message: string
  /** `null` mientras el backend no lo envíe (fase 2 del flujo post-aplicación). */
  applicationId: string | null
}

interface CandidatePersonalAppliancePayload {
  firstName: string
  lastName: string
  email: string
  phoneNumber: string
  documentTypeId?: string
  nationalId?: string
  linkedinUrl: string
  websiteUrl: string
  source: string
  notes: string
  minSalary?: number
}

/** Deja solo dígitos y como máximo un punto decimal (sin letras ni signos). */
export function sanitizePublicApplySalaryInput(raw: string): string {
  let out = ""
  let hasDot = false
  for (const ch of raw) {
    if (ch >= "0" && ch <= "9") {
      out += ch
      continue
    }
    if (ch === "." && !hasDot) {
      out += ch
      hasDot = true
    }
  }
  return out
}

/** Parse salary expectation: empty / invalid / negative → null; otherwise number. */
export function parsePublicApplyMinSalary(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

/** Formato visual con dos decimales; vacío si no hay número válido. */
export function formatPublicApplyMinSalaryDisplay(raw: string): string {
  const n = parsePublicApplyMinSalary(raw)
  if (n == null) return ""
  return n.toFixed(2)
}

function getRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function getApiMessage(record: Record<string, unknown> | null): string | null {
  if (!record || typeof record.message !== "string") return null
  const trimmed = record.message.trim()
  return trimmed !== "" ? trimmed : null
}

function getBodyTextMessage(body: unknown): string | null {
  if (typeof body === "string") {
    // ASP.NET may return a JSON string; strip surrounding quotes if present.
    // Use [\s\S] instead of the `s` flag (tsconfig target is ES2017).
    const trimmed = body.trim().replace(/^"([\s\S]*)"$/, "$1").trim()
    return trimmed !== "" ? trimmed : null
  }
  return getApiMessage(getRecord(body))
}

function mapIdentityDocumentApplyError(
  message: string | null,
  locale?: string | null
): string | null {
  if (!message) return null
  if (/documentType(Code|Id).*required|required.*documentType(Code|Id)/i.test(message)) {
    return applyMessage("identityTypeRequired", locale)
  }
  if (/nationalId is required when documentType/i.test(message)) {
    return applyMessage("identityNumberRequired", locale)
  }
  if (/documentTypeCode is invalid|documentTypeId is invalid/i.test(message)) {
    return applyMessage("identityTypeInvalid", locale)
  }
  if (/documentTypeCode and documentTypeId must reference/i.test(message)) {
    return applyMessage("identityTypeInconsistent", locale)
  }
  return null
}

/** Extrae mapa campo → mensaje desde cuerpos típicos de validación .NET / ASP.NET. */
export function parsePublicApplyFieldErrors(body: unknown): Record<string, string> {
  const record = getRecord(body)
  if (!record) return {}

  const errorsRaw = record.errors ?? record.Errors
  if (errorsRaw && typeof errorsRaw === "object" && !Array.isArray(errorsRaw)) {
    const out: Record<string, string> = {}
    for (const [key, val] of Object.entries(errorsRaw as Record<string, unknown>)) {
      if (Array.isArray(val) && val[0] != null) {
        out[key] = String(val[0])
      } else if (typeof val === "string") {
        out[key] = val
      }
    }
    if (Object.keys(out).length) return out
  }

  const fieldErrors = record.fieldErrors ?? record.field_errors
  if (fieldErrors && typeof fieldErrors === "object" && !Array.isArray(fieldErrors)) {
    const out: Record<string, string> = {}
    for (const [key, val] of Object.entries(fieldErrors as Record<string, unknown>)) {
      if (typeof val === "string") out[key] = val
      else if (Array.isArray(val) && val[0] != null) out[key] = String(val[0])
    }
    return out
  }

  return {}
}

/** Código estable del backend cuando ya existe postulación (o match legacy). */
export const ALREADY_APPLIED_CODE = "ALREADY_APPLIED"

/** Código cuando falta consentimiento vigente y no se envió AuthConsent. */
export const AUTH_CONSENT_REQUIRED_CODE = "AUTH_CONSENT_REQUIRED"

function applyCopyLocale(locale?: string | null): PlatformLocale {
  return normalizePlatformLocale(locale)
}

const APPLY_MESSAGES = {
  alreadyApplied: {
    es: "Ya postulaste a esta vacante. Revisá el estado en tu portal de candidato.",
    en: "You already applied to this vacancy. Check the status in your candidate portal.",
    de: "Sie haben sich bereits auf diese Stelle beworben. Überprüfen Sie den Status in Ihrem Kandidatenportal.",
    fr: "Vous avez déjà postulé à ce poste. Vérifiez le statut sur votre portail candidat.",
    it: "Ti sei già candidato per questo posto vacante. Controlla lo stato nel portale dei candidati.",
  },
  authConsentRequired: {
    es: "Necesitás aceptar la autorización y consentimiento para postular.",
    en: "You need to accept the authorization and consent to apply.",
    de: "Um sich bewerben zu können, müssen Sie die Genehmigung und Einwilligung akzeptieren.",
    fr: "Vous devez accepter l’autorisation et le consentement pour postuler.",
    it: "È necessario accettare l'autorizzazione e il consenso per presentare domanda.",
  },
  authConsentVersionMismatch: {
    es: "El documento de autorización se actualizó. Recarga la página e intenta de nuevo.",
    en: "The authorization document was updated. Reload the page and try again.",
    de: "Das Autorisierungsdokument wurde aktualisiert. Laden Sie die Seite neu und versuchen Sie es erneut.",
    fr: "Le document d'autorisation a été mis à jour. Actualisez la page et réessayez.",
    it: "Il documento autorizzativo è stato aggiornato. Ricarica la pagina e riprova.",
  },
  authConsentNationalIdConflict: {
    es: "Ese documento de identidad ya está asociado a otro perfil. Usa otro valor o contacta soporte.",
    en: "That identity document is already linked to another profile. Use a different value or contact support.",
    de: "Dieses Ausweisdokument ist bereits mit einem anderen Profil verknüpft. Verwenden Sie einen anderen Wert oder wenden Sie sich an den Support.",
    fr: "Cette pièce d'identité est déjà liée à un autre profil. Utilisez une valeur différente ou contactez le support.",
    it: "Quel documento di identità è già collegato ad un altro profilo. Utilizza un valore diverso o contatta l'assistenza.",
  },
  authConsentValidation: {
    es: "Revisa la autorización y consentimiento e intenta de nuevo.",
    en: "Review the authorization and consent and try again.",
    de: "",
    fr: "Vérifiez l'autorisation et le consentement et réessayez.",
    it: "Rivedi l'autorizzazione e il consenso e riprova.",
  },
  identityTypeRequired: {
    es: "Seleccioná el tipo de documento de identidad e intentá de nuevo.",
    en: "Select the identity document type and try again.",
    de: "Wählen Sie den Typ des Ausweisdokuments aus und versuchen Sie es erneut.",
    fr: "Sélectionnez le type de pièce d'identité et réessayez.",
    it: "Seleziona il tipo di documento di identità e riprova.",
  },
  identityNumberRequired: {
    es: "Ingresá el número de documento de identidad e intentá de nuevo.",
    en: "Enter the identity document number and try again.",
    de: "Geben Sie die Nummer des Ausweisdokuments ein und versuchen Sie es erneut.",
    fr: "Saisissez le numéro de la pièce d'identité et réessayez.",
    it: "Inserisci il numero del documento di identità e riprova.",
  },
  identityTypeInvalid: {
    es: "El tipo de documento no es válido. Elegí otra opción del listado.",
    en: "The document type is not valid. Choose another option from the list.",
    de: "Der Dokumenttyp ist ungültig. Wählen Sie eine andere Option aus der Liste.",
    fr: "Le type de document n'est pas valide. Choisissez une autre option dans la liste.",
    it: "Il tipo di documento non è valido. Scegli un'altra opzione dall'elenco.",
  },
  identityTypeInconsistent: {
    es: "El tipo de documento no es consistente. Revisá el formulario.",
    en: "The document type is inconsistent. Review the form.",
    de: "Der Dokumenttyp ist inkonsistent. Überprüfen Sie das Formular.",
    fr: "Le type de document est incohérent. Examinez le formulaire.",
    it: "Il tipo di documento non è coerente. Esamina il modulo.",
  },
  emailMustMatch: {
    es: "El correo ingresado debe coincidir con tu cuenta de candidato.",
    en: "The email entered must match your candidate account.",
    de: "Die eingegebene E-Mail-Adresse muss mit Ihrem Kandidatenkonto übereinstimmen.",
    fr: "L'email saisi doit correspondre à votre compte candidat.",
    it: "L'e-mail inserita deve corrispondere al tuo account candidato.",
  },
  vacancyUnavailable: {
    es: "La vacante ya no está disponible.",
    en: "This vacancy is no longer available.",
    de: "Diese Stelle ist nicht mehr verfügbar.",
    fr: "Ce poste n'est plus disponible.",
    it: "Questo posto vacante non è più disponibile.",
  },
  tooManyAttempts: {
    es: "Demasiados intentos. Intenta de nuevo más tarde.",
    en: "Too many attempts. Try again later.",
    de: "Zu viele Versuche. Versuchen Sie es später noch einmal.",
    fr: "Trop de tentatives. Réessayez plus tard.",
    it: "Troppi tentativi. Riprova più tardi.",
  },
  cvProcessFailed: {
    es: "No pudimos procesar el CV para esta vacante. Verifica el archivo e intenta nuevamente.",
    en: "We could not process the resume for this vacancy. Check the file and try again.",
    de: "Der Lebenslauf für diese Stelle konnte nicht bearbeitet werden. Überprüfen Sie die Datei und versuchen Sie es erneut.",
    fr: "Nous n'avons pas pu traiter le CV pour ce poste vacant. Vérifiez le fichier et réessayez.",
    it: "Non è stato possibile elaborare il curriculum per questo posto vacante. Controlla il file e riprova.",
  },
  cvTooLargeNoSize: {
    es: "Limite para CVs de Candidatos 35 Mb",
    en: "Limit for candidate CVs 35 Mb",
    de: "Beschränkung für Kandidaten-Lebensläufe auf 35 MB",
    fr: "Limite de CV des candidats 35 Mo",
    it: "Limite CV candidati 35 Mb",
  },
  cvTypeMismatch: {
    es: "El archivo no coincide con el tipo declarado o no es un PDF válido.",
    en: "The file does not match the declared type or is not a valid PDF.",
    de: "Die Datei entspricht nicht dem deklarierten Typ oder ist keine gültige PDF-Datei.",
    fr: "Le fichier ne correspond pas au type déclaré ou n'est pas un PDF valide.",
    it: "Il file non corrisponde al tipo dichiarato o non è un PDF valido.",
  },
  unsupportedFormat: {
    es: "Formato de archivo no soportado. Revisa el formulario e intenta nuevamente.",
    en: "Unsupported file format. Review the form and try again.",
    de: "Nicht unterstütztes Dateiformat. Überprüfen Sie das Formular und versuchen Sie es erneut.",
    fr: "Format de fichier non pris en charge. Consultez le formulaire et réessayez.",
    it: "Formato file non supportato. Controlla il modulo e riprova.",
  },
  unexpected: {
    es: "Ocurrió un error inesperado. Intenta de nuevo.",
    en: "An unexpected error occurred. Try again.",
    de: "Es ist ein unerwarteter Fehler aufgetreten. Versuchen Sie es erneut.",
    fr: "Une erreur inattendue s'est produite. Essayer à nouveau.",
    it: "Si è verificato un errore imprevisto. Riprova.",
  },
} as const

function applyMessage(
  key: keyof typeof APPLY_MESSAGES,
  locale?: string | null
): string {
  return APPLY_MESSAGES[key][applyCopyLocale(locale)]
}

/** True cuando el API rechaza por postulación duplicada (no otros 409 de consent). */
export function isAlreadyAppliedConflict(
  status: number,
  body: unknown
): boolean {
  if (status !== 409) return false
  const record = getRecord(body)
  const code =
    record && typeof record.code === "string" ? record.code.trim() : ""
  if (code === ALREADY_APPLIED_CODE) return true
  const fromApi = getApiMessage(record)
  if (fromApi && /already applied/i.test(fromApi)) return true
  if (typeof body === "string" && /already applied/i.test(body)) return true
  return false
}

/** True cuando el backend exige reaceptar / enviar AuthConsent. */
export function isAuthConsentRequiredError(
  status: number,
  body: unknown
): boolean {
  const record = getRecord(body)
  const code =
    record && typeof record.code === "string" ? record.code.trim() : ""
  if (code === AUTH_CONSENT_REQUIRED_CODE) return true
  if (status !== 400) return false
  const fieldMap = parsePublicApplyFieldErrors(body)
  return Boolean(
    fieldMap.AuthConsent ?? fieldMap.authConsent ?? fieldMap["authConsent"]
  )
}

export function getPublicApplyErrorMessage(
  status: number,
  body: unknown,
  sizeBytes?: number,
  locale?: string | null
): string {
  const record = getRecord(body)
  const code =
    record && typeof record.code === "string" ? record.code.trim() : ""
  const fromApi = getBodyTextMessage(body)

  if (code === AUTH_CONSENT_REQUIRED_CODE || isAuthConsentRequiredError(status, body)) {
    return fromApi ?? applyMessage("authConsentRequired", locale)
  }
  if (code === "AUTH_CONSENT_VERSION_MISMATCH") {
    return fromApi ?? applyMessage("authConsentVersionMismatch", locale)
  }
  if (code === "AUTH_CONSENT_NATIONAL_ID_CONFLICT") {
    return fromApi ?? applyMessage("authConsentNationalIdConflict", locale)
  }
  if (code === "AUTH_CONSENT_VALIDATION") {
    return fromApi ?? applyMessage("authConsentValidation", locale)
  }

  if (isAlreadyAppliedConflict(status, body)) {
    return applyMessage("alreadyApplied", locale)
  }

  const identityError = mapIdentityDocumentApplyError(fromApi, locale)
  if (identityError) {
    return applyCopyLocale(locale) === "en" && fromApi ? fromApi : identityError
  }

  if (status === 403) {
    return fromApi ?? applyMessage("emailMustMatch", locale)
  }
  if (status === 404) return fromApi ?? applyMessage("vacancyUnavailable", locale)
  if (status === 429) {
    return fromApi ?? applyMessage("tooManyAttempts", locale)
  }
  if (status === 422) {
    return fromApi ?? applyMessage("cvProcessFailed", locale)
  }
  if (status === 413) {
    return (
      fromApi ??
      (typeof sizeBytes === "number"
        ? formatCvTooLargeMessage(sizeBytes, locale)
        : applyMessage("cvTooLargeNoSize", locale))
    )
  }
  if (status === 415) {
    return fromApi ?? applyMessage("cvTypeMismatch", locale)
  }
  if (status === 400) {
    return fromApi ?? applyMessage("unsupportedFormat", locale)
  }
  return fromApi ?? applyMessage("unexpected", locale)
}

export function isValidEmailFormat(email: string): boolean {
  const t = email.trim()
  if (!t) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)
}

export function isAllowedCvFile(file: File): boolean {
  const name = (file.name ?? "").toLowerCase()
  if (name.endsWith(".pdf")) return true
  if (file.type === MIME_PDF) return true
  return false
}

/** True si el archivo no supera el límite de tamaño del portal público. */
export function isCvFileWithinSizeLimit(
  file: File,
  maxBytes = PUBLIC_CV_MAX_BYTES
): boolean {
  return Number.isFinite(file.size) && file.size <= maxBytes
}

export function buildPublicApplyFormData(
  vacancyId: string,
  values: PublicVacancyApplyValues,
  outputLanguage: CvOutputLanguage
): FormData {
  const fd = new FormData()
  const candidate: CandidatePersonalAppliancePayload = {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    email: values.email.trim(),
    phoneNumber: sanitizePhoneDigits(values.phone ?? ""),
    linkedinUrl: values.linkedinUrl?.trim() ?? "",
    websiteUrl: values.websiteUrl?.trim() ?? "",
    source: values.source?.trim() ?? "",
    notes: values.notes?.trim() ?? "",
  }

  if (values.documentTypeId?.trim()) {
    candidate.documentTypeId = values.documentTypeId.trim()
  }

  if (values.nationalId?.trim()) {
    candidate.nationalId = values.nationalId.trim()
  }

  if (
    values.minSalary != null &&
    Number.isFinite(values.minSalary) &&
    values.minSalary >= 0
  ) {
    candidate.minSalary = values.minSalary
  }

  fd.append("vacancyId", vacancyId.trim())
  fd.append("cvFile", values.cvFile)
  fd.append("candidate", JSON.stringify(candidate))
  if (values.authConsent) {
    fd.append("authConsent", JSON.stringify(values.authConsent))
  }
  fd.append(CV_OUTPUT_LANGUAGE_FIELD, outputLanguage)
  return fd
}

export async function submitPublicVacancyApplication(
  vacancyId: string,
  values: PublicVacancyApplyValues,
  outputLanguage: CvOutputLanguage
): Promise<PublicVacancyApplySuccess> {
  const data = await apiClient.postFormData(
    "/api/candidate/personal-appliance",
    buildPublicApplyFormData(vacancyId, values, outputLanguage)
  )
  const record = getRecord(data)
  const applicationId =
    typeof record?.applicationId === "string" ? record.applicationId.trim() : ""
  return {
    message:
      getBodyTextMessage(data) ?? "Application pipeline executed successfully.",
    applicationId: applicationId || null,
  }
}
