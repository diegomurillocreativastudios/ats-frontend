"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { ArrowLeft } from "lucide-react"

import { SaveAsTemplateModal } from "@/components/pruebas/library/save-as-template-modal"
import { AssessmentStatusBadge } from "@/components/pruebas/shared/assessment-status-badge"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { DurationEstimateBanner } from "@/components/pruebas/shared/duration-estimate-banner"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import { useCurrentUser } from "@/hooks/useCurrentUser"
import { isAdminRole } from "@/lib/roles"
import {
  getAssessmentApiErrorCode,
  getAssessmentTestDetail,
  getAssessmentVersionSnapshot,
  type AssessmentQuestionView,
  type AssessmentTestView,
  type AssessmentVersionView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  questionPointsOrDimension,
  resolveCurrentVersion,
} from "@/lib/pruebas/evaluations"
import {
  formatDurationMinutes,
  formatExplicitTimestamp,
} from "@/lib/pruebas/formatters"
import {
  listAssessmentTestLinks,
  type AssessmentLinkRow,
} from "@/lib/api/recruiter-assessments-links"
import { resolveLatestPublishedVersionId } from "@/lib/pruebas/links"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

interface PruebasEvaluationDetailProps {
  testId: string
  /** Pantalla de RRHH de origen; si viene, se muestra "Volver" hacia ella. */
  returnTo?: string | null
}

const outlineActionClass =
  "inline-flex h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const filledActionClass =
  "inline-flex h-11 items-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

const disabledActionClass =
  "inline-flex h-11 cursor-not-allowed items-center rounded-md border border-border bg-muted px-4 font-sans text-sm font-medium text-muted-foreground"

