import { DEFAULT_AUTH_REDIRECT } from "@/lib/auth/internal-path"

export const SERVICE_UNAVAILABLE_PATH = "/auth/servicio-no-disponible"

/** Layouts always recover into portal selection, never the current URL. */
export const SESSION_RECOVER_PATH = `/api/auth/recover-session?next=${encodeURIComponent(DEFAULT_AUTH_REDIRECT)}`
