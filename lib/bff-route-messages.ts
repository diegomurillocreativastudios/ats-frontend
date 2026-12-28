import { normalizePlatformLocale, type LocaleCopy, type PlatformLocale } from "@/lib/platform-locale-format"
export type BffRouteMessageKey =
  | "unauthorized"
  | "invalidParams"
  | "invalidCandidateId"
  | "invalidRoute"
  | "serviceNotConfigured"
  | "serviceUnreachable"
  | "bodyTooLarge"
  | "noFileUploaded"
  | "documentsGetFailed"
  | "documentsPostFailed"
  | "documentsUploadInvalidResponse"
  | "documentDownloadFailed"
  | "documentDownloadError"
  | "documentDeleteFailed"
  | "documentDeleteError"
  | "profileVersionFailed"
  | "profileVersionInvalid"
  | "adaptedCvFailed"
  | "invalidCountryCode"
  | "notFound"
  | "statesCatalogFailed"
  | "technicalSheetProfileFailed"
  | "technicalSheetFailed"
  | "pdfGenerateFailed"
  | "csrfCrossSite"
  | "csrfOrigin"
  | "csrfToken"
  | "refreshMissingToken"
  | "serviceUnavailable"
  | "sessionExpired"
  | "missingToken"
  | "refreshFailed"

