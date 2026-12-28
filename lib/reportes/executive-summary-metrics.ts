import { collatorLocaleTag, dateLocaleTag, pickLocaleCopy } from "@/lib/platform-locale-format"
import type { ReportsRecruiterSummary } from "@/lib/api/recruiter-reports"

export function formatExecutiveInt(n: number | undefined): string {
  if (n == null || Number.isNaN(n)) return "0"
  return String(Math.round(n))
}

export function formatExecutivePercent(n: number | undefined | null): string {
  if (n == null || Number.isNaN(Number(n))) return "—"
  return `${Number(n).toFixed(1)}%`
}

export function pickExecutiveNumber(
  s: ReportsRecruiterSummary,
  ...keys: (keyof ReportsRecruiterSummary)[]
): number {
  for (const k of keys) {
    const v = s[k]
    if (typeof v === "number" && !Number.isNaN(v)) return v
  }
  return 0
}

export function pickExecutiveTopSource(s: ReportsRecruiterSummary): string | null {
  const candidates = [s.topRecruitmentSource, s.mainRecruitmentSource, s.mainSourceLabel]
  const hit = candidates.find((x) => x != null && String(x).trim() !== "")
  return hit != null ? String(hit).trim() : null
}

export function buildExecutiveInsights(
  s: ReportsRecruiterSummary,
  locale?: string | null,
): string[] {
  const totalVac = pickExecutiveNumber(s, "totalVacancies")
  const openVac = pickExecutiveNumber(s, "openVacancies")
  const closedVac = pickExecutiveNumber(s, "closedVacancies")
  const match = s.averagePreliminaryMatchScore
  const inInt = pickExecutiveNumber(s, "candidatesInInterview")
  const hired = pickExecutiveNumber(s, "candidatesHired", "hiredCount", "totalHires")
  const totalCand = pickExecutiveNumber(s, "totalCandidates")
  const totalClients = pickExecutiveNumber(s, "totalClients")
  const items: string[] = []

  if (totalVac > 0 && openVac === totalVac) {
    items.push(
      pickLocaleCopy(locale, { es: "Todas las vacantes registradas se encuentran abiertas.", en: "All registered vacancies are open.", de: "Alle registrierten Stellen sind offen.", fr: "Tous les postes vacants enregistrés sont ouverts.", it: "Tutti i posti vacanti registrati sono aperti." }),
    )
  }

  if (match != null && !Number.isNaN(match) && match >= 75) {
    items.push(
      pickLocaleCopy(locale, {
        es: `El match preliminar promedio es alto: ${formatExecutivePercent(match).replace("—", "")}.`,
        en: `The average preliminary match is high: ${formatExecutivePercent(match).replace("—", "")}.`,
        de: `Die durchschnittliche vorläufige Übereinstimmung ist hoch: ${formatExecutivePercent(match).replace("—", "")}.`,
        fr: `La correspondance préliminaire moyenne est élevée : ${formatExecutivePercent(match).replace("—", "")}.`,
        it: `La corrispondenza preliminare media è alta: ${formatExecutivePercent(match).replace("—", "")}.`,
      })
    )
  }

  if (inInt === 0 && hired === 0) {
    items.push(
      totalCand > 0
        ? pickLocaleCopy(locale, { es: "Aún no hay candidatos en entrevista ni contratados.", en: "There are no candidates in interview or hired yet.", de: "Es sind noch keine Kandidaten im Vorstellungsgespräch oder eingestellt.", fr: "Il n'y a pas encore de candidats en entretien ou embauchés.", it: "Non ci sono ancora candidati in colloquio o assunti." })
        : pickLocaleCopy(locale, { es: "No hay candidatos registrados en el periodo seleccionado.", en: "There are no candidates registered in the selected period.", de: "Im ausgewählten Zeitraum sind keine Kandidaten registriert.", fr: "Il n'y a aucun candidat inscrit dans la période sélectionnée.", it: "Non ci sono candidati registrati nel periodo selezionato." })
    )
  }

  if (items.length < 3 && totalVac > 0 && closedVac === totalVac && openVac === 0) {
    items.push(
      pickLocaleCopy(locale, { es: "Todas las vacantes del periodo están cerradas.", en: "All vacancies in the period are closed.", de: "Alle offenen Stellen in diesem Zeitraum sind geschlossen.", fr: "Tous les postes vacants pendant la période sont fermés.", it: "Tutti i posti vacanti nel periodo sono chiusi." }),
    )
  }

  if (
    items.length < 3 &&
    totalVac > 0 &&
    s.averageVacancyProgressPercent != null &&
    !Number.isNaN(s.averageVacancyProgressPercent) &&
    s.averageVacancyProgressPercent < 35
  ) {
    items.push(
      pickLocaleCopy(locale, { es: "El avance promedio de las vacantes es bajo; conviene revisar embudos y seguimiento.", en: "Average vacancy progress is low; review funnels and follow-up.", de: "Der durchschnittliche Leerstandsfortschritt ist gering; Überprüfungstrichter und Follow-up.", fr: "La progression moyenne des postes vacants est faible ; examiner les entonnoirs et le suivi.", it: "L’avanzamento medio dei posti vacanti è basso; rivedere le canalizzazioni e il follow-up." })
    )
  }

  const techDone = pickExecutiveNumber(
    s,
    "technicalEvaluationsCompleted",
    "technicalEvaluationsCount"
  )
  if (items.length < 3 && techDone > 0) {
    const rate = s.technicalEvaluationPassRate ?? s.technicalEvaluationApprovalRate
    if (typeof rate === "number" && !Number.isNaN(rate)) {
      items.push(
        pickLocaleCopy(locale, {
          es: `Hay ${formatExecutiveInt(techDone)} evaluación(es) técnica(s) completada(s); tasa de aprobación aproximada ${formatExecutivePercent(rate)}.`,
          en: `There are ${formatExecutiveInt(techDone)} completed technical evaluation(s); approximate pass rate ${formatExecutivePercent(rate)}.`,
          de: `Es gibt ${formatExecutiveInt(techDone)} abgeschlossene technische Bewertung(en); ungefähre Bestehensquote ${formatExecutivePercent(rate)}.`,
          fr: `Il y a ${formatExecutiveInt(techDone)} évaluation(s) technique(s) terminée(s) ; taux de réussite approximatif ${formatExecutivePercent(rate)}.`,
          it: `Ci sono ${formatExecutiveInt(techDone)} valutazione(i) tecnica(e) completata(e); tasso di superamento approssimativo ${formatExecutivePercent(rate)}.`,
        })
      )
    } else {
      items.push(
        pickLocaleCopy(locale, {
          es: `Hay ${formatExecutiveInt(techDone)} evaluación(es) técnica(s) completada(s) en el periodo.`,
          en: `There are ${formatExecutiveInt(techDone)} completed technical evaluation(s) in the period.`,
          de: `Im Zeitraum gibt es ${formatExecutiveInt(techDone)} abgeschlossene technische Bewertung(en).`,
          fr: `Il y a ${formatExecutiveInt(techDone)} évaluation(s) technique(s) terminée(s) sur la période.`,
          it: `Nel periodo ci sono ${formatExecutiveInt(techDone)} valutazione(i) tecnica(e) completata(e).`,
        })
      )
    }
  }

  if (items.length < 3 && totalVac > 0 && closedVac > 0 && openVac < totalVac) {
    items.push(
      pickLocaleCopy(locale, {
        es: `${formatExecutiveInt(closedVac)} vacante(s) cerrada(s) y ${formatExecutiveInt(openVac)} abierta(s) en el periodo.`,
        en: `${formatExecutiveInt(closedVac)} closed vacancy(ies) and ${formatExecutiveInt(openVac)} open in the period.`,
        de: `${formatExecutiveInt(closedVac)} geschlossene Stelle(n) und ${formatExecutiveInt(openVac)} offene im Zeitraum.`,
        fr: `${formatExecutiveInt(closedVac)} poste(s) fermé(s) et ${formatExecutiveInt(openVac)} ouvert(s) sur la période.`,
        it: `${formatExecutiveInt(closedVac)} posto/i chiuso/i e ${formatExecutiveInt(openVac)} aperto/i nel periodo.`,
      })
    )
  }

  const filler: string[] = []
  if (totalVac > 0) {
    filler.push(
      pickLocaleCopy(locale, {
        es: `Se registraron ${formatExecutiveInt(totalVac)} vacante(s) en el periodo.`,
        en: `${formatExecutiveInt(totalVac)} vacancy(ies) were registered in the period.`,
        de: `Im Zeitraum wurden ${formatExecutiveInt(totalVac)} Stelle(n) erfasst.`,
        fr: `${formatExecutiveInt(totalVac)} poste(s) ont été enregistré(s) sur la période.`,
        it: `Nel periodo sono stati registrati ${formatExecutiveInt(totalVac)} posto/i.`,
      }),
    )
  }
  if (totalCand > 0) {
    filler.push(
      pickLocaleCopy(locale, {
        es: `Hay ${formatExecutiveInt(totalCand)} candidato(s) considerados en el periodo.`,
        en: `There are ${formatExecutiveInt(totalCand)} candidate(s) considered in the period.`,
        de: `Im Zeitraum werden ${formatExecutiveInt(totalCand)} Kandidat(en) berücksichtigt.`,
        fr: `Il y a ${formatExecutiveInt(totalCand)} candidat(s) pris en compte sur la période.`,
        it: `Nel periodo ci sono ${formatExecutiveInt(totalCand)} candidato/i considerati.`,
      }),
    )
  }
  if (totalClients > 0) {
    filler.push(
      pickLocaleCopy(locale, {
        es: `${formatExecutiveInt(totalClients)} cliente(s) con actividad en los filtros actuales.`,
        en: `${formatExecutiveInt(totalClients)} client(s) with activity in the current filters.`,
        de: `${formatExecutiveInt(totalClients)} Kunde(n) mit Aktivität in den aktuellen Filtern.`,
        fr: `${formatExecutiveInt(totalClients)} client(s) avec une activité dans les filtres actuels.`,
        it: `${formatExecutiveInt(totalClients)} cliente/i con attività nei filtri attuali.`,
      }),
    )
  }
  for (const line of filler) {
    if (items.length >= 3) break
    if (!items.includes(line)) items.push(line)
  }

  return items.slice(0, 3)
}

