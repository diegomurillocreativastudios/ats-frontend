import { dateLocaleTag, pickLocaleCopy, type LocaleCopy } from "@/lib/platform-locale-format"

const VACANCY_STATUS_LABELS: Record<string, LocaleCopy> = {
  open: { es: "Abierta", en: "Open", de: "Offen", fr: "Ouverte", it: "Aperta" },
  closed: { es: "Cerrada", en: "Closed", de: "Geschlossen", fr: "Fermé", it: "Chiuso" },
  draft: { es: "Borrador", en: "Draft", de: "Entwurf", fr: "Brouillon", it: "Bozza" },
  paused: { es: "Pausada", en: "Paused", de: "Angehalten", fr: "En pause", it: "In pausa" },
}

const SOURCE_LABELS: Record<string, LocaleCopy> = {
  recruiter: { es: "Reclutador", en: "Recruiter", de: "Personalvermittler", fr: "Recruteur", it: "Reclutatore" },
  personal: { es: "Personal", en: "Personal", de: "Persönlich", fr: "Personnel", it: "Personale" },
  linkedin: { es: "LinkedIn", en: "LinkedIn", de: "LinkedIn", fr: "LinkedIn", it: "LinkedIn" },
  referral: { es: "Referido", en: "Referral", de: "Empfehlung", fr: "Recommandation", it: "Segnalazione" },
  referido: { es: "Referido", en: "Referral", de: "Empfehlung", fr: "Recommandation", it: "Segnalazione" },
  jobboard: { es: "Bolsa de empleo", en: "Job board", de: "Jobbörse", fr: "Site d'emploi", it: "Portale di lavoro" },
  website: { es: "Página web", en: "Website", de: "Webseite", fr: "Site web", it: "Sito web" },
  web: { es: "Página web", en: "Website", de: "Webseite", fr: "Site web", it: "Sito web" },
  internal: { es: "Base interna", en: "Internal", de: "Intern", fr: "Interne", it: "Interno" },
  interna: { es: "Base interna", en: "Internal", de: "Intern", fr: "Interne", it: "Interno" },
  social: { es: "Redes sociales", en: "Social media", de: "Soziale Medien", fr: "Réseaux sociaux", it: "Social media" },
  agency: { es: "Agencia externa", en: "External agency", de: "Externe Agentur", fr: "Agence externe", it: "Agenzia esterna" },
  manual: { es: "Carga manual", en: "Manual upload", de: "Manueller Upload", fr: "Téléchargement manuel", it: "Caricamento manuale" },
  other: { es: "Otra", en: "Other", de: "Andere", fr: "Autre", it: "Altro" },
}

function pickLabel(
  labels: LocaleCopy,
  locale?: string | null,
): string {
  return pickLocaleCopy(locale, labels)
}

export function formatReportDate(
  value: string | null | undefined,
  locale?: string | null,
): string {
  if (value == null || String(value).trim() === "") return "—"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Intl.DateTimeFormat(dateLocaleTag(locale, "es"), {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d)
}

export function formatReportDateOnly(
  value: string | null | undefined,
  locale?: string | null,
): string {
  if (value == null || String(value).trim() === "") return "—"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Intl.DateTimeFormat(dateLocaleTag(locale, "es"), {
    dateStyle: "medium",
  }).format(d)
}

export function formatVacancyStatusSlug(
  slug: string | null | undefined,
  locale?: string | null,
): string {
  if (slug == null || String(slug).trim() === "") return "—"
  const key = String(slug).toLowerCase().trim()
  const labels = VACANCY_STATUS_LABELS[key]
  return labels ? pickLabel(labels, locale) : slug
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null || Number.isNaN(Number(value))) return "—"
  return `${Number(value).toFixed(1)}%`
}

export function formatRecruitmentSourceLabel(
  row: { sourceKey?: string; applicationSource?: string; sourceLabel?: string; label?: string },
  locale?: string | null,
): string {
  const explicit = row.sourceLabel ?? row.label
  if (explicit != null && String(explicit).trim() !== "") return String(explicit).trim()
  const key = String(row.sourceKey ?? row.applicationSource ?? "")
    .toLowerCase()
    .trim()
  if (key && SOURCE_LABELS[key]) return pickLabel(SOURCE_LABELS[key], locale)
  return key ? key : "—"
}

export function defaultMonthDateRange(): { dateFrom: string; dateTo: string } {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), 1)
  const toLocalIsoDate = (d: Date) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${y}-${m}-${day}`
  }
  return { dateFrom: toLocalIsoDate(start), dateTo: toLocalIsoDate(end) }
}
