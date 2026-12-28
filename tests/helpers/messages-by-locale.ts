import type { Locale } from "@/i18n/routing"
import deMessages from "@/messages/de.json"
import enMessages from "@/messages/en.json"
import esMessages from "@/messages/es.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"

export const messagesByLocale: Record<Locale, Record<string, unknown>> = {
  es: esMessages,
  en: enMessages,
  de: deMessages,
  fr: frMessages,
  it: itMessages,
}
