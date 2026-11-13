"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  Loader2,
  Repeat,
} from "lucide-react"
import {
  ASSIGNMENT_GATE_STYLES,
  ASSIGNMENT_STATUS_ICONS,
  ASSIGNMENT_STATUS_STYLES,
} from "@/components/candidato/assessments/assignment-status-styles"
import { CandidatePortalShell } from "@/components/candidato/candidate-portal-shell"
import { Button } from "@/components/ui/Button"
import {
  getCandidateAssessmentErrorCode,
  getMyAssessmentAssignment,
} from "@/lib/api/candidate-assessments"
import {
  canStartOrContinue,
  type CandidateAssessmentAssignmentDetail,
} from "@/lib/candidato/candidate-assessments"
import {
  formatDurationMinutes,
  formatMockDate,
} from "@/lib/pruebas/formatters"

const LIST_HREF = "/portal-candidato/evaluaciones"

const LINK_PRIMARY =
  "inline-flex h-11 items-center justify-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const LINK_BACK =
  "inline-flex min-h-11 items-center gap-2 font-sans text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 rounded-md"

type CandidateAssessmentDetailProps = {
  assignmentId: string
}

export function CandidateAssessmentDetail({
  assignmentId,
}: CandidateAssessmentDetailProps) {
  const t = useTranslations("CandidatePortal.evaluations")
  const locale = useLocale()
  const [detail, setDetail] =
    useState<CandidateAssessmentAssignmentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    setNotFound(false)
    try {
      const item = await getMyAssessmentAssignment(assignmentId)
      setDetail(item)
    } catch (error) {
      setDetail(null)
      if (getCandidateAssessmentErrorCode(error) === "not_found") {
        setNotFound(true)
      } else {
        setLoadError(true)
      }
    } finally {
      setLoading(false)
    }
  }, [assignmentId])

  useEffect(() => {
    void load()
  }, [load])

  const canTake = detail ? canStartOrContinue(detail.status) : false
  const takeLabel =
    detail?.status === "in_progress" ? t("cta.continue") : t("cta.start")
  const StatusIcon = detail
    ? ASSIGNMENT_STATUS_ICONS[detail.status]
    : null

  return (
    <CandidatePortalShell breadcrumbLabel={t("detailBreadcrumb")}>
      <div className="min-w-0 flex flex-col gap-5 p-4 md:gap-6 md:p-6 lg:gap-8 lg:p-8">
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
        ) : loadError ? (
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
        ) : notFound || !detail ? (
          <div className="glass-card flex flex-col items-center gap-4 rounded-2xl px-6 py-12 text-center md:p-7">
            <p className="font-sans text-sm text-muted-foreground">
              {t("notFound")}
            </p>
            <Link href={LIST_HREF} className={LINK_BACK}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t("backToList")}
            </Link>
          </div>
        ) : (
          <article
            className="glass-card flex flex-col gap-6 rounded-2xl p-5 md:gap-8 md:p-7"
            data-testid="candidate-assessment-detail"
          >
            <div className="flex flex-col gap-4">
              <Link href={LIST_HREF} className={LINK_BACK}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
                {t("backToList")}
              </Link>

              <header className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-sans text-xs font-medium ${ASSIGNMENT_STATUS_STYLES[detail.status]}`}
                  >
                    {StatusIcon ? (
                      <StatusIcon className="h-3.5 w-3.5" aria-hidden />
                    ) : null}
                    {t(`status.${detail.status}`)}
                  </span>
                  <span className="font-sans text-sm text-muted-foreground">
                    {t("card.version", { version: detail.versionNumber })}
                  </span>
                </div>

                <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight text-foreground md:text-3xl">
                  {detail.testTitle}
                </h1>

                <p className="font-sans text-sm text-muted-foreground md:text-base">
                  <span className="font-medium text-foreground">
                    {t("fields.vacancy")}
                  </span>
                  {": "}
                  {detail.vacancyTitle}
                </p>
              </header>
            </div>

            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <Clock
                  className="mt-0.5 h-5 w-5 shrink-0 text-vo-purple"
                  aria-hidden
                />
                <div className="min-w-0">
                  <dt className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t("fields.duration")}
                  </dt>
                  <dd className="mt-1 font-display text-base font-semibold text-foreground">
                    {t("fields.durationValue", {
                      minutes: formatDurationMinutes(detail.durationMinutes),
                    })}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <CalendarClock
                  className="mt-0.5 h-5 w-5 shrink-0 text-vo-purple"
                  aria-hidden
                />
                <div className="min-w-0">
                  <dt className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t("fields.expires")}
                  </dt>
                  <dd className="mt-1 font-display text-base font-semibold text-foreground">
                    {formatMockDate(detail.expiresAt, locale)}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Repeat
                  className="mt-0.5 h-5 w-5 shrink-0 text-vo-purple"
                  aria-hidden
                />
                <div className="min-w-0">
                  <dt className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t("fields.attempts")}
                  </dt>
                  <dd className="mt-1 font-display text-base font-semibold text-foreground">
                    {t("fields.attemptsValue", {
                      used: detail.attemptsUsed,
                      allowed: detail.allowedAttempts,
                    })}
                  </dd>
                </div>
              </div>
            </dl>

            {detail.description.trim() ? (
              <section className="flex flex-col gap-2">
                <h2 className="font-display text-base font-semibold text-foreground md:text-lg">
                  {t("fields.description")}
                </h2>
                <p className="font-sans text-sm leading-7 text-muted-foreground whitespace-pre-wrap md:text-base">
                  {detail.description}
                </p>
              </section>
            ) : null}

            <section className="flex flex-col gap-2">
              <h2 className="font-display text-base font-semibold text-foreground md:text-lg">
                {t("fields.instructions")}
              </h2>
              <p className="font-sans text-sm leading-7 text-foreground whitespace-pre-wrap md:text-base">
                {detail.instructions}
              </p>
            </section>

            <div className="flex flex-col gap-4">
              {(canTake ||
                detail.status === "completed" ||
                detail.status === "expired" ||
                detail.status === "cancelled") && (
                <p
                  role="status"
                  className={`rounded-xl px-4 py-3 font-sans text-sm leading-6 ${ASSIGNMENT_GATE_STYLES[detail.status]}`}
                >
                  {t(`gate.${detail.status}`)}
                </p>
              )}

              {canTake ? (
                <div>
                  <Link
                    href={`/evaluacion/${detail.id}`}
                    target="_blank"
                    rel="opener"
                    className={LINK_PRIMARY}
                  >
                    {takeLabel}
                  </Link>
                </div>
              ) : null}
            </div>
          </article>
        )}
      </div>
    </CandidatePortalShell>
  )
}