export function formatIsoDateForPdf(iso: string | null | undefined): string {
  if (!iso || String(iso).trim() === "") return "—"
  const parts = String(iso).trim().slice(0, 10).split("-")
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`
  return String(iso)
}

export function formatGeneratedAtForPdf(
  date: Date = new Date(),
  locale?: string | null,
): string {
  const day = String(date.getDate()).padStart(2, "0")
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const year = date.getFullYear()
  return pickLocaleCopy(locale, {
    es: `${day}/${month}/${year}`,
    en: `${month}/${day}/${year}`,
    de: `${day}.${month}.${year}`,
    fr: `${day}/${month}/${year}`,
    it: `${day}/${month}/${year}`,
  })
}

export function mapSummaryToExecutiveReportPdfData(
  summary: ReportsRecruiterSummary
): {
  totalClients: number
  totalVacancies: number
  openVacancies: number
  closedVacancies: number
  totalCandidates: number
  candidatesInInterview: number
  candidatesHired: number
  averageVacancyProgressPercent: number | null
  averagePreliminaryMatchScore: number | null
  technicalEvaluationsCompleted: number
  technicalEvaluationPassRate: number | null
  topRecruitmentSource: string | null
} {
  const passRate =
    summary.technicalEvaluationPassRate ?? summary.technicalEvaluationApprovalRate

  return {
    totalClients: pickExecutiveNumber(summary, "totalClients"),
    totalVacancies: pickExecutiveNumber(summary, "totalVacancies"),
    openVacancies: pickExecutiveNumber(summary, "openVacancies"),
    closedVacancies: pickExecutiveNumber(summary, "closedVacancies"),
    totalCandidates: pickExecutiveNumber(summary, "totalCandidates"),
    candidatesInInterview: pickExecutiveNumber(summary, "candidatesInInterview"),
    candidatesHired: pickExecutiveNumber(
      summary,
      "candidatesHired",
      "hiredCount",
      "totalHires"
    ),
    averageVacancyProgressPercent:
      summary.averageVacancyProgressPercent != null &&
      !Number.isNaN(summary.averageVacancyProgressPercent)
        ? summary.averageVacancyProgressPercent
        : null,
    averagePreliminaryMatchScore:
      summary.averagePreliminaryMatchScore != null &&
      !Number.isNaN(summary.averagePreliminaryMatchScore)
        ? summary.averagePreliminaryMatchScore
        : null,
    technicalEvaluationsCompleted: pickExecutiveNumber(
      summary,
      "technicalEvaluationsCompleted",
      "technicalEvaluationsCount"
    ),
    technicalEvaluationPassRate:
      typeof passRate === "number" && !Number.isNaN(passRate) ? passRate : null,
    topRecruitmentSource: pickExecutiveTopSource(summary),
  }
}
