"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"

import { EditTemplateModal } from "@/components/pruebas/library/edit-template-modal"
import {
  LIBRARY_FILLED_ACTION_CLASS,
  LIBRARY_OUTLINE_ACTION_CLASS,
} from "@/components/pruebas/library/library-styles"
import { UseTemplateModal } from "@/components/pruebas/library/use-template-modal"
import { AssessmentTypeBadge } from "@/components/pruebas/shared/assessment-type-badge"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { IpipBadges } from "@/components/pruebas/shared/ipip-badges"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import { useCurrentUser } from "@/hooks/useCurrentUser"
import {
  canManageTemplate,
  deleteAssessmentTemplate,
  getAssessmentTemplateDetail,
  isCatalogTemplate,
  resolveTemplateErrorMessage,
} from "@/lib/api/recruiter-assessments-templates"
import type {
  AssessmentQuestionView,
  AssessmentTestView,
} from "@/lib/api/recruiter-assessments-tests"
import { questionPointsOrDimension } from "@/lib/pruebas/evaluations"
import { formatMockDate } from "@/lib/pruebas/formatters"
import { isIpipCatalogTemplate } from "@/lib/pruebas/ipip"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import { isAdminRole } from "@/lib/roles"

interface PruebasTemplateDetailProps {
  templateId: string
}

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

