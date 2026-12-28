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

const MESSAGES: Record<AuthMessageKey, { es: string; en: string }> = {
  loginFailed: {
    es: "Correo o contraseña incorrectos.",
    en: "Incorrect email or password.",
  },
  loginGeneric: {
    es: "Error al iniciar sesión. Intenta de nuevo.",
    en: "Could not sign in. Try again.",
  },
  loginMissingFields: {
    es: "Email y contraseña son requeridos",
    en: "Email and password are required",
  },
  emailRequired: {
    es: "El correo electrónico es requerido",
    en: "Email is required",
  },
  emailInvalid: {
    es: "Correo electrónico inválido",
    en: "Invalid email",
  },
  passwordRequired: {
    es: "La contraseña es requerida",
    en: "Password is required",
  },
  otpRequestUniform: {
    es: "Si el correo es válido, te enviamos un código.",
    en: "If the email is valid, we sent a code.",
  },
  otpInvalidCode: {
    es: "El código no es válido o venció.",
    en: "The code is invalid or has expired.",
  },
  otpCheckOk: {
    es: "El código es válido.",
    en: "The code is valid.",
  },
  otpGenericError: {
    es: "No se pudo completar el registro. Revisá los datos e intentá de nuevo.",
    en: "Could not complete registration. Check the details and try again.",
  },
  otpRequestError: {
    es: "No se pudo procesar la solicitud. Intenta de nuevo.",
    en: "Could not process the request. Try again.",
  },
  forgotUniform: {
    es: "Si existe una cuenta con ese correo, te enviamos un enlace para restablecer la contraseña.",
    en: "If an account exists for that email, we sent a link to reset the password.",
  },
  forgotGeneric: {
    es: "No se pudo procesar la solicitud. Intenta de nuevo.",
    en: "Could not process the request. Try again.",
  },
  resetGeneric: {
    es: "No se pudo restablecer la contraseña. Intenta de nuevo.",
    en: "Could not reset the password. Try again.",
  },
  resetTokenRequired: {
    es: "Se requiere un token de recuperación válido.",
    en: "A valid recovery token is required.",
  },
  resetNotConfigured: {
    es: "El servicio de restablecimiento no está configurado. Definí NEXT_PUBLIC_API_URL o API_URL.",
    en: "The reset service is not configured. Set NEXT_PUBLIC_API_URL or API_URL.",
  },
  serviceNotConfigured: {
    es: "El servicio no está configurado. Definí NEXT_PUBLIC_API_URL o API_URL (backend en red accesible desde Next.js).",
    en: "The service is not configured. Set NEXT_PUBLIC_API_URL or API_URL (backend reachable from Next.js).",
  },
  unauthorized: {
    es: "No autorizado",
    en: "Unauthorized",
  },
  serviceUnavailable: {
    es: "Servicio no disponible",
    en: "Service unavailable",
  },
  profileSaveFailed: {
    es: "No se pudo guardar el perfil.",
    en: "Could not save the profile.",
  },
  profileNameRequired: {
    es: "El nombre es obligatorio.",
    en: "Name is required.",
  },
  photoRequired: {
    es: "La foto es obligatoria.",
    en: "A photo is required.",
  },
  photoLoadFailed: {
    es: "No se pudo cargar la foto.",
    en: "Could not load the photo.",
  },
  photoUpdateFailed: {
    es: "No se pudo actualizar la foto.",
    en: "Could not update the photo.",
  },
  photoDeleteFailed: {
    es: "No se pudo eliminar la foto.",
    en: "Could not delete the photo.",
  },
  ssoCodeRequired: {
    es: "Código de inicio de sesión requerido",
    en: "Sign-in code is required",
  },
  ssoFailed: {
    es: "No pudimos completar el inicio de sesión con LinkedIn",
    en: "We could not complete LinkedIn sign-in",
  },
  uploadGrantMissingUrl: {
    es: "No se puede enviar este archivo porque la URL pública del API no está configurada.",
    en: "This file cannot be sent because the public API URL is not configured.",
  },
}

function normalizeLocale(locale?: string | null): "es" | "en" {
  return locale?.toLowerCase().startsWith("en") ? "en" : "es"
}

/** Auth copy for the BFF. Uniform messages never reveal whether an account exists. */
export function authMessage(key: AuthMessageKey, locale?: string | null): string {
  return MESSAGES[key][normalizeLocale(locale)]
}

export async function resolveAuthLocale(): Promise<"es" | "en"> {
  const { resolvePlatformLocale } = await import("@/lib/resolve-platform-locale")
  return normalizeLocale(await resolvePlatformLocale())
}
