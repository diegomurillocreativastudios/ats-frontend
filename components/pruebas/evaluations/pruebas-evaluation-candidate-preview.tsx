"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { ApplicanTreeLogo } from "@/components/branding/ApplicanTreeLogo"
import { QuestionCandidatePreview } from "@/components/pruebas/questions/question-candidate-preview"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import {
  getAssessmentApiErrorCode,
  getAssessmentTestDetail,
  type AssessmentQuestionView,
  type AssessmentTestView,
  type AssessmentVersionView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  resolveCurrentVersion,
  resolveQuestionsForVersion,
} from "@/lib/pruebas/evaluations"
import { formatDurationMinutes } from "@/lib/pruebas/formatters"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import { publicOpportunitiesTheme as theme } from "@/lib/public-opportunities-theme"

interface PruebasEvaluationCandidatePreviewProps {
  testId: string
}

const LINK_CLASS = theme.navAction
const SECONDARY_BUTTON_CLASS = `${theme.navAction} min-h-11`
const PRIMARY_BUTTON_CLASS = `${theme.cta} min-h-11`
const STEP_HEADING_CLASS =
  "font-display text-4xl font-bold leading-[1.08] tracking-tight text-balance text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre sm:text-5xl"
const QUESTION_HEADING_CLASS =
  "font-display text-2xl font-bold tracking-tight text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre"

type PreviewPhase = "intro" | "question" | "close"

function orderPreviewQuestions(
  version: AssessmentVersionView | null,
  questions: readonly AssessmentQuestionView[],
): AssessmentQuestionView[] {
  if (questions.length === 0) return []
  if (!version || version.questionIds.length === 0) return [...questions]
  const ordered = resolveQuestionsForVersion(version, questions)
  return ordered.length > 0 ? ordered : [...questions]
}

function PreviewCanvas({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-ats-warm-white text-foreground">
      <div className={theme.heroGradient} aria-hidden />
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-[580px] ${theme.radialHero}`}
        aria-hidden
      />
      <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 md:px-6 md:py-12">
        {children}
      </div>
    </div>
  )
}

function BrandBar({ action }: { action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <ApplicanTreeLogo className="h-14 w-auto shrink-0 sm:h-16 md:h-[4.5rem]" />
      {action ?? null}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${theme.panelAccent} rounded-2xl px-4 py-4`}>
      <p className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-bold text-foreground">{value}</p>
    </div>
  )
}

