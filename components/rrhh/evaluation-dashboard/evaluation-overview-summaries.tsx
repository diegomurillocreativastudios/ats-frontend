"use client"

import { useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { ChevronDown } from "lucide-react"

import type { EvaluationDashboardDto } from "@/lib/api/recruiter-evaluation-dashboard"
import { looksLikeUuid } from "@/lib/rrhh/candidate-evaluation-report"

export interface EvaluationOverviewSummariesProps {
  rows: readonly EvaluationDashboardDto[]
  className?: string
  forPdf?: boolean
}

interface SummaryCard {
  id: string
  vacancyTitle: string
  candidateName: string
  title: string
  overview: string
}

export function EvaluationOverviewSummaries({
  rows,
  className = "",
  forPdf = false,
}: EvaluationOverviewSummariesProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.summaries")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")

  const vacancyText = (title: string) => {
    const trimmed = title.trim()
    if (!trimmed || looksLikeUuid(trimmed)) return tOverview("unnamedVacancy")
    return trimmed
  }
  const vacancyMuted = (title: string) => {
    const trimmed = title.trim()
    return !trimmed || looksLikeUuid(trimmed)
  }

  const cards = useMemo<SummaryCard[]>(() => {
    const items: SummaryCard[] = []
    for (const row of rows) {
      row.report.aiSummaries.forEach((summary, index) => {
        items.push({
          id: `${row.applicationId}-${index}`,
          vacancyTitle: row.vacancyTitle,
          candidateName: row.candidateName,
          title: summary.title,
          overview: summary.overview,
        })
      })
    }
    return items
  }, [rows])

  const [openId, setOpenId] = useState<string | null>(cards[0]?.id ?? null)

  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}>
      <h2
        className="font-display text-base font-semibold text-foreground"
        {...(forPdf ? { "data-pdf-block": "true" } : {})}
      >
        {t("heading")}
      </h2>
      {cards.length === 0 ? (
        <p
          className="mt-6 text-center font-sans text-sm text-muted-foreground"
          {...(forPdf ? { "data-pdf-block": "true" } : {})}
        >
          {tOverview("noData")}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {cards.map((card) => {
            const isOpen = forPdf || openId === card.id
            return (
              <li
                key={card.id}
                className="rounded-lg border border-border bg-background"
                {...(forPdf ? { "data-pdf-block": "true" } : {})}
              >
                {forPdf ? (
                  <div className="px-3 py-2">
                    <p className="font-sans text-sm font-medium text-foreground whitespace-normal break-words">
                      {card.candidateName}
                      {" · "}
                      <span
                        className={
                          vacancyMuted(card.vacancyTitle)
                            ? "font-medium text-muted-foreground"
                            : undefined
                        }
                      >
                        {vacancyText(card.vacancyTitle)}
                      </span>
                    </p>
                    <p className="font-sans text-xs text-muted-foreground whitespace-normal break-words">
                      {card.title}
                    </p>
                    <p className="mt-2 border-t border-border pt-2 font-sans text-sm text-muted-foreground whitespace-normal break-words">
                      {card.overview}
                    </p>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      className="flex w-full min-h-11 items-center justify-between gap-2 px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : card.id)}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-sans text-sm font-medium text-foreground">
                          {card.candidateName}
                          {" · "}
                          <span
                            className={
                              vacancyMuted(card.vacancyTitle)
                                ? "font-medium text-muted-foreground"
                                : undefined
                            }
                          >
                            {vacancyText(card.vacancyTitle)}
                          </span>
                        </span>
                        <span className="block truncate font-sans text-xs text-muted-foreground">
                          {card.title}
                        </span>
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden
                      />
                    </button>
                    {isOpen ? (
                      <p className="border-t border-border px-3 py-3 font-sans text-sm text-muted-foreground">
                        {card.overview}
                      </p>
                    ) : null}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