export function PruebasTemplateDetail({
  templateId,
}: PruebasTemplateDetailProps) {
  const t = useTranslations("PruebasPortal.library")
  const tEval = useTranslations("PruebasPortal.evaluations")
  const locale = useLocale()
  const router = useRouter()
  const { user } = useCurrentUser()
  const isAdmin = isAdminRole(user?.role)

  const [template, setTemplate] = useState<AssessmentTestView | null>(null)
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isNotFound, setIsNotFound] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [isUsing, setIsUsing] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const load = useCallback(async () => {
    setIsLoading(true)
    setIsNotFound(false)
    setErrorMessage(null)
    try {
      const detail = await getAssessmentTemplateDetail(templateId)
      setTemplate(detail.test)
      setQuestions(detail.currentQuestions)
    } catch (error) {
      setTemplate(null)
      const status =
        typeof error === "object" && error !== null && "status" in error
          ? (error as { status?: unknown }).status
          : null
      // 404 also covers templates owned by another company.
      if (status === 404) setIsNotFound(true)
      else setErrorMessage(resolveTemplateErrorMessage(error, t))
    } finally {
      setIsLoading(false)
    }
  }, [templateId, t])

  useEffect(() => {
    void load()
  }, [load])

  const backHref = `${PRUEBAS_HOME_HREF}/biblioteca`

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      await deleteAssessmentTemplate(templateId)
      router.push(backHref)
    } catch (error) {
      setIsDeleteOpen(false)
      setSnackbar({
        open: true,
        variant: "error",
        message: resolveTemplateErrorMessage(error, t),
      })
    } finally {
      setIsDeleting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-template-detail" title={t("title")} />
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={6} />
      </div>
    )
  }

  if (!template) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader id="pruebas-template-detail" title={t("title")} />
        <ErrorState
          title={
            isNotFound ? t("states.notFoundTitle") : t("states.errorTitle")
          }
          description={
            isNotFound
              ? t("states.notFoundDescription")
              : (errorMessage ?? t("states.errorDescription"))
          }
          action={
            <Link href={backHref} className={LIBRARY_OUTLINE_ACTION_CLASS}>
              {t("actions.back")}
            </Link>
          }
        />
      </div>
    )
  }

  const canManage = canManageTemplate(template, isAdmin)
  const level = template.seniority
    ? t(`seniority.${template.seniority}` as "seniority.Mid")
    : null
  const metaChips = [
    template.area,
    template.roleTitle,
    level,
    template.language?.toUpperCase(),
  ].filter((value): value is string => Boolean(value))

  return (
    <div className="flex flex-col gap-8 px-4 py-6 md:px-6 lg:px-8">
      <header className="glass-card flex flex-col gap-6 rounded-2xl p-5 md:flex-row md:items-start md:justify-between md:p-7">
        <div className="min-w-0 flex-1">
          <Link
            href={backHref}
            className="font-sans text-xs font-medium uppercase tracking-[0.16em] text-emerald-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          >
            {t("actions.back")}
          </Link>
          <h1
            id="pruebas-template-detail"
            className="mt-2 font-display text-3xl font-semibold leading-tight tracking-tight text-foreground"
          >
            {template.title}
          </h1>
          {template.description ? (
            <p className="mt-2 max-w-3xl font-sans text-base leading-7 text-muted-foreground">
              {template.description}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <AssessmentTypeBadge
              kind={template.kind}
              label={t(`kind.${template.kind}`)}
            />
            {isIpipCatalogTemplate(template) ? (
              <IpipBadges variant="template" />
            ) : isCatalogTemplate(template) ? (
              <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900">
                {t("table.catalogBadge")}
              </span>
            ) : null}
            {metaChips.map((chip) => (
              <span
                key={chip}
                className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-1 font-sans text-xs font-medium text-foreground"
              >
                {chip}
              </span>
            ))}
          </div>
          {template.updatedAt ? (
            <p className="mt-3 font-sans text-xs text-muted-foreground">
              {t("table.updatedAt")}: {formatMockDate(template.updatedAt, locale)}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            className={LIBRARY_FILLED_ACTION_CLASS}
            onClick={() => setIsUsing(true)}
          >
            {t("actions.useTemplate")}
          </button>
          {canManage ? (
            <>
              <button
                type="button"
                className={LIBRARY_OUTLINE_ACTION_CLASS}
                onClick={() => setIsEditing(true)}
              >
                {t("actions.edit")}
              </button>
              <button
                type="button"
                className={`${LIBRARY_OUTLINE_ACTION_CLASS} text-red-700`}
                onClick={() => setIsDeleteOpen(true)}
              >
                {t("actions.delete")}
              </button>
            </>
          ) : null}
        </div>
      </header>

      <p className="rounded-xl border border-emerald-200 bg-ats-arena px-4 py-3 font-sans text-sm text-foreground">
        {t("preview.readOnly")}
      </p>

      <section
        aria-labelledby="pruebas-template-questions"
        className="glass-card rounded-2xl p-4 md:p-6"
      >
        <h2
          id="pruebas-template-questions"
          className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-display text-lg font-semibold text-foreground"
        >
          {t("preview.questions")}
          <span className="font-sans text-sm font-medium text-muted-foreground">
            {t("preview.questionCount", { count: questions.length })}
          </span>
        </h2>
        {questions.length === 0 ? (
          <p className="mt-3 font-sans text-sm text-muted-foreground">
            {t("preview.noQuestions")}
          </p>
        ) : (
          <ol className="mt-4 flex flex-col gap-3">
            {questions.map((question, index) => (
              <TemplateQuestionItem
                key={question.id}
                index={index + 1}
                question={question}
                kindLabel={tEval(`questionKind.${question.kind}`)}
                t={t}
              />
            ))}
          </ol>
        )}
      </section>

      <UseTemplateModal
        template={isUsing ? template : null}
        onClose={() => setIsUsing(false)}
        onUsed={(testId, result) => {
          setIsUsing(false)
          router.push(
            result?.linked
              ? `${PRUEBAS_HOME_HREF}/evaluaciones/${testId}`
              : `${PRUEBAS_HOME_HREF}/evaluaciones/${testId}/editar${
                  result?.linkVacancyId
                    ? `?vincular=${encodeURIComponent(result.linkVacancyId)}`
                    : ""
                }`,
          )
        }}
      />
      <EditTemplateModal
        template={isEditing ? template : null}
        onClose={() => setIsEditing(false)}
        onUpdated={() => {
          setIsEditing(false)
          setSnackbar({
            open: true,
            variant: "success",
            message: t("toasts.updated"),
          })
          void load()
        }}
      />
      <ConfirmDialog
        isOpen={isDeleteOpen}
        title={t("confirmDelete.title")}
        description={t("confirmDelete.description")}
        confirmLabel={t("confirmDelete.confirm")}
        cancelLabel={t("confirmDelete.cancel")}
        onConfirm={() => void handleDelete()}
        onClose={() => {
          if (!isDeleting) setIsDeleteOpen(false)
        }}
        isConfirmLoading={isDeleting}
      />
      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </div>
  )
}

interface TemplateQuestionItemProps {
  index: number
  question: AssessmentQuestionView
  kindLabel: string
  t: ReturnType<typeof useTranslations>
}

function TemplateQuestionItem({
  index,
  question,
  kindLabel,
  t,
}: TemplateQuestionItemProps) {
  const meta = questionPointsOrDimension(question)
  const options = "options" in question ? question.options : []
  const correctIds = new Set<string>(
    "correctOptionIds" in question
      ? question.correctOptionIds
      : "correctOptionId" in question
        ? [question.correctOptionId]
        : [],
  )

  return (
    <li className="flex gap-3 rounded-2xl border border-border bg-background/70 p-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-vo-purple/15 font-display text-sm font-semibold text-emerald-900">
        {index}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-sans text-sm font-medium leading-6 text-foreground">
          {question.prompt}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <span className="inline-flex items-center rounded-full border border-vo-purple/30 bg-vo-purple/10 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900">
            {kindLabel}
          </span>
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-ats-arena px-2.5 py-1 font-sans text-xs font-medium text-foreground">
            {typeof meta === "number"
              ? t("preview.points", { points: meta })
              : t("preview.dimension", { dimension: meta })}
          </span>
        </div>
        {options.length > 0 ? (
          <ul className="mt-3 flex list-none flex-col gap-1.5 pl-0">
            {options.map((option) => (
              <li
                key={option.id}
                className="flex items-center gap-2 font-sans text-sm text-foreground"
              >
                <span aria-hidden className="text-muted-foreground">
                  •
                </span>
                <span>{option.label}</span>
                {correctIds.has(option.id) ? (
                  <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-sans text-xs font-medium text-emerald-900">
                    {t("preview.correct")}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  )
}
