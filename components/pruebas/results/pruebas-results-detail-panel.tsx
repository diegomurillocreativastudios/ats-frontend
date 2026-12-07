"use client"

import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import { useTranslations } from "next-intl"

import { AssignmentResultSessions } from "@/components/pruebas/results/assignment-result-sessions"
import type { AssessmentKind } from "@/lib/pruebas/types"

export interface PruebasResultsDetailPanelProps {
  assignmentId: string
  candidateName: string
  kind?: AssessmentKind | null
  testTitle?: string | null
  onClose: () => void
}

/** Resultado de un candidato en la misma página, debajo de la tabla Detalle (sustituye al modal). */
export function PruebasResultsDetailPanel({
  assignmentId,
  candidateName,
  kind = null,
  testTitle = null,
  onClose,
}: PruebasResultsDetailPanelProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.detail")
  const tCommon = useTranslations("Common")
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" })
    headingRef.current?.focus({ preventScroll: true })
  }, [assignmentId])

  return (
    <section
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      aria-labelledby="results-detail-panel-title"
      data-testid="results-detail-panel"
    >
      <header className="flex items-start justify-between gap-3">
        <h2
          id="results-detail-panel-title"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-20 font-display text-lg font-semibold text-foreground focus:outline-none"
        >
          {t("title", { name: candidateName })}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={tCommon("close")}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
      </header>
      <AssignmentResultSessions assignmentId={assignmentId} kind={kind} testTitle={testTitle} />
    </section>
  )
}
