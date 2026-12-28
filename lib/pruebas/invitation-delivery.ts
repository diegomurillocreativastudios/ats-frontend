/**
 * T2850: bloque `invitation` de entrega que manda el backend en `assessment-options` y en el
 * seguimiento de Portal Pruebas. Es aditivo: un backend viejo no lo manda y la UI no muestra nada.
 */

export type InvitationDeliveryStatus = "sent" | "failed" | "skipped"

export type InvitationFailureReason =
  | "provider_error"
  | "template_missing"
  | "config_missing"
  | "email_missing"
  | "notifications_disabled"

export interface InvitationDelivery {
  deliveryStatus: InvitationDeliveryStatus
  /** Código fijo; nunca el mensaje del proveedor. `null` si es `sent`. */
  failureReason: string | null
  lastSentAtUtc: string | null
  lastLinkIssuedAtUtc: string | null
  openedAtUtc: string | null
  remindersSent: number
}

/** Lo que muestra el badge: el estado de entrega más útil para RRHH. */
export type InvitationBadgeKind = "sent" | "opened" | "link_copied" | "failed" | "skipped"

/** Idiomas del correo de invitación (CA-2). */
export const INVITATION_LANGUAGES = ["es", "en", "de", "fr", "it"] as const
export type InvitationLanguage = (typeof INVITATION_LANGUAGES)[number]
export const DEFAULT_INVITATION_LANGUAGE: InvitationLanguage = "es"

export const KNOWN_INVITATION_FAILURE_REASONS: ReadonlySet<string> = new Set<InvitationFailureReason>([
  "provider_error",
  "template_missing",
  "config_missing",
  "email_missing",
  "notifications_disabled",
])

const STATUSES = new Set<string>(["sent", "failed", "skipped"])

function rec(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function str(r: Record<string, unknown>, ...keys: string[]): string | null {
  for (const k of keys) {
    const v = r[k]
    if (typeof v === "string" && v.trim() !== "") return v.trim()
  }
  return null
}

/** `null` si no viene, o si el estado no es uno conocido. */
export function normalizeInvitationDelivery(raw: unknown): InvitationDelivery | null {
  const r = rec(raw)
  if (!r) return null
  const status = str(r, "deliveryStatus", "DeliveryStatus")?.toLowerCase()
  if (!status || !STATUSES.has(status)) return null
  const reminders = r.remindersSent ?? r.RemindersSent
  return {
    deliveryStatus: status as InvitationDeliveryStatus,
    failureReason: str(r, "failureReason", "FailureReason"),
    lastSentAtUtc: str(r, "lastSentAtUtc", "LastSentAtUtc"),
    lastLinkIssuedAtUtc: str(r, "lastLinkIssuedAtUtc", "LastLinkIssuedAtUtc"),
    openedAtUtc: str(r, "openedAtUtc", "OpenedAtUtc"),
    remindersSent: typeof reminders === "number" && Number.isFinite(reminders) ? reminders : 0,
  }
}

function ms(iso: string | null): number | null {
  if (!iso) return null
  const v = Date.parse(iso)
  return Number.isFinite(v) ? v : null
}

/**
 * CA-10. Orden: abierta (el enlace llegó) → enlace copiado (enlace emitido después del último
 * correo, o sin correo) → no se pudo enviar / omitido → enviada.
 */
export function invitationBadgeKind(inv: InvitationDelivery): InvitationBadgeKind {
  if (ms(inv.openedAtUtc) != null) return "opened"
  const issued = ms(inv.lastLinkIssuedAtUtc)
  const sent = ms(inv.lastSentAtUtc)
  // Sin fecha de envío, el enlace del intento fallido u omitido no cuenta como copiado.
  const copied =
    issued != null && (sent != null ? issued > sent : inv.deliveryStatus === "sent")
  if (copied) return "link_copied"
  if (inv.deliveryStatus === "failed") return "failed"
  if (inv.deliveryStatus === "skipped") return "skipped"
  return "sent"
}

/** Fecha que acompaña al badge ("hace 2 h"). */
export function invitationBadgeDate(inv: InvitationDelivery, kind: InvitationBadgeKind): string | null {
  if (kind === "opened") return inv.openedAtUtc
  if (kind === "link_copied") return inv.lastLinkIssuedAtUtc
  return inv.lastSentAtUtc ?? inv.lastLinkIssuedAtUtc
}

export function invitationFailureReasonKey(reason: string | null): string | null {
  if (!reason) return null
  return KNOWN_INVITATION_FAILURE_REASONS.has(reason) ? reason : "unknown"
}
