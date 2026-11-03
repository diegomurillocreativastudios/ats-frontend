"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"

import { AssessmentStatusBadge } from "@/components/pruebas/shared/assessment-status-badge"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import {
  getAssessmentApiErrorCode,
  getAssessmentTestDetail,
  getAssessmentVersionSnapshot,
  type AssessmentQuestionView,
  type AssessmentTestView,
  type AssessmentVersionView,
} from "@/lib/api/recruiter-assessments-tests"
import { questionPointsOrDimension, sortVersionsDesc } from "@/lib/pruebas/evaluations"
import { formatDurationMinutes, formatMockDate } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

interface PruebasEvaluationVersionsProps {
  testId: string
}

const outlineActionClass =
  "inline-flex h-11 items-center rounded-md border border-border bg-background px-4 font-sans text-sm font-medium text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

export function PruebasEvaluationVersions({
  testId,
}: PruebasEvaluationVersionsProps) {
  const t = useTranslations("PruebasPortal.evaluations")
  const locale = useLocale()

  const [test, setTest] = useState<AssessmentTestView | null>(null)
  const [versions, setVersions] = useState<AssessmentVersionView[]>([])
  const [openDraftId, setOpenDraftId] = useState<string | null>(null)
  const [draftQuestions, setDraftQuestions] = useState<
    AssessmentQuestionView[]
  >([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedQuestions, setSelectedQuestions] = useState<
    AssessmentQuestionView[]
  >([])
  const [snapshotUnavailable, setSnapshotUnavailable] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSnapshotLoading, setIsSnapshotLoading] = useState(false)
  const [errorCode, setErrorCode] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setErrorCode(null)
    try {
      const detail = await getAssessmentTestDetail(testId)
      const sorted = sortVersionsDesc(detail.versions)
      setTest(detail.test)
      setVersions(sorted)
      setOpenDraftId(detail.openDraft?.id ?? null)
      setDraftQuestions(detail.currentQuestions)
      setSelectedId((current) => current ?? sorted[0]?.id ?? null)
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

  const selected = useMemo(
    () => versions.find((version) => version.id === selectedId) ?? null,
    [versions, selectedId],
  )

  useEffect(() => {
    if (!selectedId || !test) return
    let cancelled = false

    async function loadSnapshot() {
      setIsSnapshotLoading(true)
      setSnapshotUnavailable(false)
      setSelectedQuestions([])

      if (openDraftId && selectedId === openDraftId && draftQuestions.length > 0) {
        if (!cancelled) {
          setSelectedQuestions(draftQuestions)
          setIsSnapshotLoading(false)
        }
        return
      }

      try {
        const snapshot = await getAssessmentVersionSnapshot(testId, selectedId!)
        if (cancelled) return
        setSelectedQuestions(snapshot.questions)
        setVersions((current) =>
          current.map((version) =>
            version.id === snapshot.version.id
              ? {
                  ...version,
                  ...snapshot.version,
                  questionIds: snapshot.questions.map((q) => q.id),
                }
              : version,
          ),
        )
      } catch {
        if (cancelled) return
        setSnapshotUnavailable(true)
        setSelectedQuestions([])
      } finally {
        if (!cancelled) setIsSnapshotLoading(false)
      }
    }

    void loadSnapshot()
    return () => {
      cancelled = true
    }
  }, [draftQuestions, openDraftId, selectedId, test, testId])

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluation-versions"
          title={t("versions.title")}
          description={t("versions.description")}
        />
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (errorCode === "not_found" || (!test && errorCode)) {
    const isNotFound = errorCode === "not_found"
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluation-versions"
          title={t("versions.title")}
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

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      <header className="glass-card flex flex-col gap-6 rounded-2xl p-5 md:flex-row md:items-start md:justify-between md:p-7">
        <div className="min-w-0 flex-1">
          <p className="font-sans text-xs font-medium uppercase tracking-[0.16em] text-emerald-800">
            {t("versions.title")}
          </p>
          <h1
            id="pruebas-evaluation-versions"
            className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-foreground"
          >
            {test.title}
          </h1>
          <p className="mt-2 max-w-3xl font-sans text-base leading-7 text-muted-foreground">
            {t("versions.description")}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <AssessmentTypeBadge
              kind={test.kind}
              label={t(`kind.${test.kind}`)}
            />
            <AssessmentStatusBadge
              lifecycleStatus={test.lifecycleStatus}
              label={t(`status.${test.lifecycleStatus}`)}
            />
          </div>
        </div>
        <Link
          href={`${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}`}
          className={`${outlineActionClass} shrink-0`}
        >
          {t("actions.view")}
        </Link>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,280px)_1fr]">
        <nav
          aria-label={t("versions.listLabel")}
          className="glass-card rounded-2xl p-3"
        >
          <ul className="flex flex-col gap-1">
            {versions.map((version) => {
              const isSelected = version.id === selectedId
              const isDraft = version.publishedAt === undefined
              return (
                <li key={version.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(version.id)}
                    className={`flex w-full min-h-11 flex-col items-start gap-1 rounded-xl border px-3 py-2 text-left font-sans transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 ${
                      isSelected
                        ? "border-emerald-200 bg-ats-arena"
                        : "border-transparent hover:bg-muted"
                    }`}
                    aria-current={isSelected ? "true" : undefined}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {t("versions.versionNumber", {
                          number: version.versionNumber,
                        })}
                      </span>
                      <AssessmentStatusBadge
                        lifecycleStatus={isDraft ? "draft" : "published"}
                        label={
                          isDraft
                            ? t("versions.draftLabel")
                            : t("status.published")
                        }
                      />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {isDraft
                        ? t("versions.unpublished")
                        : t("versions.publishedAt", {
                            date: formatMockDate(version.publishedAt!, locale),
                          })}
                    </span>
                    {version.questionIds.length > 0 ? (
                      <span className="text-xs text-muted-foreground">
                        {t("detail.questionCount", {
                          count: version.questionIds.length,
                        })}
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <section
          aria-labelledby="pruebas-version-snapshot"
          className="flex flex-col gap-4"
        >
          <div>
            <h2
              id="pruebas-version-snapshot"
              className="flex items-center gap-2 font-display text-lg font-semibold text-emerald-900"
            >
              <span className="h-4 w-1 rounded-full bg-emerald-500" aria-hidden />
              {t("versions.snapshot")}
            </h2>
            {selected?.publishedAt ? (
              <p className="mt-2 font-sans text-sm text-muted-foreground">
                {t("versions.readonlyNotice")}
              </p>
            ) : null}
          </div>

          {!selected ? (
            <p className="font-sans text-sm text-muted-foreground">
              {t("versions.selectPrompt")}
            </p>
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <VersionMetric
                  label={t("detail.duration")}
                  value={t("detail.durationValue", {
                    minutes: formatDurationMinutes(selected.durationMinutes),
                  })}
                />
                <VersionMetric
                  label={t("detail.maxAttempts")}
                  value={String(selected.maxAttempts)}
                />
              </dl>

              <div className="rounded-2xl border border-emerald-200 bg-ats-arena p-4 md:p-6">
                <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-emerald-900">
                  <span
                    className="h-4 w-1 rounded-full bg-emerald-500"
                    aria-hidden
                  />
                  {t("detail.instructions")}
                </h3>
                <p className="mt-4 max-w-3xl font-serif text-lg font-semibold italic leading-8 text-emerald-900">
                  {selected.instructions || "—"}
                </p>
              </div>

              <div className="glass-card rounded-2xl p-4 md:p-6">
                <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-lg font-semibold text-foreground">
                  {t("detail.questions")}
                  <span className="font-sans text-sm font-medium text-muted-foreground">
                    {t("detail.questionCount", {
                      count: selectedQuestions.length,
                    })}
                  </span>
                </h3>
                {isSnapshotLoading ? (
                  <p className="mt-3 font-sans text-sm text-muted-foreground">
                    {t("states.loading")}
                  </p>
                ) : snapshotUnavailable ? (
                  <p className="mt-3 font-sans text-sm text-muted-foreground">
                    {t("versions.snapshotUnavailable")}
                  </p>
                ) : selectedQuestions.length === 0 ? (
                  <p className="mt-3 font-sans text-sm text-muted-foreground">
                    {t("detail.noQuestions")}
                  </p>
                ) : (
                  <ol className="mt-4 flex flex-col gap-3">
                    {selectedQuestions.map((question, index) => {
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
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function VersionMetric({ label, value }: { label: string; value: string }) {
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
