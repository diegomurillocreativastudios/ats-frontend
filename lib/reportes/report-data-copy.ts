import { pickLocaleCopy, type LocaleCopy } from "@/lib/platform-locale-format"

const HEADER_COPY: Record<string, LocaleCopy> = {
  "Cliente": { es: "Cliente", en: "Client", de: "Kunde", fr: "Client", it: "Cliente" },
  "Vacante": { es: "Vacante", en: "Vacancy", de: "Stellenangebot", fr: "Vacance", it: "Posto vacante" },
  "Estatus": { es: "Estatus", en: "Status", de: "Status", fr: "Statut", it: "Status" },
  "Apertura": { es: "Apertura", en: "Opened", de: "Geöffnet", fr: "Ouvert", it: "Aperto" },
  "Cierre": { es: "Cierre", en: "Closed", de: "Geschlossen", fr: "Fermé", it: "Chiuso" },
  "Candidatos": { es: "Candidatos", en: "Candidates", de: "Kandidaten", fr: "Candidats", it: "Candidati" },
  "En entrevista": { es: "En entrevista", en: "In interview", de: "Im Interview", fr: "En entretien", it: "Nell'intervista" },
  "Finalistas": { es: "Finalistas", en: "Finalists", de: "Finalisten", fr: "Finalistes", it: "Finalisti" },
  "Contratados": { es: "Contratados", en: "Hired", de: "Eingestellt", fr: "Embauchés", it: "Assunti" },
  "Días promedio para cierre": { es: "Días promedio para cierre", en: "Average days to fill", de: "Durchschnittliche Tage zum Füllen", fr: "Jours moyens à remplir", it: "Giorni medi da riempire" },
  "% Avance": { es: "% Avance", en: "% Progress", de: "% Fortschritt", fr: "% Progrès", it: "% Progresso" },
  "Score IA prom.": { es: "Score IA prom.", en: "Avg. AI score", de: "Durchschn. KI-Score", fr: "Moy. Score IA", it: "Media Punteggio dell'IA" },
  "Con análisis IA": { es: "Con análisis IA", en: "With AI analysis", de: "Mit KI-Analyse", fr: "Avec l'analyse de l'IA", it: "Con l'analisi dell'intelligenza artificiale" },
  "Candidato": { es: "Candidato", en: "Candidate", de: "Kandidat", fr: "Candidat", it: "Candidato" },
  "Etapa actual": { es: "Etapa actual", en: "Current stage", de: "Aktuelle Phase", fr: "Étape actuelle", it: "Fase attuale" },
  "Estado": { es: "Estado", en: "Status", de: "Status", fr: "Statut", it: "Status" },
  "Días en etapa": { es: "Días en etapa", en: "Days in stage", de: "Tage in der Phase", fr: "Jours dans l'étape", it: "Giorni nella fase" },
  "Último movimiento": { es: "Último movimiento", en: "Last move", de: "Letzte Bewegung", fr: "Dernier mouvement", it: "Ultimo movimento" },
  "Evaluación": { es: "Evaluación", en: "Evaluation", de: "Auswertung", fr: "Évaluation", it: "Valutazione" },
  "Resultado": { es: "Resultado", en: "Result", de: "Ergebnis", fr: "Résultat", it: "Risultato" },
  "Evaluado": { es: "Evaluado", en: "Evaluated", de: "Bewertet", fr: "Évalué", it: "Valutato" },
  "Evaluador": { es: "Evaluador", en: "Evaluator", de: "Bewerter", fr: "Évaluateur", it: "Valutatore" },
  "Fuente": { es: "Fuente", en: "Source", de: "Quelle", fr: "Source", it: "Fonte" },
  "Entrevistados": { es: "Entrevistados", en: "Interviewed", de: "Interviewt", fr: "Interviewé", it: "Intervistato" },
  "% Conversión": { es: "% Conversión", en: "% Conversion", de: "% Konvertierung", fr: "% de conversion", it: "% di conversione" },
  "Primera contratación": { es: "Primera contratación", en: "First hire", de: "Erste Einstellung", fr: "Première embauche", it: "Prima assunzione" },
  "TTF (días)": { es: "TTF (días)", en: "TTF (days)", de: "TTF (Tage)", fr: "TTF (jours)", it: "TTF (giorni)" },
  "TTH (días)": { es: "TTH (días)", en: "TTH (days)", de: "TTH (Tage)", fr: "TTH (jours)", it: "TTH (giorni)" },
  "Días abierta": { es: "Días abierta", en: "Days open", de: "Tage geöffnet", fr: "Jours d'ouverture", it: "Giornate aperte" },
  "SLA roto": { es: "SLA roto", en: "SLA breached", de: "SLA-Verstoß", fr: "SLA violé", it: "Lo SLA è stato violato" },
  "Etapa": { es: "Etapa", en: "Stage", de: "Phase", fr: "Étape", it: "Fase" },
  "Pretensión (USD)": { es: "Pretensión (USD)", en: "Expectation (USD)", de: "Erwartung (USD)", fr: "Attente (USD)", it: "Aspettativa (USD)" },
  "Rango mín. (USD)": { es: "Rango mín. (USD)", en: "Min. range (USD)", de: "Min. Spanne (USD)", fr: "Min. fourchette (USD)", it: "minimo intervallo (USD)" },
  "Rango máx. (USD)": { es: "Rango máx. (USD)", en: "Max. range (USD)", de: "Max. Spanne (USD)", fr: "Max. fourchette (USD)", it: "Massimo. intervallo (USD)" },
  "En rango": { es: "En rango", en: "In range", de: "Im Bereich", fr: "Dans la fourchette", it: "Nell'intervallo" },
  "Brecha (USD)": { es: "Brecha (USD)", en: "Gap (USD)", de: "Lücke (USD)", fr: "Écart (USD)", it: "Divario (USD)" },
  "Aplicado": { es: "Aplicado", en: "Applied", de: "Angewandt", fr: "Appliqué", it: "Applicato" },
  "Reclutador": { es: "Reclutador", en: "Recruiter", de: "Personalvermittler", fr: "Recruteur", it: "Reclutatore" },
  "Correo": { es: "Correo", en: "Email", de: "E-Mail", fr: "E-mail", it: "E-mail" },
  "Rol": { es: "Rol", en: "Role", de: "Rolle", fr: "Rôle", it: "Ruolo" },
  "Admin / Reclutador": { es: "Admin / Reclutador", en: "Admin / Recruiter", de: "Administrator / Personalvermittler", fr: "Administrateur / Recruteur", it: "Amministratore/reclutatore" },
  "Aplicaciones": { es: "Aplicaciones", en: "Applications", de: "Anwendungen", fr: "Applications", it: "Applicazioni" },
  "Vacantes abiertas": { es: "Vacantes abiertas", en: "Open vacancies", de: "Offene Stellen", fr: "Postes vacants", it: "Posti vacanti aperti" },
  "Entrevistas prog.": { es: "Entrevistas prog.", en: "Interviews scheduled", de: "Vorstellungsgespräche geplant", fr: "Entretiens programmés", it: "Colloqui in programma" },
  "Entrevistas compl.": { es: "Entrevistas compl.", en: "Interviews completed", de: "Interviews abgeschlossen", fr: "Entretiens terminés", it: "Interviste completate" },
  "Mov. de etapa": { es: "Mov. de etapa", en: "Stage moves", de: "Phasenwechsel", fr: "Changements d'étape", it: "Cambi di fase" },
  "Contrataciones": { es: "Contrataciones", en: "Hires", de: "Einstellungen", fr: "Embauches", it: "Assunzioni" },
  "TTH prom. (días)": { es: "TTH prom. (días)", en: "Avg. TTH (days)", de: "Durchschn. TTH (Tage)", fr: "Moy. TTH (jours)", it: "Media TTH (giorni)" },
  "Score IA": { es: "Score IA", en: "AI score", de: "KI-Score", fr: "Score IA", it: "Punteggio dell'IA" },
  "Nivel": { es: "Nivel", en: "Level", de: "Ebene", fr: "Niveau", it: "Livello" },
  "Analizado": { es: "Analizado", en: "Analyzed", de: "Analysiert", fr: "Analysé", it: "Analizzato" },
}

