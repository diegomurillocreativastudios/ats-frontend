import { pickLocaleCopy } from "@/lib/platform-locale-format"

export const reportPdfMessages = {
  unauthorized(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No autorizado", en: "Unauthorized", de: "Nicht autorisiert", fr: "Non autorisé", it: "Non autorizzato" })
  },
  pipelineMissing(reportKey: string, locale?: string | null) {
    return pickLocaleCopy(locale, {
      es: `Reporte sin pipeline PDF schema: ${reportKey}`,
      en: `Report without a PDF schema pipeline: ${reportKey}`,
      de: `Bericht ohne PDF-Schema-Pipeline: ${reportKey}`,
      fr: `Rapport sans pipeline de schéma PDF : ${reportKey}`,
      it: `Report senza pipeline dello schema PDF: ${reportKey}`,
    })
  },
  invalidBody(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "Body inválido para generar el PDF del reporte.", en: "Invalid body for generating the report PDF.", de: "Ungültiger Text zum Generieren der Berichts-PDF.", fr: "Corps non valide pour générer le rapport PDF.", it: "Corpo non valido per generare il PDF del report." })
  },
  serviceNotConfigured(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "El servicio no está configurado. Definí NEXT_PUBLIC_API_URL, API_URL o BACKEND_URL.", en: "The service is not configured. Set NEXT_PUBLIC_API_URL, API_URL or BACKEND_URL.", de: "Der Dienst ist nicht konfiguriert. Legen Sie NEXT_PUBLIC_API_URL, API_URL oder BACKEND_URL fest.", fr: "Le service n'est pas configuré. Définissez NEXT_PUBLIC_API_URL, API_URL ou BACKEND_URL.", it: "Il servizio non è configurato. Imposta NEXT_PUBLIC_API_URL, API_URL o BACKEND_URL." })
  },
  noRows(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No hay filas para generar el PDF. Aplicá filtros con resultados.", en: "There are no rows to generate the PDF. Apply filters that return results.", de: "Es sind keine Zeilen zum Generieren der PDF-Datei vorhanden. Wenden Sie Filter an, die Ergebnisse liefern.", fr: "Il n'y a aucune ligne pour générer le PDF. Appliquez des filtres qui renvoient des résultats.", it: "Non ci sono righe per generare il PDF. Applica filtri che restituiscono risultati." })
  },
  tooManyRows(max: number, locale?: string | null) {
    return pickLocaleCopy(locale, {
      es: `El PDF no puede incluir más de ${max} filas. Reducí el resultado con filtros.`,
      en: `The PDF cannot include more than ${max} rows. Narrow the result with filters.`,
      de: `Das PDF darf höchstens ${max} Zeilen enthalten. Schränken Sie das Ergebnis mit Filtern ein.`,
      fr: `Le PDF ne peut pas inclure plus de ${max} lignes. Affinez le résultat avec des filtres.`,
      it: `Il PDF non può includere più di ${max} righe. Riduci il risultato con i filtri.`,
    })
  },
  templateMissing(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No se encontró una plantilla de reporte válida para generar el PDF.", en: "No valid report template was found to generate the PDF.", de: "Es wurde keine gültige Berichtsvorlage zum Generieren der PDF-Datei gefunden.", fr: "Aucun modèle de rapport valide n'a été trouvé pour générer le PDF.", it: "Non è stato trovato alcun modello di report valido per generare il PDF." })
  },
  invalidTemplateJson(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "La plantilla del reporte no es un JSON válido", en: "The report template is not valid JSON", de: "Die Berichtsvorlage ist kein gültiges JSON", fr: "Le modèle de rapport n'est pas un JSON valide", it: "Il modello di report non è un JSON valido" })
  },
  generateFailed(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "Error al generar el PDF del reporte", en: "Could not generate the report PDF", de: "Das Berichts-PDF konnte nicht generiert werden", fr: "Impossible de générer le rapport PDF", it: "Impossibile generare il PDF del report" })
  },
  noRowsReceived(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No se recibieron filas para generar el PDF del reporte.", en: "No rows were received to generate the report PDF.", de: "Es wurden keine Zeilen zum Generieren der Berichts-PDF empfangen.", fr: "Aucune ligne n'a été reçue pour générer le rapport PDF.", it: "Non è stata ricevuta alcuna riga per generare il PDF del report." })
  },
  pdfKitFailed(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No se pudo generar el PDF del reporte con PDFKit.", en: "Could not generate the report PDF with PDFKit.", de: "Das Berichts-PDF konnte mit PDFKit nicht generiert werden.", fr: "Impossible de générer le rapport PDF avec PDFKit.", it: "Impossibile generare il PDF del report con PDFKit." })
  },
  vacancyProgressNoRows(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No se recibieron filas ni resumen para generar el PDF del reporte.", en: "No rows or summary were received to generate the report PDF.", de: "Zum Generieren der Berichts-PDF wurden keine Zeilen oder Zusammenfassungen empfangen.", fr: "Aucune ligne ni aucun résumé n'ont été reçus pour générer le rapport PDF.", it: "Non sono state ricevute righe o riepiloghi per generare il PDF del report." })
  },
  vacancyProgressPdfKitFailed(locale?: string | null) {
    return pickLocaleCopy(locale, { es: "No se pudo generar el PDF del reporte con PDFKit v2.", en: "Could not generate the report PDF with PDFKit v2.", de: "Das Berichts-PDF konnte mit PDFKit v2 nicht generiert werden.", fr: "Impossible de générer le rapport PDF avec PDFKit v2.", it: "Impossibile generare il PDF del report con PDFKit v2." })
  },
}
