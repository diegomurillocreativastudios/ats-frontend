"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { CalendarClock, ClipboardList, Loader2 } from "lucide-react"
import {
  ASSIGNMENT_STATUS_ICONS,
  ASSIGNMENT_STATUS_STYLES,
} from "@/components/candidato/assessments/assignment-status-styles"
import { CandidatePortalShell } from "@/components/candidato/candidate-portal-shell"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import { Button } from "@/components/ui/Button"
import { listMyAssessmentAssignments } from "@/lib/api/candidate-assessments"
import {
  canStartOrContinue,
  groupAssignmentsByVacancy,
  type CandidateAssessmentAssignmentSummary,
  type CandidateVacancyGroup,
} from "@/lib/candidato/candidate-assessments"
import { formatMockDate } from "@/lib/pruebas/formatters"

const LINK_PRIMARY =
  "inline-flex h-11 items-center justify-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
const LINK_TEXT =
  "inline-flex min-h-11 items-center font-sans text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 rounded-md"

function AssignmentCard({
  assignment,
}: {
  assignment: CandidateAssessmentAssignmentSummary
}) {
  const t = useTranslations("CandidatePortal.evaluations")
  const locale = useLocale()
  const canTake = canStartOrContinue(assignment.status)
  const takeHref = `/evaluacion/${assignment.id}`
  const detailHref = `/portal-candidato/evaluaciones/${assignment.id}`
  const takeLabel =
    assignment.status === "in_progress" ? t("cta.continue") : t("cta.start")
  const StatusIcon = ASSIGNMENT_STATUS_ICONS[assignment.status]

  return (
    <article
      className="glass-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
      data-testid={`candidate-assessment-card-${assignment.id}`}
    >
      <div className="min-w-0 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-base font-semibold text-foreground md:text-lg">
            {assignment.testTitle}
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-sans text-xs font-medium ${ASSIGNMENT_STATUS_STYLES[assignment.status]}`}
          >
            <StatusIcon className="h-3.5 w-3.5" aria-hidden />
            {t(`status.${assignment.status}`)}
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm text-muted-foreground">
          <CalendarClock
            className="h-4 w-4 shrink-0 text-vo-purple"
            aria-hidden
          />
          <span>
            {t("card.version", { version: assignment.versionNumber })}
            {" · "}
            {t("card.expires", {
              date: formatMockDate(assignment.expiresAt, locale),
            })}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {canTake ? (
          <>
            <Link href={detailHref} className={LINK_TEXT}>
              {t("cta.viewDetail")}
            </Link>
            <Link
              href={takeHref}
              target="_blank"
              rel="opener"
              className={LINK_PRIMARY}
            >
              {takeLabel}
            </Link>
          </>
        ) : (
          <Link href={detailHref} className={LINK_PRIMARY}>
            {t("cta.viewDetail")}
          </Link>
        )}
      </div>
    </article>
  )
}

export function CandidateAssessmentsList() {
  const t = useTranslations("CandidatePortal.evaluations")
  const [groups, setGroups] = useState<CandidateVacancyGroup[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      const items = await listMyAssessmentAssignments()
      setGroups(groupAssignmentsByVacancy(items))
    } catch {
      setGroups(null)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <CandidatePortalShell breadcrumbLabel={t("breadcrumb")}>
      <div className="min-w-0 flex flex-col gap-5 p-4 md:gap-6 md:p-6 lg:gap-8 lg:p-8">
        <PortalPageHeader
          title={t("headerTitle")}
          description={t("headerDescription")}
          className="pb-0"
          descriptionClassName="text-sm leading-6 md:text-base"
        />

        {loading ? (
          <div
            className="glass-card flex flex-col items-center justify-center gap-3 rounded-2xl p-5 py-16 md:p-7"
            aria-busy="true"
          >
            <Loader2
              className="h-8 w-8 animate-spin text-vo-purple"
              aria-hidden
            />
            <p className="font-sans text-sm text-muted-foreground">
              {t("loading")}
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="glass-card flex flex-col items-center justify-center gap-4 rounded-2xl border border-destructive/40 px-6 py-12 text-center md:p-7"
          >
            <p className="max-w-md font-sans text-sm text-destructive">
              {t("loadError")}
            </p>
            <Button
              variant="outline"
              onClick={() => void load()}
              className="min-h-11"
            >
              {t("retry")}
            </Button>
          </div>
        ) : !groups || groups.length === 0 ? (
          <div className="glass-card flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-16 text-center md:p-7">
            <ClipboardList
              className="h-10 w-10 text-muted-foreground"
              aria-hidden
            />
            <p className="max-w-md font-sans text-sm text-muted-foreground">
              {t("empty")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {groups.map((group) => (
              <section
                key={group.vacancyId}
                aria-label={t("vacancyGroupAria", {
                  title: group.vacancyTitle,
                })}
                className="flex flex-col gap-4"
              >
                <h2 className="font-display text-lg font-semibold text-foreground">
                  {group.vacancyTitle}
                </h2>
                <ul className="flex flex-col gap-4">
                  {group.assignments.map((assignment) => (
                    <li key={assignment.id}>
                      <AssignmentCard assignment={assignment} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </CandidatePortalShell>
  )
}
