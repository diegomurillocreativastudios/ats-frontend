import { PORTAL_HOME_HREF } from "@/lib/portal-access"
import { withAuthFrom } from "@/lib/auth/auth-from"

/** Query param que indica al portal candidato qué postulación abrir. */
export const APPLICATION_QUERY_PARAM = "postulacion"

const PREFILL_EMAIL_STORAGE_KEY = "ats_post_apply_email"

/**
 * Habilita "Crear mi acceso" tras postular sin sesión.
 * Requiere que el backend acepte el registro por código de usuarios sin contraseña
 * (fase 1 del flujo post-aplicación); hasta entonces el código nunca llega.
 */
export function isPostApplyAccessEnabled(): boolean {
  return process.env.NEXT_PUBLIC_POST_APPLY_ACCESS?.trim().toLowerCase() === "true"
}

/** Portal candidato, abierto en la postulación si el backend devolvió su id. */
export function buildApplicationPortalHref(applicationId?: string | null): string {
  const id = applicationId?.trim()
  if (!id) return PORTAL_HOME_HREF.candidate
  return `${PORTAL_HOME_HREF.candidate}?${APPLICATION_QUERY_PARAM}=${encodeURIComponent(id)}`
}

export function buildPostApplyRegisterHref(applicationId?: string | null): string {
  return withAuthFrom("/auth/registrarse", buildApplicationPortalHref(applicationId))
}

export function buildPostApplyLoginHref(applicationId?: string | null): string {
  return withAuthFrom("/auth/iniciar-sesion", buildApplicationPortalHref(applicationId))
}

/** Guarda el correo para el registro. Nunca viaja en la URL; muere con la pestaña. */
export function savePostApplyEmail(email: string): void {
  try {
    window.sessionStorage.setItem(PREFILL_EMAIL_STORAGE_KEY, email.trim())
  } catch {
    // Sin storage disponible la persona solo tiene que escribir su correo.
  }
}

export function readPostApplyEmail(): string {
  try {
    return window.sessionStorage.getItem(PREFILL_EMAIL_STORAGE_KEY) ?? ""
  } catch {
    return ""
  }
}

export function clearPostApplyEmail(): void {
  try {
    window.sessionStorage.removeItem(PREFILL_EMAIL_STORAGE_KEY)
  } catch {
    // Nada que limpiar.
  }
}
