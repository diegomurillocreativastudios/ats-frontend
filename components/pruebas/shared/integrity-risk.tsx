"use client"

import { useTranslations } from "next-intl"

import {
  KNOWN_INTEGRITY_REASON_CODES,
  formatIntegrityDuration,
  type IntegrityLevel,
  type IntegrityReason,
  type IntegritySeverity,
  type IntegritySummary,
} from "@/lib/pruebas/integrity"

/**
 * T2799: riesgo de integridad para RRHH. Informativo: no afecta el puntaje y el candidato
 * nunca lo ve. El estado no depende solo del color: el chip lleva siempre su texto.
 */

const CHIP_STYLES: Record<IntegrityLevel, string> = {
  low: "border-border bg-muted text-foreground",
  medium: "border-orange-300 bg-orange-50 text-orange-900",
  high: "border-red-200 bg-red-50 text-red-800",
}

const DOT_STYLES: Record<IntegritySeverity, string> = {
  info: "bg-muted-foreground/50",
  medium: "bg-orange-500",
  high: "bg-red-500",
}

export function IntegrityChip({
  level,
  className = "",
}: {
  /** `null` (p. ej. seguimiento sin intento enviado): no se muestra nada. */
  level: IntegrityLevel | null | undefined
  className?: string
}) {
  const t = useTranslations("PruebasPortal.integrity")
  if (!level) return null
  return (
    <span
      data-testid="integrity-chip"
      data-level={level}
      title={t("hint")}
      className={`inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 font-sans text-xs font-medium ${CHIP_STYLES[level]} ${className}`}
    >
      {t(`level.${level}`)}
    </span>
  )
}

/** Texto del motivo por `code` (con `count` y `totalSeconds`); el `text` del back es solo respaldo. */
export function IntegrityReasonText({ reason }: { reason: IntegrityReason }) {
  const t = useTranslations("PruebasPortal.integrity")
  if (!KNOWN_INTEGRITY_REASON_CODES.has(reason.code)) return <>{reason.text || reason.code}</>
  const duration = formatIntegrityDuration(reason.totalSeconds)
  const key = reason.code === "tab_hidden" && duration ? "tab_hidden_time" : reason.code
  return <>{t(`reasons.${key}`, { count: reason.count, duration })}</>
}

/** Detalle por intento: chip arriba, motivos debajo y siempre el pie informativo. */
export function IntegrityPanel({ integrity }: { integrity: IntegritySummary }) {
  const t = useTranslations("PruebasPortal.integrity")
  return (
    <section
      aria-label={t("heading")}
      data-testid="integrity-panel"
      className="flex flex-col gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-sans text-xs font-medium text-muted-foreground">{t("heading")}</h4>
        <IntegrityChip level={integrity.level} />
      </div>
      {integrity.reasons.length === 0 ? (
        <p className="font-sans text-sm text-muted-foreground">{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {integrity.reasons.map((reason, index) => (
            <li
              key={`${reason.code}-${index}`}
              data-severity={reason.severity}
              className="flex items-start gap-2 font-sans text-sm text-foreground"
            >
              <span
                aria-hidden
                className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT_STYLES[reason.severity]}`}
              />
              <span>
                <IntegrityReasonText reason={reason} />
                <span className="sr-only"> ({t(`severity.${reason.severity}`)})</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="font-sans text-xs text-muted-foreground">{t("footer")}</p>
    </section>
  )
}