const MESSAGES: Record<BffRouteMessageKey, LocaleCopy> = {
  unauthorized: { es: "No autorizado", en: "Unauthorized", de: "Nicht autorisiert", fr: "Non autorisé", it: "Non autorizzato" },
  invalidParams: { es: "Parámetros inválidos", en: "Invalid parameters", de: "Ungültige Parameter", fr: "Paramètres invalides", it: "Parametri non validi" },
  invalidCandidateId: { es: "Id de candidato inválido", en: "Invalid candidate id", de: "Ungültige Kandidaten-ID", fr: "Identifiant de candidat invalide", it: "ID candidato non valido" },
  invalidRoute: { es: "Ruta inválida", en: "Invalid route", de: "Ungültige Route", fr: "Itinéraire invalide", it: "Itinerario non valido" },
  serviceNotConfigured: { es: "El servicio no está configurado. Definí NEXT_PUBLIC_API_URL, API_URL o BACKEND_URL.", en: "The service is not configured. Set NEXT_PUBLIC_API_URL, API_URL, or BACKEND_URL.", de: "Der Dienst ist nicht konfiguriert. Legen Sie NEXT_PUBLIC_API_URL, API_URL oder BACKEND_URL fest.", fr: "Le service n'est pas configuré. Définissez NEXT_PUBLIC_API_URL, API_URL ou BACKEND_URL.", it: "Il servizio non è configurato. Imposta NEXT_PUBLIC_API_URL, API_URL o BACKEND_URL." },
  serviceUnreachable: { es: "No se pudo contactar al servicio", en: "Could not reach the service", de: "Der Dienst konnte nicht erreicht werden", fr: "Impossible d'accéder au service", it: "Impossibile raggiungere il servizio" },
  bodyTooLarge: { es: "El cuerpo de la solicitud supera el límite permitido", en: "The request body exceeds the allowed limit", de: "Der Anfragetext überschreitet den zulässigen Grenzwert", fr: "Le corps de la requête dépasse la limite autorisée", it: "Il corpo della richiesta supera il limite consentito" },
  noFileUploaded: { es: "No file uploaded.", en: "No file uploaded.", de: "Keine Datei hochgeladen.", fr: "Aucun fichier téléchargé.", it: "Nessun file caricato." },
  documentsGetFailed: { es: "No se pudieron obtener los documentos del candidato", en: "Could not load the candidate documents", de: "Die Bewerberdokumente konnten nicht geladen werden", fr: "Impossible de charger les documents du candidat", it: "Impossibile caricare i documenti del candidato" },
  documentsPostFailed: { es: "No se pudo subir el documento del candidato", en: "Could not upload the candidate document", de: "Das Kandidatendokument konnte nicht hochgeladen werden", fr: "Impossible de télécharger le document de candidature", it: "Impossibile caricare il documento del candidato" },
  documentsUploadInvalidResponse: { es: "Respuesta inválida al subir el documento del candidato", en: "Invalid response while uploading the candidate document", de: "Ungültige Antwort beim Hochladen des Kandidatendokuments", fr: "Réponse invalide lors du téléchargement du document de candidature", it: "Risposta non valida durante il caricamento del documento del candidato" },
  documentDownloadFailed: { es: "No se pudo descargar el documento", en: "Could not download the document", de: "Das Dokument konnte nicht heruntergeladen werden", fr: "Impossible de télécharger le document", it: "Impossibile scaricare il documento" },
  documentDownloadError: { es: "Error al descargar el documento", en: "Error downloading the document", de: "Fehler beim Herunterladen des Dokuments", fr: "Erreur lors du téléchargement du document", it: "Errore durante il download del documento" },
  documentDeleteFailed: { es: "No se pudo eliminar el documento del candidato", en: "Could not delete the candidate document", de: "Das Kandidatendokument konnte nicht gelöscht werden", fr: "Impossible de supprimer le document du candidat", it: "Impossibile eliminare il documento candidato" },
  documentDeleteError: { es: "Error al eliminar el documento del candidato", en: "Error deleting the candidate document", de: "Fehler beim Löschen des Kandidatendokuments", fr: "Erreur lors de la suppression du document candidat", it: "Errore durante l'eliminazione del documento candidato" },
  profileVersionFailed: { es: "No se pudo obtener la versión del perfil", en: "Could not load the profile version", de: "Die Profilversion konnte nicht geladen werden", fr: "Impossible de charger la version du profil", it: "Impossibile caricare la versione del profilo" },
  profileVersionInvalid: { es: "La versión del perfil no es válida", en: "The profile version is not valid", de: "Die Profilversion ist ungültig", fr: "La version du profil n'est pas valide", it: "La versione del profilo non è valida" },
  adaptedCvFailed: { es: "Error al generar el CV adaptado", en: "Error generating the adapted resume", de: "Fehler beim Generieren des angepassten Lebenslaufs", fr: "Erreur lors de la génération du CV adapté", it: "Errore nella generazione del curriculum adattato" },
  invalidCountryCode: { es: "Código de país inválido", en: "Invalid country code", de: "Ungültiger Ländercode", fr: "Code de pays invalide", it: "Codice paese non valido" },
  notFound: { es: "No encontrado", en: "Not found", de: "Nicht gefunden", fr: "Pas trouvé", it: "Non trovato" },
  statesCatalogFailed: { es: "No se pudo leer el catálogo de estados", en: "Could not read the states catalog", de: "Der Staatenkatalog konnte nicht gelesen werden", fr: "Impossible de lire le catalogue des états", it: "Impossibile leggere il catalogo degli stati" },
  technicalSheetProfileFailed: { es: "No se pudo obtener el perfil del candidato", en: "Could not load the candidate profile", de: "Das Kandidatenprofil konnte nicht geladen werden", fr: "Impossible de charger le profil du candidat", it: "Impossibile caricare il profilo del candidato" },
  technicalSheetFailed: { es: "No se pudo obtener la ficha técnica", en: "Could not load the technical sheet", de: "Das technische Datenblatt konnte nicht geladen werden", fr: "Impossible de charger la fiche technique", it: "Impossibile caricare la scheda tecnica" },
  pdfGenerateFailed: { es: "Error al generar el PDF", en: "Error generating the PDF", de: "Fehler beim Generieren der PDF", fr: "Erreur lors de la génération du PDF", it: "Errore durante la generazione del PDF" },
  csrfCrossSite: { es: "Solicitud cruzada no permitida", en: "Cross-site request is not allowed", de: "Eine standortübergreifende Anfrage ist nicht zulässig", fr: "Les requêtes intersites ne sont pas autorisées", it: "La richiesta intersito non è consentita" },
  csrfOrigin: { es: "Origen no permitido", en: "Origin is not allowed", de: "Herkunft ist nicht erlaubt", fr: "L'origine n'est pas autorisée", it: "L'origine non è consentita" },
  csrfToken: { es: "Token CSRF inválido o ausente", en: "CSRF token is invalid or missing", de: "Das CSRF-Token ist ungültig oder fehlt", fr: "Le jeton CSRF n'est pas valide ou est manquant", it: "Il token CSRF non è valido o manca" },
  refreshMissingToken: { es: "No hay refresh token", en: "Refresh token is missing", de: "Aktualisierungstoken fehlt", fr: "Le jeton d'actualisation est manquant", it: "Manca il token di aggiornamento" },
  serviceUnavailable: { es: "Servicio no disponible", en: "Service unavailable", de: "Dienst nicht verfügbar", fr: "Service non disponible", it: "Servizio non disponibile" },
  sessionExpired: { es: "Sesión expirada", en: "Session expired", de: "Sitzung abgelaufen", fr: "Session expirée", it: "Sessione scaduta" },
  missingToken: { es: "La respuesta del servidor no incluye token", en: "The server response does not include a token", de: "Die Serverantwort enthält kein Token", fr: "La réponse du serveur n'inclut pas de jeton", it: "La risposta del server non include un token" },
  refreshFailed: { es: "Error al renovar sesión", en: "Could not renew the session", de: "Die Sitzung konnte nicht verlängert werden", fr: "Impossible de renouveler la session", it: "Impossibile rinnovare la sessione" },
}

function copyLocale(locale?: string | null): PlatformLocale {
  return normalizePlatformLocale(locale)
}

/** Copy generado por el BFF. Si el backend manda `message`, el caller debe mostrarlo. */
export function bffRouteMessage(
  key: BffRouteMessageKey,
  locale?: string | null,
): string {
  return MESSAGES[key][copyLocale(locale)]
}

export async function resolveBffLocale(): Promise<PlatformLocale> {
  const { resolvePlatformLocale } = await import("@/lib/resolve-platform-locale")
  return copyLocale(await resolvePlatformLocale())
}
