/**
 * Fechas de restricciones en dd/mm/aaaa (formato de la spec, igual en todos los idiomas del FE).
 */

const pad = (n: number) => String(n).padStart(2, "0")

/** `2027-03-31` → `31/03/2027`, sin pasar por zona horaria (es una fecha de calendario). */
export function formatRestrictionDate(value: string | null | undefined): string {
  if (!value) return ""
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (!match) return ""
  return `${match[3]}/${match[2]}/${match[1]}`
}

/** Instante ISO → fecha local dd/mm/aaaa. */
export function formatRestrictionInstant(value: string | null | undefined): string {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Instante ISO → `dd/mm/aaaa hh:mm` local. */
export function formatRestrictionInstantWithTime(value: string | null | undefined): string {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return `${formatRestrictionInstant(value)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Hoy en calendario local, `aaaa-mm-dd`. */
export function todayIsoDate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Clases compartidas de las píldoras de restricción (mismo tamaño que la de Contratado). */
export const RESTRICTION_PILL_BASE =
  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-[11px] font-medium leading-4 whitespace-nowrap"
export const RESTRICTION_PILL_LABEL = `${RESTRICTION_PILL_BASE} border-amber-300 bg-amber-50 text-amber-900`
export const RESTRICTION_PILL_HIDE = `${RESTRICTION_PILL_BASE} border-rose-300 bg-rose-50 text-rose-800`
export const RESTRICTION_PILL_NEUTRAL = `${RESTRICTION_PILL_BASE} border-border bg-muted text-foreground`
