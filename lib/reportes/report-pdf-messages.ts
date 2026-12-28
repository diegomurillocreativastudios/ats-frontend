function english(locale?: string | null): boolean {
  return Boolean(locale?.toLowerCase().startsWith("en"))
}

export const reportPdfMessages = {
  unauthorized(locale?: string | null) {
    return english(locale) ? "Unauthorized" : "No autorizado"
  },
  pipelineMissing(reportKey: string, locale?: string | null) {
    return english(locale)
      ? `Report without a PDF schema pipeline: ${reportKey}`
      : `Reporte sin pipeline PDF schema: ${reportKey}`
  },
  invalidBody(locale?: string | null) {
    return english(locale)
      ? "Invalid body for generating the report PDF."
      : "Body inválido para generar el PDF del reporte."
  },
  serviceNotConfigured(locale?: string | null) {
    return english(locale)
      ? "The service is not configured. Set NEXT_PUBLIC_API_URL, API_URL or BACKEND_URL."
      : "El servicio no está configurado. Definí NEXT_PUBLIC_API_URL, API_URL o BACKEND_URL."
  },
  noRows(locale?: string | null) {
    return english(locale)
      ? "There are no rows to generate the PDF. Apply filters that return results."
      : "No hay filas para generar el PDF. Aplicá filtros con resultados."
  },
  tooManyRows(max: number, locale?: string | null) {
    return english(locale)
      ? `The PDF cannot include more than ${max} rows. Narrow the result with filters.`
      : `El PDF no puede incluir más de ${max} filas. Reducí el resultado con filtros.`
  },
  templateMissing(locale?: string | null) {
    return english(locale)
      ? "No valid report template was found to generate the PDF."
      : "No se encontró una plantilla de reporte válida para generar el PDF."
  },
  invalidTemplateJson(locale?: string | null) {
    return english(locale)
      ? "The report template is not valid JSON"
      : "La plantilla del reporte no es un JSON válido"
  },
  generateFailed(locale?: string | null) {
    return english(locale)
      ? "Could not generate the report PDF"
      : "Error al generar el PDF del reporte"
  },
  noRowsReceived(locale?: string | null) {
    return english(locale)
      ? "No rows were received to generate the report PDF."
      : "No se recibieron filas para generar el PDF del reporte."
  },
  pdfKitFailed(locale?: string | null) {
    return english(locale)
      ? "Could not generate the report PDF with PDFKit."
      : "No se pudo generar el PDF del reporte con PDFKit."
  },
  vacancyProgressNoRows(locale?: string | null) {
    return english(locale)
      ? "No rows or summary were received to generate the report PDF."
      : "No se recibieron filas ni resumen para generar el PDF del reporte."
  },
  vacancyProgressPdfKitFailed(locale?: string | null) {
    return english(locale)
      ? "Could not generate the report PDF with PDFKit v2."
      : "No se pudo generar el PDF del reporte con PDFKit v2."
  },
}
