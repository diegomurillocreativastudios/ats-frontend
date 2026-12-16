"use client"

import { useFormatter, useTranslations } from "next-intl"

import {
  invitationBadgeDate,
  invitationBadgeKind,
  invitationFailureReasonKey,
  type InvitationBadgeKind,
  type InvitationDelivery,
} from "@/lib/pruebas/invitation-delivery"

/**
 * T2850 CA-10: badge de entrega junto al estado de la asignación. El texto siempre lleva la
 * etiqueta (no depende del color); el tooltip resume fechas y motivo.
 */

const STYLES: Record<InvitationBadgeKind, string> = {
  sent: "border-border bg-muted text-foreground",
  opened: "border-emerald-200 bg-emerald-50 text-emerald-800",
  link_copied: "border-sky-200 bg-sky-50 text-sky-800",
  failed: "border-red-200 bg-red-50 text-red-800",
  skipped: "border-orange-300 bg-orange-50 text-orange-900",
}

function parse(iso: string | null): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export function InvitationDeliveryBadge({
  invitation,
  showReason = true,
  className = "",
}: {
  /** `null`/`undefined` (nunca se envió o backend viejo): no se muestra nada. */
  invitation: InvitationDelivery | null | undefined
  /** Muestra el motivo traducido debajo del badge si falló u se omitió (CA-7). */
  showReason?: boolean
  className?: string
}) {
  const t = useTranslations("PruebasPortal.invitationDelivery")
  const format = useFormatter()
  if (!invitation) return null

  const kind = invitationBadgeKind(invitation)
  const date = parse(invitationBadgeDate(invitation, kind))
  const label = t(`status.${kind}`)
  const text = date ? `${label} · ${format.relativeTime(date, new Date())}` : label

  const reasonKey =
    invitation.deliveryStatus === "sent" ? null : invitationFailureReasonKey(invitation.failureReason)
  const reason = reasonKey ? t(`reasons.${reasonKey}`) : null

  const full = (iso: string | null) => {
    const d = parse(iso)
    return d ? format.dateTime(d, { dateStyle: "medium", timeStyle: "short" }) : null
  }
  const lines = [
    [t("tooltip.sent"), full(invitation.lastSentAtUtc)],
    [t("tooltip.linkIssued"), full(invitation.lastLinkIssuedAtUtc)],
    [t("tooltip.opened"), full(invitation.openedAtUtc)],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
  if (reason) lines.push(`${t("tooltip.reason")}: ${reason}`)
  if (invitation.remindersSent > 0) {
    lines.push(t("tooltip.reminders", { count: invitation.remindersSent }))
  }
  if (kind === "opened") lines.push(t("tooltip.openedHint"))

  return (
    <span className={`inline-flex min-w-0 flex-col gap-0.5 ${className}`}>
      <span
        data-testid="invitation-delivery-badge"
        data-kind={kind}
        title={lines.join("\n")}
        className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium ${STYLES[kind]}`}
      >
        {text}
      </span>
      {showReason && reason && (kind === "failed" || kind === "skipped") ? (
        <span data-testid="invitation-delivery-reason" className="font-sans text-xs text-muted-foreground">
          {reason}
        </span>
      ) : null}
    </span>
  )
}
