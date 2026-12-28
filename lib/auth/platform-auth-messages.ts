import { normalizePlatformLocale, type LocaleCopy, type PlatformLocale } from "@/lib/platform-locale-format"
export type AuthMessageKey =
  | "loginFailed"
  | "loginGeneric"
  | "loginMissingFields"
  | "emailRequired"
  | "emailInvalid"
  | "passwordRequired"
  | "otpRequestUniform"
  | "otpInvalidCode"
  | "otpCheckOk"
  | "otpGenericError"
  | "otpRequestError"
  | "forgotUniform"
  | "forgotGeneric"
  | "resetGeneric"
  | "resetTokenRequired"
  | "resetNotConfigured"
  | "serviceNotConfigured"
  | "unauthorized"
  | "serviceUnavailable"
  | "profileSaveFailed"
  | "profileNameRequired"
  | "photoRequired"
  | "photoLoadFailed"
  | "photoUpdateFailed"
  | "photoDeleteFailed"
  | "ssoCodeRequired"
  | "ssoFailed"
  | "uploadGrantMissingUrl"

const MESSAGES: Record<AuthMessageKey, LocaleCopy> = {
  loginFailed: {
    es: "Correo o contraseña incorrectos.",
    en: "Incorrect email or password.",
    de: "Falsche E-Mail-Adresse oder falsches Passwort.",
    fr: "Email ou mot de passe incorrect.",
    it: "E-mail o password errati.",
  },
  loginGeneric: {
    es: "Error al iniciar sesión. Intenta de nuevo.",
    en: "Could not sign in. Try again.",
    de: "Anmeldung fehlgeschlagen. Versuchen Sie es erneut.",
    fr: "Impossible de se connecter. Réessayez.",
    it: "Impossibile accedere. Riprova.",
  },
  loginMissingFields: {
    es: "Email y contraseña son requeridos",
    en: "Email and password are required",
    de: "E-Mail und Passwort sind erforderlich",
    fr: "L'e-mail et le mot de passe sont requis",
    it: "Sono richiesti email e password",
  },
  emailRequired: {
    es: "El correo electrónico es requerido",
    en: "Email is required",
    de: "E-Mail ist erforderlich",
    fr: "L'e-mail est requis",
    it: "L'e-mail è obbligatoria",
  },
  emailInvalid: {
    es: "Correo electrónico inválido",
    en: "Invalid email",
    de: "Ungültige E-Mail",
    fr: "E-mail invalide",
    it: "E-mail non valida",
  },
  passwordRequired: {
    es: "La contraseña es requerida",
    en: "Password is required",
    de: "Passwort ist erforderlich",
    fr: "Le mot de passe est requis",
    it: "È richiesta la password",
  },
  otpRequestUniform: {
    es: "Si el correo es válido, te enviamos un código.",
    en: "If the email is valid, we sent a code.",
    de: "Wenn die E-Mail gültig ist, haben wir einen Code gesendet.",
    fr: "Si l'email est valide, nous avons envoyé un code.",
    it: "Se l'e-mail è valida, abbiamo inviato un codice.",
  },
  otpInvalidCode: {
    es: "El código no es válido o venció.",
    en: "The code is invalid or has expired.",
    de: "Der Code ist ungültig oder abgelaufen.",
    fr: "Le code n'est pas valide ou a expiré.",
    it: "Il codice non è valido o è scaduto.",
  },
  otpCheckOk: {
    es: "El código es válido.",
    en: "The code is valid.",
    de: "Der Code ist gültig.",
    fr: "Le code est valide.",
    it: "Il codice è valido.",
  },
  otpGenericError: {
    es: "No se pudo completar el registro. Revisá los datos e intentá de nuevo.",
    en: "Could not complete registration. Check the details and try again.",
    de: "Die Registrierung konnte nicht abgeschlossen werden. Überprüfen Sie die Details und versuchen Sie es erneut.",
    fr: "Impossible de finaliser l'inscription. Vérifiez les détails et réessayez.",
    it: "Impossibile completare la registrazione. Controlla i dettagli e riprova.",
  },
  otpRequestError: {
    es: "No se pudo procesar la solicitud. Intenta de nuevo.",
    en: "Could not process the request. Try again.",
    de: "Die Anfrage konnte nicht bearbeitet werden. Versuchen Sie es erneut.",
    fr: "Impossible de traiter la demande. Essayer à nouveau.",
    it: "Impossibile elaborare la richiesta. Riprova.",
  },
  forgotUniform: {
    es: "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña.",
    en: "If an account exists for that email, we sent a link to reset the password.",
    de: "Wenn für diese E-Mail ein Konto vorhanden ist, haben wir einen Link zum Zurücksetzen des Passworts gesendet.",
    fr: "Si un compte existe pour cet e-mail, nous avons envoyé un lien pour réinitialiser le mot de passe.",
    it: "Se esiste un account per quell'e-mail, abbiamo inviato un collegamento per reimpostare la password.",
  },
  forgotGeneric: {
    es: "No se pudo procesar la solicitud. Intenta de nuevo.",
    en: "Could not process the request. Try again.",
    de: "Die Anfrage konnte nicht bearbeitet werden. Versuchen Sie es erneut.",
    fr: "Impossible de traiter la demande. Essayer à nouveau.",
    it: "Impossibile elaborare la richiesta. Riprova.",
  },
  resetGeneric: {
    es: "No se pudo restablecer la contraseña. Intenta de nuevo.",
    en: "Could not reset the password. Try again.",
    de: "Das Passwort konnte nicht zurückgesetzt werden. Versuchen Sie es erneut.",
    fr: "Impossible de réinitialiser le mot de passe. Essayer à nouveau.",
    it: "Impossibile reimpostare la password. Riprova.",
  },
  resetTokenRequired: {
    es: "Se requiere un token de recuperación válido.",
    en: "A valid recovery token is required.",
    de: "Ein gültiges Wiederherstellungstoken ist erforderlich.",
    fr: "Un jeton de récupération valide est requis.",
    it: "È richiesto un token di ripristino valido.",
  },
  resetNotConfigured: {
    es: "El servicio de restablecimiento no está configurado. Definí NEXT_PUBLIC_API_URL o API_URL.",
    en: "The reset service is not configured. Set NEXT_PUBLIC_API_URL or API_URL.",
    de: "Der Reset-Dienst ist nicht konfiguriert. Legen Sie NEXT_PUBLIC_API_URL oder API_URL fest.",
    fr: "Le service de réinitialisation n'est pas configuré. Définissez NEXT_PUBLIC_API_URL ou API_URL.",
    it: "Il servizio di ripristino non è configurato. Imposta NEXT_PUBLIC_API_URL o API_URL.",
  },
  serviceNotConfigured: {
    es: "El servicio no está configurado. Definí NEXT_PUBLIC_API_URL o API_URL (backend en red accesible desde Next.js).",
    en: "The service is not configured. Set NEXT_PUBLIC_API_URL or API_URL (backend reachable from Next.js).",
    de: "Der Dienst ist nicht konfiguriert. Legen Sie NEXT_PUBLIC_API_URL oder API_URL fest (Backend erreichbar über Next.js).",
    fr: "Le service n'est pas configuré. Définissez NEXT_PUBLIC_API_URL ou API_URL (backend accessible depuis Next.js).",
    it: "Il servizio non è configurato. Imposta NEXT_PUBLIC_API_URL o API_URL (backend raggiungibile da Next.js).",
  },
  unauthorized: {
    es: "No autorizado",
    en: "Unauthorized",
    de: "Nicht autorisiert",
    fr: "Non autorisé",
    it: "Non autorizzato",
  },
  serviceUnavailable: {
    es: "Servicio no disponible",
    en: "Service unavailable",
    de: "Dienst nicht verfügbar",
    fr: "Service non disponible",
    it: "Servizio non disponibile",
  },
  profileSaveFailed: {
    es: "No se pudo guardar el perfil.",
    en: "Could not save the profile.",
    de: "Das Profil konnte nicht gespeichert werden.",
    fr: "Impossible d'enregistrer le profil.",
    it: "Impossibile salvare il profilo.",
  },
  profileNameRequired: {
    es: "El nombre es obligatorio.",
    en: "Name is required.",
    de: "Name ist erforderlich.",
    fr: "Le nom est requis.",
    it: "Il nome è obbligatorio.",
  },
  photoRequired: {
    es: "La foto es obligatoria.",
    en: "A photo is required.",
    de: "Ein Foto ist erforderlich.",
    fr: "Une photo est requise.",
    it: "È richiesta una foto.",
  },
  photoLoadFailed: {
    es: "No se pudo cargar la foto.",
    en: "Could not load the photo.",
    de: "Das Foto konnte nicht geladen werden.",
    fr: "Impossible de charger la photo.",
    it: "Impossibile caricare la foto.",
  },
  photoUpdateFailed: {
    es: "No se pudo actualizar la foto.",
    en: "Could not update the photo.",
    de: "Das Foto konnte nicht aktualisiert werden.",
    fr: "Impossible de mettre à jour la photo.",
    it: "Impossibile aggiornare la foto.",
  },
  photoDeleteFailed: {
    es: "No se pudo eliminar la foto.",
    en: "Could not delete the photo.",
    de: "Das Foto konnte nicht gelöscht werden.",
    fr: "Impossible de supprimer la photo.",
    it: "Impossibile eliminare la foto.",
  },
  ssoCodeRequired: {
    es: "Código de inicio de sesión requerido",
    en: "Sign-in code is required",
    de: "Ein Anmeldecode ist erforderlich",
    fr: "Le code de connexion est requis",
    it: "È richiesto il codice di accesso",
  },
  ssoFailed: {
    es: "No pudimos completar el inicio de sesión con LinkedIn",
    en: "We could not complete LinkedIn sign-in",
    de: "Wir konnten die LinkedIn-Anmeldung nicht abschließen",
    fr: "Nous n'avons pas pu finaliser la connexion à LinkedIn",
    it: "Non è stato possibile completare l'accesso a LinkedIn",
  },
  uploadGrantMissingUrl: {
    es: "No se puede enviar este archivo porque la URL pública del API no está configurada.",
    en: "This file cannot be sent because the public API URL is not configured.",
    de: "Diese Datei kann nicht gesendet werden, da die öffentliche API-URL nicht konfiguriert ist.",
    fr: "Ce fichier ne peut pas être envoyé car l'URL de l'API publique n'est pas configurée.",
    it: "Questo file non può essere inviato perché l'URL dell'API pubblica non è configurato.",
  },
}

function normalizeLocale(locale?: string | null): PlatformLocale {
  return normalizePlatformLocale(locale)
}

/** Auth copy for the BFF. Uniform messages never reveal whether an account exists. */
export function authMessage(key: AuthMessageKey, locale?: string | null): string {
  return MESSAGES[key][normalizeLocale(locale)]
}

export async function resolveAuthLocale(): Promise<PlatformLocale> {
  const { resolvePlatformLocale } = await import("@/lib/resolve-platform-locale")
  return normalizeLocale(await resolvePlatformLocale())
}