export function PruebasEvaluationCandidatePreview({
  testId,
}: PruebasEvaluationCandidatePreviewProps) {
  const t = useTranslations("PruebasPortal.evaluations")

  const [test, setTest] = useState<AssessmentTestView | null>(null)
  const [versions, setVersions] = useState<AssessmentVersionView[]>([])
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [phase, setPhase] = useState<PreviewPhase>("intro")
  const [questionIndex, setQuestionIndex] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setErrorCode(null)
    try {
      const detail = await getAssessmentTestDetail(testId)
      setTest(detail.test)
      setVersions(detail.versions)
      setQuestions(detail.currentQuestions)
    } catch (error) {
      setTest(null)
      const code = getAssessmentApiErrorCode(error)
      setErrorCode(code === "not_found" ? "not_found" : "load_error")
    } finally {
      setIsLoading(false)
    }
  }, [testId])

  useEffect(() => {
    setPhase("intro")
    setQuestionIndex(0)
    void load()
  }, [load])

  const currentVersion = useMemo(
    () => resolveCurrentVersion(versions, testId),
    [versions, testId],
  )

  const orderedQuestions = useMemo(
    () => orderPreviewQuestions(currentVersion, questions),
    [currentVersion, questions],
  )

  const currentQuestion = orderedQuestions[questionIndex] ?? null
  const showQuestion = phase === "question" && currentQuestion !== null
  const canGoBack = test?.kind !== "psychometric"
  const headingKey = showQuestion
    ? `question-${questionIndex}`
    : phase === "close"
      ? "close"
      : "intro"

  useEffect(() => {
    if (isLoading || !test) return
    headingRef.current?.focus()
  }, [headingKey, isLoading, test])

  const handleStart = useCallback(() => {
    setQuestionIndex(0)
    setPhase("question")
  }, [])

  const handleNext = useCallback(() => {
    if (questionIndex >= orderedQuestions.length - 1) {
      setPhase("close")
      return
    }
    setQuestionIndex(questionIndex + 1)
  }, [orderedQuestions.length, questionIndex])

  const handlePrevious = useCallback(() => {
    if (questionIndex <= 0) {
      setPhase("intro")
      setQuestionIndex(0)
      return
    }
    setQuestionIndex(questionIndex - 1)
  }, [questionIndex])

  const handleRestart = useCallback(() => {
    setQuestionIndex(0)
    setPhase("intro")
  }, [])

  if (isLoading) {
    return (
      <PreviewCanvas>
        <BrandBar />
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={4} />
      </PreviewCanvas>
    )
  }

  if (errorCode === "not_found" || (!test && errorCode)) {
    const isNotFound = errorCode === "not_found"
    return (
      <PreviewCanvas>
        <BrandBar />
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
              className={LINK_CLASS}
            >
              {t("states.backToList")}
            </Link>
          }
        />
      </PreviewCanvas>
    )
  }

  if (!test) {
    return null
  }

  return (
    <PreviewCanvas>
      <BrandBar
        action={
          <Link
            href={`${PRUEBAS_HOME_HREF}/evaluaciones/${test.id}`}
            className={LINK_CLASS}
          >
            {t("actions.view")}
          </Link>
        }
      />

      {phase === "close" ? (
        <header className="flex flex-col items-start gap-6">
          <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
            {t("candidatePreview.closeTitle")}
          </h1>
          <p className="max-w-2xl font-sans text-base leading-7 text-muted-foreground">
            {t("candidatePreview.closeDescription")}
          </p>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={handleRestart}
          >
            {t("candidatePreview.restart")}
          </button>
        </header>
      ) : showQuestion && currentQuestion ? (
        <section className="flex flex-col gap-6" aria-labelledby="pruebas-candidate-preview-question">
          <h1
            ref={headingRef}
            id="pruebas-candidate-preview-question"
            tabIndex={-1}
            className={QUESTION_HEADING_CLASS}
          >
            {t("candidatePreview.progress", {
              current: questionIndex + 1,
              total: orderedQuestions.length,
            })}
          </h1>
          <div className={`${theme.panel} rounded-2xl p-4 md:p-6`}>
            <QuestionCandidatePreview
              question={currentQuestion}
              showHint={false}
            />
          </div>
          <div
            className={`flex flex-wrap items-center gap-3 ${
              canGoBack ? "justify-between" : "justify-end"
            }`}
          >
            {canGoBack ? (
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                onClick={handlePrevious}
              >
                {t("candidatePreview.previous")}
              </button>
            ) : null}
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              onClick={handleNext}
            >
              {t("candidatePreview.next")}
            </button>
          </div>
        </section>
      ) : (
        <>
          <header className="flex flex-col gap-6">
            <h1 ref={headingRef} tabIndex={-1} className={STEP_HEADING_CLASS}>
              {test.title}
            </h1>
            {test.description ? (
              <p className="font-sans text-base leading-7 text-muted-foreground">
                {test.description}
              </p>
            ) : null}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Stat
                label={t("detail.duration")}
                value={
                  currentVersion
                    ? t("detail.durationValue", {
                        minutes: formatDurationMinutes(
                          currentVersion.durationMinutes,
                        ),
                      })
                    : "—"
                }
              />
              <Stat
                label={t("detail.maxAttempts")}
                value={currentVersion ? String(currentVersion.maxAttempts) : "—"}
              />
              <Stat
                label={t("detail.questions")}
                value={String(orderedQuestions.length)}
              />
            </div>
            <p className="font-sans text-sm text-muted-foreground">
              {t("candidatePreview.notice")}
            </p>
            {test.kind === "psychometric" ? (
              <p className="font-sans text-base leading-7 text-foreground">
                {t("candidatePreview.psychometricNotice")}
              </p>
            ) : null}
          </header>

          {currentVersion ? (
            <section
              aria-labelledby="pruebas-candidate-preview-config"
              className={`${theme.panel} rounded-2xl p-5 md:p-6`}
            >
              <h2
                id="pruebas-candidate-preview-config"
                className="font-display text-lg font-semibold text-foreground"
              >
                {t("detail.instructions")}
              </h2>
              <p className="mt-3 font-sans text-base leading-7 text-foreground">
                {currentVersion.instructions || "—"}
              </p>
            </section>
          ) : null}

          {orderedQuestions.length === 0 ? (
            <div className={`${theme.panel} rounded-2xl`}>
              <EmptyState
                title={t("candidatePreview.emptyQuestions")}
                description={t("detail.noQuestions")}
              />
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={handleStart}
              >
                {t("candidatePreview.start")}
              </button>
            </div>
          )}
        </>
      )}
    </PreviewCanvas>
  )
}