export function PruebasEvaluationDetail({
  testId,
  returnTo = null,
}: PruebasEvaluationDetailProps) {
  const t = useTranslations("PruebasPortal.evaluations")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tLibrary = useTranslations("PruebasPortal.library")
  const locale = useLocale()
  const { user } = useCurrentUser()
  const isAdmin = isAdminRole(user?.role)
  const [isSaveTemplateOpen, setIsSaveTemplateOpen] = useState(false)
  const [savedTemplateToast, setSavedTemplateToast] = useState(false)

  const [test, setTest] = useState<AssessmentTestView | null>(null)
  const [versions, setVersions] = useState<AssessmentVersionView[]>([])
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>([])
  const [skipSnapshot, setSkipSnapshot] = useState(true)
  const [isLoading, setIsLoading] = useState(true)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [links, setLinks] = useState<AssessmentLinkRow[]>([])
  const [linksStatus, setLinksStatus] = useState<
    "loading" | "ready" | "error"
  >("loading")

  const load = useCallback(async () => {
    setIsLoading(true)
    setErrorCode(null)
    try {
      const detail = await getAssessmentTestDetail(testId)
      setTest(detail.test)
      setVersions(detail.versions)
      setQuestions(detail.currentQuestions)
      setSkipSnapshot(detail.currentQuestions.length > 0)
    } catch (error) {
      setTest(null)
      const code = getAssessmentApiErrorCode(error)
      setErrorCode(code === "not_found" ? "not_found" : "load_error")
    } finally {
      setIsLoading(false)
    }
  }, [testId])

  useEffect(() => {
    void load()
  }, [load])

  // Independiente del detalle: la evaluación se pinta sin esperar los vínculos
  // y un fallo aquí no la tumba.
  const loadLinks = useCallback(async () => {
    setLinksStatus("loading")
    try {
      setLinks(await listAssessmentTestLinks(testId))
      setLinksStatus("ready")
    } catch {
      setLinks([])
      setLinksStatus("error")
    }
  }, [testId])

  useEffect(() => {
    void loadLinks()
  }, [loadLinks])

  const currentVersion = useMemo(
    () => resolveCurrentVersion(versions, testId),
    [versions, testId],
  )

  useEffect(() => {
    if (isLoading || !test || skipSnapshot || !currentVersion) return
    let cancelled = false

    async function loadSnapshot() {
      try {
        const snapshot = await getAssessmentVersionSnapshot(
          testId,
          currentVersion.id,
        )
        if (cancelled) return
        setQuestions(snapshot.questions)
      } catch {
        if (cancelled) return
        setQuestions([])
      }
    }

    void loadSnapshot()
    return () => {
      cancelled = true
    }
  }, [currentVersion, isLoading, skipSnapshot, test, testId])

  const versionQuestions = useMemo(() => {
    if (questions.length > 0) return questions
    return []
  }, [questions])

  // An already linked test keeps "link" as a secondary action, not the main CTA.
  const activeLinks = useMemo(
    () => (linksStatus === "ready" ? links.filter((link) => link.active) : []),
    [links, linksStatus],
  )
  const hasActiveLink = activeLinks.length > 0

  const latestPublishedVersionId = useMemo(
    () => resolveLatestPublishedVersionId(testId, versions),
    [testId, versions],
  )

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluation-detail"
          title={t("detail.title")}
          titleClassName="font-display"
        />
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={6} />
      </div>
    )
  }

  if (errorCode === "not_found" || (!test && errorCode)) {
    const isNotFound = errorCode === "not_found"
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluation-detail"
          title={t("detail.title")}
          titleClassName="font-display"
        />
        <ErrorState
          title={
            isNotFound ? t("states.notFoundTitle") : t("states.errorTitle")
          }
          description={
            isNotFound
              ? t("states.notFoundDescription")
              : t("states.errorDescription")
          }
          action={
            <Link
              href={`${PRUEBAS_HOME_HREF}/evaluaciones`}
              className={outlineActionClass}
            >
              {t("states.backToList")}
            </Link>
          }
        />
      </div>
    )
  }

  if (!test) {
    return null
  }

  const canLink = test.lifecycleStatus === "published"
  // Backend answers 409 when the test was never published: hide the button.
  const canSaveAsTemplate =
    !test.isTemplate && versions.some((version) => Boolean(version.publishedAt))
  // A published test with an open draft (unpublished version) is editable too.
  const canEditDraft =
    test.lifecycleStatus === "draft" ||
    (test.lifecycleStatus === "published" &&
      versions.some((version) => !version.publishedAt))
  const versionsHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/versiones`
  const previewHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/vista-previa`
  const editHref = `${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}/editar`
  const linkHref = latestPublishedVersionId
    ? `${PRUEBAS_HOME_HREF}/vinculaciones?version=${encodeURIComponent(latestPublishedVersionId)}`
    : `${PRUEBAS_HOME_HREF}/vinculaciones`
  const createdAt = formatExplicitTimestamp(test.createdAt, locale)
  const versionValue = currentVersion
    ? currentVersion.publishedAt
      ? String(currentVersion.versionNumber)
      : t("detail.draftVersion")
    : null

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      {returnTo ? (
        <Link
          href={returnTo}
          className="inline-flex w-fit items-center gap-2 font-sans text-sm font-medium text-vo-purple hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {tOverview("back")}
        </Link>
      ) : null}
      <header className="glass-card flex flex-col gap-6 rounded-2xl p-5 md:flex-row md:items-start md:justify-between md:p-7">
        <div className="min-w-0 flex-1">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.16em] text-emerald-800">
            {t("detail.title")}
          </p>
          <h1
            id="pruebas-evaluation-detail"
            className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-foreground"
          >
            {test.title}
          </h1>
          {test.description ? (
            <p className="mt-2 max-w-3xl font-sans text-base leading-7 text-muted-foreground">
              {test.description}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <AssessmentTypeBadge
              kind={test.kind}
              label={t(`kind.${test.kind}`)}
            />
            <AssessmentStatusBadge
              lifecycleStatus={test.lifecycleStatus}
              label={t(`status.${test.lifecycleStatus}`)}
            />
            {hasActiveLink ? (
              <span
                className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900"
                data-testid="evaluation-linked-badge"
              >
                {activeLinks.length === 1
                  ? t("detail.linkedTo", { vacancy: activeLinks[0]!.vacancyTitle })
                  : t("detail.linkedToMany", { count: activeLinks.length })}
              </span>
            ) : null}
            {test.origin === "Template" ? (
              <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                {tLibrary("originTemplate")}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link href={versionsHref} className={outlineActionClass}>
            {t("detail.openVersions")}
          </Link>
          <Link
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            className={outlineActionClass}
          >
            {t("actions.preview")}
          </Link>
          {canSaveAsTemplate ? (
            <button
              type="button"
              className={outlineActionClass}
              onClick={() => setIsSaveTemplateOpen(true)}
            >
              {tLibrary("saveAs.button")}
            </button>
          ) : null}
          {canEditDraft ? (
            <Link href={editHref} className={filledActionClass}>
              {t("actions.edit")}
            </Link>
          ) : null}
          {canLink ? (
            <Link
              href={linkHref}
              className={hasActiveLink ? outlineActionClass : filledActionClass}
            >
              {hasActiveLink
                ? t("detail.linkAnotherVacancy")
                : t("detail.linkVacancy")}
            </Link>
          ) : (
            <span className={disabledActionClass} title={t("detail.linkVacancyDisabled")}>
              {t("detail.linkVacancy")}
            </span>
          )}
        </div>
      </header>

      <section aria-label={t("detail.summary")} className="flex flex-col gap-3">
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DetailMetric
            label={t("detail.createdAt")}
            value={
              createdAt
                ? t("detail.createdAtValue", {
                    date: createdAt.date,
                    time: createdAt.time,
                  })
                : ""
            }
          />
          {currentVersion && versionValue ? (
            <>
              <DetailMetric
                label={t("detail.versionCaption")}
                value={versionValue}
              />
              <DetailMetric
                label={t("detail.duration")}
                value={t("detail.durationValue", {
                  minutes: formatDurationMinutes(currentVersion.durationMinutes),
                })}
              />
              <DetailMetric
                label={t("detail.maxAttempts")}
                value={String(currentVersion.maxAttempts)}
              />
            </>
          ) : null}
        </dl>
        {currentVersion?.durationEstimate ? (
          <DurationEstimateBanner estimate={currentVersion.durationEstimate} />
        ) : null}
        {currentVersion ? null : (
          <p className="font-sans text-sm text-muted-foreground">
            {t("detail.noVersion")}
          </p>
        )}
      </section>

      {currentVersion ? (
        <section
          aria-labelledby="pruebas-eval-instructions"
          className="rounded-2xl border border-emerald-200 bg-ats-arena p-4 md:p-6"
        >
          <h2
            id="pruebas-eval-instructions"
            className="flex items-center gap-2 font-display text-lg font-semibold text-emerald-900"
          >
            <span className="h-4 w-1 rounded-full bg-emerald-500" aria-hidden />
            {t("detail.instructions")}
          </h2>
          {/* pre-line keeps the "\n\n" between an IPIP intro and the official block. */}
          <p className="mt-4 max-w-3xl whitespace-pre-line font-serif text-lg font-semibold italic leading-8 text-emerald-900">
            {currentVersion.instructions || "—"}
          </p>
        </section>
      ) : null}

      <section
        aria-labelledby="pruebas-eval-questions"
        className="glass-card rounded-2xl p-4 md:p-6"
      >
        <h2
          id="pruebas-eval-questions"
          className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-lg font-semibold text-foreground"
        >
          {t("detail.questions")}
          <span className="font-sans text-sm font-medium text-muted-foreground">
            {t("detail.questionCount", { count: versionQuestions.length })}
          </span>
        </h2>
        {versionQuestions.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted-foreground">
            {t("detail.noQuestions")}
          </p>
        ) : (
          <ol className="mt-4 flex flex-col gap-3">
            {versionQuestions.map((question, index) => {
              const meta = questionPointsOrDimension(question)
              return (
                <li
                  key={question.id}
                  className="flex gap-3 rounded-2xl border border-border bg-background/70 p-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-vo-purple/15 font-display text-sm font-semibold text-emerald-900">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-sans text-sm font-medium leading-6 text-foreground">
                      {question.prompt}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="inline-flex items-center rounded-full border border-vo-purple/30 bg-vo-purple/10 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900">
                        {t(`questionKind.${question.kind}`)}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-ats-arena px-2.5 py-1 font-sans text-xs font-medium text-foreground">
                        {typeof meta === "number"
                          ? t("detail.points", { points: meta })
                          : t("detail.dimension", { dimension: meta })}
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <section
        aria-labelledby="pruebas-eval-links"
        aria-busy={linksStatus === "loading"}
        className="rounded-2xl border border-dashed border-emerald-300 bg-card/70 p-4 md:p-6"
      >
        <h2
          id="pruebas-eval-links"
          className="font-display text-lg font-semibold text-foreground"
        >
          {t("detail.links")}
        </h2>

        {linksStatus === "loading" ? (
          <>
            <p className="sr-only" role="status">
              {t("detail.linksLoading")}
            </p>
            <div className="mt-3">
              <LoadingSkeleton rows={2} />
            </div>
          </>
        ) : null}

        {linksStatus === "error" ? (
          <div role="alert" className="mt-3">
            <h3 className="font-display text-base font-semibold text-foreground">
              {t("detail.linksErrorTitle")}
            </h3>
            <p className="mt-1 max-w-2xl font-sans text-sm leading-6 text-muted-foreground">
              {t("detail.linksErrorDescription")}
            </p>
            <button
              type="button"
              onClick={() => {
                void loadLinks()
              }}
              className={`${outlineActionClass} mt-4`}
            >
              {t("states.retry")}
            </button>
          </div>
        ) : null}

        {linksStatus === "ready" && links.length > 0 ? (
          <ul className="mt-3 flex list-none flex-col gap-2 pl-0">
            {links.map((link) => {
              const linkedAt = formatExplicitTimestamp(link.linkedAt, locale)
              return (
                <li
                  key={link.id}
                  className={`flex flex-col gap-2 rounded-xl border border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    link.active
                      ? "bg-background"
                      : "bg-muted/60 text-muted-foreground"
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`font-sans text-sm font-medium ${
                        link.active ? "text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {link.vacancyTitle}
                    </p>
                    <p className="mt-0.5 font-sans text-xs text-muted-foreground">
                      {link.companyName}
                      {" · "}
                      {t("detail.versionLabel", { number: link.versionNumber })}
                      {linkedAt
                        ? ` · ${t("detail.linkedOn", { date: linkedAt.date })}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`inline-flex w-fit items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${
                      link.active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {link.active
                      ? t("detail.linkActive")
                      : t("detail.linkInactive")}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : null}

        {linksStatus === "ready" && links.length === 0 ? (
          <h3 className="mt-3 font-display text-base font-semibold text-foreground">
            {t("detail.noLinks")}
          </h3>
        ) : null}

        <p className="mt-3 max-w-2xl font-sans text-sm leading-6 text-muted-foreground">
          {!canLink
            ? t("detail.linkVacancyDisabled")
            : hasActiveLink
              ? t("detail.linkedCtaDescription")
              : t("detail.linksCtaDescription")}
        </p>
        {canLink ? (
          <Link
            href={linkHref}
            className={`${hasActiveLink ? outlineActionClass : filledActionClass} mt-4`}
          >
            {hasActiveLink
              ? t("detail.linkAnotherVacancy")
              : t("detail.linkVacancy")}
          </Link>
        ) : null}
      </section>
      {canSaveAsTemplate ? (
        <SaveAsTemplateModal
          isOpen={isSaveTemplateOpen}
          test={test}
          isAdmin={isAdmin}
          onClose={() => setIsSaveTemplateOpen(false)}
          onSaved={() => {
            setIsSaveTemplateOpen(false)
            setSavedTemplateToast(true)
          }}
        />
      ) : null}
      <Snackbar
        open={savedTemplateToast}
        variant="success"
        message={tLibrary("toasts.saved")}
        onClose={() => setSavedTemplateToast(false)}
      />
    </div>
  )
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-ats-arena px-4 py-4">
      <dt className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-2 font-display text-xl font-semibold leading-snug text-foreground">
        {value}
      </dd>
    </div>
  )
}
