"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"

import { QuestionFormFields } from "@/components/pruebas/questions/question-form-fields"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  createQuestionForTest,
  getAssessmentQuestionHttpStatus,
  getQuestionForTest,
  updateQuestionForTest,
} from "@/lib/api/recruiter-assessments-questions"
import {
  BANK_QUESTION_KINDS,
  blankQuestion,
  isQuestionValid,
  normalizeQuestionForSave,
  questionsEqual,
  validateQuestion,
  type QuestionFieldErrors,
} from "@/lib/pruebas/question-editor"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import type { MockQuestion } from "@/lib/pruebas/types"

type PruebasQuestionEditorProps = {
  mode: "create" | "edit"
  questionId?: string
}

export function PruebasQuestionEditor({
  mode,
  questionId,
}: PruebasQuestionEditorProps) {
  const t = useTranslations("PruebasPortal.questionsBank")
  const router = useRouter()
  const searchParams = useSearchParams()
  const testId = searchParams.get("testId")?.trim() ?? ""

  const listHref = testId
    ? `${PRUEBAS_HOME_HREF}/preguntas?testId=${encodeURIComponent(testId)}`
    : `${PRUEBAS_HOME_HREF}/preguntas`

  const [form, setForm] = useState<MockQuestion>(() =>
    blankQuestion("single_choice"),
  )
  const [baseline, setBaseline] = useState<MockQuestion | null>(null)
  const [isLoading, setIsLoading] = useState(mode === "edit" && Boolean(testId))
  const [loadError, setLoadError] = useState<"not_found" | "load" | null>(null)
  const [fieldErrors, setFieldErrors] = useState<QuestionFieldErrors>({})
  const [isSaving, setIsSaving] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const isDirty = useMemo(() => {
    if (!baseline) return mode === "create" && form.prompt.trim().length > 0
    return !questionsEqual(form, baseline)
  }, [baseline, form, mode])

  const load = useCallback(async () => {
    if (mode !== "edit" || !questionId || !testId) return
    setIsLoading(true)
    setLoadError(null)
    try {
      const question = await getQuestionForTest(testId, questionId)
      setForm(question)
      setBaseline(question)
    } catch (error) {
      if (getAssessmentQuestionHttpStatus(error) === 404) {
        setLoadError("not_found")
      } else {
        setLoadError("load")
      }
    } finally {
      setIsLoading(false)
    }
  }, [mode, questionId, testId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (mode === "create") {
      const blank = blankQuestion("single_choice")
      setForm(blank)
      setBaseline(blank)
    }
  }, [mode])

  const handleCancel = () => {
    if (isDirty) {
      setShowDiscardConfirm(true)
      return
    }
    router.push(listHref)
  }

  const handleSave = async () => {
    if (!testId) return
    const errors = validateQuestion(form)
    setFieldErrors(errors)
    if (!isQuestionValid(form)) return
    setIsSaving(true)
    setSaveError(null)
    try {
      const payload = normalizeQuestionForSave(form)
      const savedQuery = `testId=${encodeURIComponent(testId)}&saved=1`
      if (mode === "create") {
        await createQuestionForTest(testId, payload)
        router.push(`${PRUEBAS_HOME_HREF}/preguntas?${savedQuery}`)
        return
      }
      if (questionId) {
        const updated = await updateQuestionForTest(
          testId,
          questionId,
          payload,
        )
        const cloned = updated.id !== questionId
        router.push(
          cloned
            ? `${PRUEBAS_HOME_HREF}/preguntas?${savedQuery}&cloned=1`
            : `${PRUEBAS_HOME_HREF}/preguntas?${savedQuery}`,
        )
        return
      }
    } catch (error) {
      const status = getAssessmentQuestionHttpStatus(error)
      setSaveError(
        status === 403 || status === 400 || status === 409
          ? getApiErrorMessage(error) || t("toasts.error")
          : t("toasts.error"),
      )
      setIsSaving(false)
    }
  }

  if (!testId) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <EmptyState
          title={t("states.missingTestTitle")}
          description={t("states.missingTestDescription")}
          action={
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => router.push(`${PRUEBAS_HOME_HREF}/preguntas`)}
            >
              {t("actions.backToList")}
            </Button>
          }
        />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-question-editor"
          title={mode === "create" ? t("createTitle") : t("editTitle")}
          description={t("editorDescription")}
        />
        <p className="sr-only" role="status">
          {t("states.loading")}
        </p>
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (loadError === "not_found") {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <EmptyState
          title={t("states.notFoundTitle")}
          description={t("states.notFoundDescription")}
          action={
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => router.push(listHref)}
            >
              {t("actions.backToList")}
            </Button>
          }
        />
      </div>
    )
  }

  if (loadError === "load") {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <ErrorState
          title={t("states.errorTitle")}
          description={t("states.errorDescription")}
          action={
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => void load()}
            >
              {t("states.retry")}
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      <PortalPageHeader
        id="pruebas-question-editor"
        title={mode === "create" ? t("createTitle") : t("editTitle")}
        description={t("editorDescription")}
      />

      {mode === "edit" ? (
        <div
          role="status"
          className="rounded-xl border border-amber-700/30 bg-amber-50 px-4 py-3 font-sans text-sm text-foreground"
        >
          {t("publishedWarning")}
        </div>
      ) : null}

      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault()
          void handleSave()
        }}
        noValidate
      >
        <QuestionFormFields
          form={form}
          fieldErrors={fieldErrors}
          kinds={BANK_QUESTION_KINDS}
          onChange={(next) => {
            setForm(next)
            if (next.kind !== form.kind) setFieldErrors({})
          }}
          actions={
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={isSaving}
                onClick={handleCancel}
              >
                {t("actions.cancel")}
              </Button>
              <Button
                type="submit"
                variant="primary"
                className="min-h-11"
                loading={isSaving}
                disabled={isSaving}
              >
                {t("actions.save")}
              </Button>
            </div>
          }
        />
      </form>

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title={t("discard.title")}
        description={t("discard.description")}
        confirmLabel={t("discard.confirm")}
        cancelLabel={t("discard.cancel")}
        onConfirm={() => {
          setShowDiscardConfirm(false)
          router.push(listHref)
        }}
        onClose={() => setShowDiscardConfirm(false)}
      />

      <Snackbar
        open={saveError !== null}
        variant="error"
        message={saveError ?? ""}
        onClose={() => setSaveError(null)}
      />
    </div>
  )
}

