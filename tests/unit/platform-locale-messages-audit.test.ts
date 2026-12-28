import { describe, expect, it } from "vitest"

import de from "@/messages/de.json"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import fr from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

const ALLOWLIST = new Set([
  "ApplicantTree",
  "ApplicanTree",
  "IPIP",
  "GDPR",
  "PDF",
  "ID",
  "OK",
  "Email",
  "Email *",
  "Hybrid",
  "—",
  // Tokens and cognates that stay identical in more than one shipped locale.
  "(cont.)",
  "1 persona",
  "<label>Dimensions</label> <value>{list}</value>",
  "<label>Questions</label> <value>{count}</value>",
  "ATS checklist",
  "Action",
  "Administration",
  "Agenda",
  "Agenda {dateKey}",
  "Ago",
  "Alto",
  "Apr",
  "Applied",
  "Aug",
  "Calendario",
  "Campo",
  "Candidato",
  "Candidato ({id}…)",
  "Candidato {name}",
  "Client",
  "Cliente",
  "Cloud/DevOps",
  "Code",
  "Con cautela",
  "Conclusion",
  "Configuration",
  "Contact",
  "Coreano",
  "Correct",
  "Costo",
  "Criterio",
  "Date",
  "Description",
  "Detail",
  "Deutsch",
  "Dic",
  "Dimension",
  "Dimension: {dimension}",
  "Direct",
  "Disponible",
  "Document",
  "Documento",
  "Documents",
  "Dom",
  "El Salvador",
  "English",
  "Error",
  "Feb",
  "File",
  "Fin",
  "Final",
  "Firma",
  "Format",
  "Format:",
  "Formato",
  "Formato:",
  "Foto",
  "Français",
  "Frontend",
  "Global",
  "Google Calendar",
  "Google Meet",
  "Hash",
  "Hired",
  "Importance",
  "Importance (1-10)",
  "Incompatible",
  "Incorrect",
  "Informativo",
  "Initial",
  "Institution",
  "Instructions",
  "Int",
  "Interview",
  "Introduction",
  "Italiano",
  "Jan",
  "Jul",
  "Jun",
  "Junior",
  "Justification",
  "Legal",
  "Likert",
  "Link",
  "Link {index}",
  "LinkedIn",
  "Links",
  "Logo",
  "Lun",
  "Manual",
  "Mar",
  "Match",
  "Maximum",
  "May",
  "Meet",
  "Mid",
  "Minimum {min} min.",
  "Minutes",
  "Motivo",
  "Name",
  "No",
  "Notification",
  "Nov",
  "Oct",
  "Offer",
  "Offline",
  "Option {index}",
  "Original",
  "Pagination",
  "Password",
  "Periodo",
  "Peso",
  "Peso {weight}",
  "Photo",
  "Points",
  "Position",
  "Privacy",
  "Provisional",
  "Psi",
  "Psy",
  "Qualification",
  "Question",
  "Question {order}",
  "Questionnaire",
  "Questions",
  "Ref: {digest}",
  "Rejected",
  "Restrictions",
  "Roles",
  "Score",
  "Score {score} / {maxScore}",
  "Screening",
  "Sections",
  "Senior",
  "Seniority",
  "Sep",
  "Signature",
  "Sistema",
  "Snapshot",
  "Social media",
  "Solo CV",
  "Source",
  "Sourced",
  "Start",
  "Status",
  "Status:",
  "Status: {status}",
  "System",
  "Terminal",
  "Tests",
  "Text",
  "Tipo",
  "Tokens",
  "Trait",
  "Type (local)",
  "Universitario",
  "Urgent",
  "Urgente",
  "Version",
  "Version {number}",
  "Version {number} · {date}",
  "Version {version}",
  "Versions",
  "alto",
  "con",
  "in {country}",
  "informativo",
  "ley-proteccion-datos-el-salvador",
  "n={count}",
  "n={n}",
  "v{number}",
  "v{version}",
  "{axis}: {value} · n={count}",
  "{code} · {count, plural, one {# version} other {# versions}}",
  "{count, plural, one {# photo} other {# photos}}",
  "{count, plural, one {# question} other {# questions}}",
  "{count, plural, one {# visible} other {# visibles}}",
  "{count, plural, one {≈ # question} other {≈ # questions}}",
  "{hours} h {minutes} min",
  "{hours}h",
  "{label}. Motivo: {reason}",
  "{minutes} min",
  "{minutes} minutes",
  "{name}, position {rank}",
  "{points} pts",
  "{title} · v{version}",
  "{title} · {count, plural, one {# question} other {# questions}}",
  "{vacancy} · {test} · v{version}",
  "~{minutes} min",
])

