import { formatAiCost, formatAiTokens } from "@/lib/ai-cost/ai-cost-format"
import { dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format" 

export const AI_COST_AUDIT_REPORT_KEY = "ai-cost-audit"

const EM_DASH = "—"

function rec(value: unknown): Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function pick(r: Record<string, unknown>, key: string): unknown {
  const pascal = key.charAt(0).toUpperCase() + key.slice(1)
  return r[key] ?? r[pascal]
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

function text(value: unknown, fallback = EM_DASH): string {
  if (value == null) return fallback
  const s = String(value).trim()
  return s === "" ? fallback : s
}

function formatDay(iso: unknown, locale?: string | null): string {
  const s = text(iso, "")
  if (!s) return EM_DASH
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return EM_DASH
  return new Intl.DateTimeFormat(dateLocaleTag(locale, "es"), {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(d)
}

/**
 * Convierte el contexto del preview `ai-cost-audit` (summary + rows por módulo)
 * en strings listos para la plantilla de esquema JSON.
 *
 * Expone `moduleGroups` (módulo con su total + `items` detalle) para la sección
 * `groupedTable`.
 */
export function buildAiCostAuditTemplateContext(
  raw: Record<string, unknown>,
  options: { generatedAt: string; logoUrl?: string; locale?: string }
): Record<string, unknown> {
  const summary = rec(pick(raw, "summary"))
  const currency = text(pick(summary, "currency"), "USD")
  const locale = options.locale
  const money = (v: unknown) => formatAiCost(num(v), currency, locale)
  const int = (v: unknown) => formatAiTokens(num(v), locale)

  const rowsRaw = pick(raw, "rows")
  const rows = Array.isArray(rowsRaw) ? rowsRaw : []

  const moduleGroups = rows.map((rowRaw) => {
    const row = rec(rowRaw)
    const itemsRaw = pick(row, "items")
    const items = Array.isArray(itemsRaw) ? itemsRaw : []
    const itemsTotal = num(pick(row, "itemsTotal"))
    const itemsShown = num(pick(row, "itemsShown")) || items.length
    const truncated = pick(row, "itemsTruncated") === true
    const hidden = Math.max(0, itemsTotal - itemsShown)

    return {
      module: text(pick(row, "module")),
      label: text(pick(row, "label")),
      totalCalls: int(pick(row, "totalCalls")),
      totalTokens: int(pick(row, "totalTokens")),
      estimatedCost: money(pick(row, "estimatedCost")),
      itemsTotal: int(itemsTotal),
      itemsShown: int(itemsShown),
      itemsTruncated: truncated,
      truncatedNote: truncated && hidden > 0
        ? pickLocaleCopy(locale, {
            es: `y ${int(hidden)} más`,
            en: `and ${int(hidden)} more`,
            de: `und ${int(hidden)} weitere`,
            fr: `et ${int(hidden)} de plus`,
            it: `e altri ${int(hidden)}`,
          })
        : "",
      items: items.map((itemRaw) => {
        const item = rec(itemRaw)
        return {
          title: text(pick(item, "title")),
          companyName: text(pick(item, "companyName")),
          actorName: text(pick(item, "actorName"), pickLocaleCopy(locale, { es: "Sistema", en: "System", de: "System", fr: "Système", it: "Sistema" })),
          firstUsedAt: formatDay(pick(item, "firstUsedAtUtc"), locale),
          totalCalls: int(pick(item, "totalCalls")),
          totalTokens: int(pick(item, "totalTokens")),
          estimatedCost: money(pick(item, "estimatedCost")),
        }
      }),
    }
  })

  const periodFrom = formatDay(pick(summary, "periodFromUtc"), locale)
  const periodTo = formatDay(pick(summary, "periodToUtc"), locale)

  return {
    summary: {
      currency,
      totalEstimatedCost: money(pick(summary, "totalEstimatedCost")),
      totalCalls: int(pick(summary, "totalCalls")),
      totalTokens: int(pick(summary, "totalTokens")),
      totalRows: int(pick(summary, "totalRows")),
    },
    totalEstimatedCost: money(pick(summary, "totalEstimatedCost")),
    totalCalls: int(pick(summary, "totalCalls")),
    totalTokens: int(pick(summary, "totalTokens")),
    totalRows: int(pick(summary, "totalRows")),
    currency,
    periodStart: periodFrom,
    periodEnd: periodTo,
    periodLabel: `${periodFrom} ${EM_DASH} ${periodTo}`,
    estimateNote: pickLocaleCopy(locale, { es: "Costo estimado a partir de la tarifa configurada; no es la factura del proveedor.", en: "Estimated cost from the configured rate; it is not the provider invoice.", de: "Geschätzte Kosten aus dem konfigurierten Tarif; Es handelt sich nicht um die Rechnung des Anbieters.", fr: "Coût estimé à partir du tarif configuré ; ce n'est pas la facture du fournisseur.", it: "Costo stimato dalla tariffa configurata; non è la fattura del fornitore." }),
    generatedAt: options.generatedAt,
    logoUrl: options.logoUrl ?? "",
    moduleGroups,
    rows: moduleGroups,
  }
}