const EMPTY_COPY: Record<string, LocaleCopy> = {
  "No hay vacantes que coincidan con los filtros seleccionados.":
    { es: "No hay vacantes que coincidan con los filtros seleccionados.", en: "No vacancies match the selected filters.", de: "Keine offenen Stellen entsprechen den ausgewählten Filtern.", fr: "Aucun poste vacant ne correspond aux filtres sélectionnés.", it: "Nessun posto vacante corrisponde ai filtri selezionati." },
  "No hay candidatos que coincidan con los filtros seleccionados.":
    { es: "No hay candidatos que coincidan con los filtros seleccionados.", en: "No candidates match the selected filters.", de: "Keine Kandidaten entsprechen den ausgewählten Filtern.", fr: "Aucun candidat ne correspond aux filtres sélectionnés.", it: "Nessun candidato corrisponde ai filtri selezionati." },
  "No hay evaluaciones técnicas para los filtros seleccionados.":
    { es: "No hay evaluaciones técnicas para los filtros seleccionados.", en: "No technical evaluations match the selected filters.", de: "Keine technischen Bewertungen passen zu den ausgewählten Filtern.", fr: "Aucune évaluation technique ne correspond aux filtres sélectionnés.", it: "Nessuna valutazione tecnica corrisponde ai filtri selezionati." },
  "No hay datos de fuentes para el rango seleccionado.":
    { es: "No hay datos de fuentes para el rango seleccionado.", en: "No source data for the selected range.", de: "Keine Quelldaten für den ausgewählten Bereich.", fr: "Aucune donnée source pour la plage sélectionnée.", it: "Nessun dato di origine per l'intervallo selezionato." },
  "No hay datos de time-to-hire para los filtros seleccionados.":
    { es: "No hay datos de time-to-hire para los filtros seleccionados.", en: "No time-to-hire data for the selected filters.", de: "Für die ausgewählten Filter liegen keine Time-to-Hire-Daten vor.", fr: "Aucune donnée sur les délais d'embauche pour les filtres sélectionnés.", it: "Nessun dato sul tempo di assunzione per i filtri selezionati." },
  "No hay aplicaciones con pretensión salarial para los filtros seleccionados.":
    { es: "No hay aplicaciones con pretensión salarial para los filtros seleccionados.", en: "No applications with salary expectations match the selected filters.", de: "Keine Bewerbung mit Gehaltsvorstellung entspricht den ausgewählten Filtern.", fr: "Aucune candidature avec des attentes salariales ne correspond aux filtres sélectionnés.", it: "Nessuna candidatura con aspettative salariali corrisponde ai filtri selezionati." },
  "No hay reclutadores que coincidan con los filtros seleccionados.":
    { es: "No hay reclutadores que coincidan con los filtros seleccionados.", en: "No recruiters match the selected filters.", de: "Kein Personalvermittler entspricht den ausgewählten Filtern.", fr: "Aucun recruteur ne correspond aux filtres sélectionnés.", it: "Nessun reclutatore corrisponde ai filtri selezionati." },
  "No hay scores preliminares para los filtros seleccionados.":
    { es: "No hay scores preliminares para los filtros seleccionados.", en: "No preliminary scores match the selected filters.", de: "Keine vorläufigen Ergebnisse entsprechen den ausgewählten Filtern.", fr: "Aucun score préliminaire ne correspond aux filtres sélectionnés.", it: "Nessun punteggio preliminare corrisponde ai filtri selezionati." },
  "El endpoint no devolvió filas para los filtros aplicados.":
    { es: "El endpoint no devolvió filas para los filtros aplicados.", en: "The endpoint returned no rows for the applied filters.", de: "Der Endpunkt hat keine Zeilen für die angewendeten Filter zurückgegeben.", fr: "Le point de terminaison n’a renvoyé aucune ligne pour les filtres appliqués.", it: "L'endpoint non ha restituito righe per i filtri applicati." },
}

export function translateReportHeader(header: string, locale?: string | null): string {
  const labels = HEADER_COPY[header]
  return labels ? pickLocaleCopy(locale, labels) : header
}

export function translateReportEmptyMessage(
  message: string,
  locale?: string | null,
): string {
  const labels = EMPTY_COPY[message]
  return labels ? pickLocaleCopy(locale, labels) : message
}

export function recruiterRoleLabel(
  isAdmin: boolean,
  isRecruiter: boolean,
  locale?: string | null,
): string {
  if (isAdmin && isRecruiter) {
    return pickLocaleCopy(locale, { es: "Admin / Reclutador", en: "Admin / Recruiter", de: "Administrator / Personalvermittler", fr: "Administrateur / Recruteur", it: "Amministratore/reclutatore" })
  }
  if (isAdmin) return "Admin"
  if (isRecruiter) return pickLocaleCopy(locale, { es: "Reclutador", en: "Recruiter", de: "Personalvermittler", fr: "Recruteur", it: "Reclutatore" })
  return "—"
}