const PACKS = {
  es,
  en,
  de,
  fr,
  it: itMessages,
} as const

const SPANISH_MARKERS =
  /[áéíóúñ¿¡]|\b(vacante|vacantes|guardar|eliminar|sesión|contraseña|postulado|reclutador)\b/i

const ENGLISH_MARKERS =
  /\b(the|this|your|please|could not|loading|assessment|vacancy|vacancies|candidate could|try again)\b/i

function flatten(value: unknown, prefix = ""): Array<[string, string]> {
  if (typeof value === "string") return [[prefix, value]]
  if (!value || typeof value !== "object") return []
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  )
}

function isPlaceholderOnly(value: string): boolean {
  const stripped = value
    .replace(/\{\{[^{}]+\}\}/g, "")
    .replace(/\{[^{}]+\}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/[\s\W\d_]+/g, "")
  return stripped.length === 0
}

function isAllowlisted(key: string, value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || ALLOWLIST.has(trimmed)) return true
  if (key.startsWith("Auth.login.preview")) return true
  if (/^https?:\/\//i.test(trimmed)) return true
  if (/^[A-Z]{2,3}$/.test(trimmed)) return true
  if (/^[a-z]{2}(-[A-Z]{2})?$/.test(trimmed)) return true
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true
  if (isPlaceholderOnly(trimmed)) return true
  if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(trimmed)) return true
  return false
}

function visibleCopy(value: string): string {
  return value
    .replace(/\{\{[^{}]+\}\}/g, " ")
    .replace(/\{[^{}]+\}/g, " ")
    .replace(/<[^>]+>/g, " ")
}

function looksLikeSpanishCopy(value: string): boolean {
  return SPANISH_MARKERS.test(visibleCopy(value))
}

function looksLikeEnglishCopy(value: string): boolean {
  return ENGLISH_MARKERS.test(visibleCopy(value))
}

describe("platform locale message packs", () => {
  const maps = {
    es: new Map(flatten(PACKS.es)),
    en: new Map(flatten(PACKS.en)),
    de: new Map(flatten(PACKS.de)),
    fr: new Map(flatten(PACKS.fr)),
    it: new Map(flatten(PACKS.it)),
  }

  it("inglés no copia el español", () => {
    for (const [key, value] of maps.en) {
      if (isAllowlisted(key, value)) continue
      if (value !== maps.es.get(key)) continue
      expect(looksLikeSpanishCopy(value), key).toBe(false)
    }
  })

  it.each(["de", "fr", "it"] as const)(
    "%s no copia el español ni el inglés",
    (locale) => {
      for (const [key, value] of maps[locale]) {
        if (isAllowlisted(key, value)) continue
        if (locale === "fr" && value === "Prospects") continue
        if (locale === "it" && value === "Prospect") continue
        if (value === maps.es.get(key)) {
          expect(looksLikeSpanishCopy(value), `${key} copia español`).toBe(false)
        }
        if (value === maps.en.get(key)) {
          expect(looksLikeEnglishCopy(value), `${key} copia inglés`).toBe(false)
        }
      }
    },
  )
})
