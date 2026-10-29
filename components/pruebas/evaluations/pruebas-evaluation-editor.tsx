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
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Check, ChevronDown, ChevronUp, Eye, Pencil, Plus, Trash2 } from "lucide-react"

import { QuestionFormFields } from "@/components/pruebas/questions/question-form-fields"
import { QuestionCandidatePreview } from "@/components/pruebas/questions/question-candidate-preview"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  createAssessmentQuestion,
  createAssessmentTest,
  deleteAssessmentQuestion,
  getAssessmentApiErrorCode,
  getAssessmentTestDetail,
  getAssessmentVersionSnapshot,
  openAssessmentTestDraft,
  publishAssessmentTest,
  reorderAssessmentQuestions,
  resolveAssessmentErrorMessage,
  resolveVersionQuestionOrderIds,
  updateAssessmentTest,
  type AssessmentQuestionView,
  type AssessmentTestView,
  type AssessmentVersionView,
} from "@/lib/api/recruiter-assessments-tests"
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies"
import { PORTAL_ASSESSMENT_KIND } from "@/lib/pruebas/assessment-kind"
import {
  ATTEMPTS_MAX,
  ATTEMPTS_MIN,
  DEMO_EXPIRY_DAYS,
  DESCRIPTION_MAX,
  DURATION_MAX,
  DURATION_MIN,
  EDITOR_STEPS,
  TECHNICAL_QUESTION_KINDS,
  type CompanySelection,
  TITLE_MAX,
  emptyEditorForm,
  formsEqual,
  isQuestionCompatible,
  isStepValid,
  nextPublishedVersionNumber,
  removeQuestionId,
  reorderQuestionIds,
  totalTechnicalPoints,
  uniqueDimensions,
  validateStep,
  type EditorFieldErrorKey,
  type EditorStepId,
  type EvaluationEditorForm,
  type StepFieldErrors,
} from "@/lib/pruebas/evaluation-editor"
import { resolveCurrentVersion } from "@/lib/pruebas/evaluations"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import {
  blankQuestion,
  isQuestionValid,
  normalizeQuestionForSave,
  questionsEqual,
  validateQuestion,
  type QuestionFieldErrors,
} from "@/lib/pruebas/question-editor"
import type { MockQuestion } from "@/lib/pruebas/types"

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const TEXTAREA_CLASS =
  "min-h-24 w-full rounded-md border border-border bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

type SnackbarState = {
  open: boolean
  variant: "success" | "error"
  message: string
}

type QuestionDialogState = {
  mode: "create" | "edit"
  draft: MockQuestion
  baseline: MockQuestion
}

export interface EvaluationPersistNotice {
  published: boolean
}

interface PruebasEvaluationEditorProps {
  mode: "create" | "edit"
  testId?: string
  presentation?: "page" | "modal"
  onRequestClose?: () => void
  onPersisted?: (notice: EvaluationPersistNotice) => void
}

const FIELD_ERROR_ORDER: EditorFieldErrorKey[] = [
  "titleRequired",
  "titleTooLong",
  "descriptionRequired",
  "descriptionTooLong",
  "companyRequired",
  "kindRequired",
  "instructionsRequired",
  "durationInvalid",
  "attemptsInvalid",
  "questionsRequired",
  "questionsIncompatible",
]

function fieldErrorMessage(
  key: EditorFieldErrorKey,
  t: ReturnType<typeof useTranslations>,
): string {
  switch (key) {
    case "titleTooLong":
      return t("errors.titleTooLong", { max: TITLE_MAX })
    case "descriptionTooLong":
      return t("errors.descriptionTooLong", { max: DESCRIPTION_MAX })
    case "durationInvalid":
      return t("errors.durationInvalid", {
        min: DURATION_MIN,
        max: DURATION_MAX,
      })
    case "attemptsInvalid":
      return t("errors.attemptsInvalid", {
        min: ATTEMPTS_MIN,
        max: ATTEMPTS_MAX,
      })
    default:
      return t(`errors.${key}`)
  }
}

function validationToastMessage(
  errors: StepFieldErrors,
  t: ReturnType<typeof useTranslations>,
): string {
  return FIELD_ERROR_ORDER.filter((key) => errors[key])
    .map((key) => fieldErrorMessage(key, t))
    .join(" ")
}

export function PruebasEvaluationEditor({
  mode,
  testId: initialTestId,
  presentation = "page",
  onRequestClose,
  onPersisted,
}: PruebasEvaluationEditorProps) {
  const t = useTranslations("PruebasPortal.evaluations.editor")
  const tEval = useTranslations("PruebasPortal.evaluations")
  const tBank = useTranslations("PruebasPortal.questionsBank")
  const router = useRouter()

  const [isBooting, setIsBooting] = useState(true)
  const [bootError, setBootError] = useState<"not_found" | "load" | null>(null)
  const [testId, setTestId] = useState<string | null>(
    mode === "edit" ? (initialTestId ?? null) : null,
  )
  const [test, setTest] = useState<AssessmentTestView | null>(null)
  const [versions, setVersions] = useState<AssessmentVersionView[]>([])
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>([])
  const [form, setForm] = useState<EvaluationEditorForm>(emptyEditorForm())
  const [savedSnapshot, setSavedSnapshot] = useState<EvaluationEditorForm>(
    emptyEditorForm(),
  )
  const [step, setStep] = useState<EditorStepId>("info")
  const [isSaving, setIsSaving] = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [showPublishConfirm, setShowPublishConfirm] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [questionDialog, setQuestionDialog] = useState<QuestionDialogState | null>(
    null,
  )
  const [questionErrors, setQuestionErrors] = useState<QuestionFieldErrors>({})
  const [showQuestionDiscard, setShowQuestionDiscard] = useState(false)
  const [previewQuestion, setPreviewQuestion] = useState<MockQuestion | null>(null)
  const serverQuestionIdsRef = useRef<Set<string>>(new Set())
  const questionsRef = useRef(questions)
  questionsRef.current = questions
  const needsOpenDraftRef = useRef(false)
  const [awaitingClone, setAwaitingClone] = useState(false)
  const [isCloning, setIsCloning] = useState(false)
  const [isMutatingQuestion, setIsMutatingQuestion] = useState(false)
  const [companyOptions, setCompanyOptions] = useState<RecruiterCompanyOption[]>(
    [],
  )
  const [ownerCompanyId, setOwnerCompanyId] = useState("")
  const [snackbar, setSnackbar] = useState<SnackbarState>({
    open: false,
    variant: "success",
    message: "",
  })

  const showToast = useCallback(
    (variant: "success" | "error", message: string) => {
      setSnackbar({ open: true, variant, message })
    },
    [],
  )

  const reportValidationErrors = useCallback(
    (errors: StepFieldErrors) => {
      const message = validationToastMessage(errors, t)
      if (!message) return
      showToast("error", message)
    },
    [showToast, t],
  )

  const hydrateFromDetail = useCallback(
    (detail: {
      test: AssessmentTestView
      versions: AssessmentVersionView[]
      currentQuestions: AssessmentQuestionView[]
    }) => {
      const current = resolveCurrentVersion(detail.versions, detail.test.id)
      const localQuestions = questionsRef.current
      const keepLocal =
        detail.currentQuestions.length === 0 &&
        localQuestions.some((question) => question.prompt.trim().length > 0)
      const storedQuestions =
        detail.currentQuestions.length > 0
          ? detail.currentQuestions
          : keepLocal
            ? localQuestions
            : []
      const questionIds =
        storedQuestions.length > 0
          ? storedQuestions.map((question) => question.id)
          : current
            ? [...current.questionIds]
            : []
      const nextForm: EvaluationEditorForm = {
        title: detail.test.title,
        description: detail.test.description,
        kind: PORTAL_ASSESSMENT_KIND,
        instructions: current?.instructions ?? "",
        durationMinutes: current?.durationMinutes ?? 45,
        maxAttempts: current?.maxAttempts ?? 1,
        questionIds,
      }
      setTest(detail.test)
      setTestId(detail.test.id)
      setVersions(detail.versions)
      setQuestions(storedQuestions)
      if (!keepLocal) {
        serverQuestionIdsRef.current = new Set(
          storedQuestions.map((question) => question.id),
        )
      }
      setForm(nextForm)
      setSavedSnapshot(nextForm)
    },
    [],
  )

  const adoptDetail = useCallback(
    async (
      detail: {
        test: AssessmentTestView
        versions: AssessmentVersionView[]
        currentQuestions: AssessmentQuestionView[]
      },
      isCancelled: () => boolean = () => false,
    ) => {
      const keepLocal =
        detail.currentQuestions.length === 0 &&
        questionsRef.current.some((question) => question.prompt.trim().length > 0)
      hydrateFromDetail(detail)
      if (isCancelled() || detail.currentQuestions.length > 0 || keepLocal) return
      const current = resolveCurrentVersion(detail.versions, detail.test.id)
      if (!current || current.questionIds.length === 0) return
      try {
        const snapshot = await getAssessmentVersionSnapshot(
          detail.test.id,
          current.id,
        )
        if (isCancelled() || snapshot.questions.length === 0) return
        const ids = snapshot.questions.map((question) => question.id)
        setQuestions(snapshot.questions)
        serverQuestionIdsRef.current = new Set(ids)
        setForm((formState) => ({ ...formState, questionIds: ids }))
        setSavedSnapshot((saved) => ({ ...saved, questionIds: ids }))
      } catch {
        // The version ids stay without bodies. The row does not invent a prompt.
      }
    },
    [hydrateFromDetail],
  )

  useEffect(() => {
    let cancelled = false

    async function bootCreate() {
      setIsBooting(true)
      setBootError(null)
      setQuestions([])
      serverQuestionIdsRef.current = new Set()
      try {
        const companies = await listRecruiterCompanies()
        if (cancelled) return
        setCompanyOptions(companies)
        setOwnerCompanyId(companies.length > 1 ? (companies[0]?.id ?? "") : "")
        setIsBooting(false)
      } catch {
        if (cancelled) return
        setCompanyOptions([])
        setOwnerCompanyId("")
        setBootError("load")
        setIsBooting(false)
      }
    }

    async function bootEdit() {
      needsOpenDraftRef.current = false
      if (!initialTestId) {
        setBootError("not_found")
        setIsBooting(false)
        return
      }
      setIsBooting(true)
      setBootError(null)
      try {
        const detail = await getAssessmentTestDetail(initialTestId)
        if (cancelled) return
        if (detail.test.lifecycleStatus === "archived") {
          setBootError("not_found")
          setIsBooting(false)
          return
        }
        if (
          detail.test.lifecycleStatus === "published" &&
          !detail.openDraft
        ) {
          if (presentation === "modal") {
            needsOpenDraftRef.current = true
            await adoptDetail(detail, () => cancelled)
            if (cancelled) return
            setIsBooting(false)
            return
          }
          setTest(detail.test)
          setVersions(detail.versions)
          setQuestions(detail.currentQuestions)
          setAwaitingClone(true)
          setIsBooting(false)
          return
        }
        await adoptDetail(detail, () => cancelled)
        if (cancelled) return
        setIsBooting(false)
      } catch (error) {
        if (cancelled) return
        const code = getAssessmentApiErrorCode(error)
        setBootError(code === "not_found" ? "not_found" : "load")
        setIsBooting(false)
      }
    }

    if (mode === "create") {
      void bootCreate()
    } else {
      void bootEdit()
    }

    return () => {
      cancelled = true
    }
  }, [adoptDetail, initialTestId, mode, presentation])

  const stepIndex = EDITOR_STEPS.indexOf(step)
  const nextVersion = useMemo(
    () => (testId ? nextPublishedVersionNumber(versions, testId) : 1),
    [testId, versions],
  )

  const attachedQuestions = useMemo(() => {
    const byId = new Map(questions.map((question) => [question.id, question]))
    return form.questionIds
      .map((id) => byId.get(id))
      .filter((question): question is MockQuestion => Boolean(question))
  }, [form.questionIds, questions])

  const isDirty = !formsEqual(form, savedSnapshot)

  const companySelection = useMemo((): CompanySelection | undefined => {
    if (mode !== "create" || testId || companyOptions.length <= 1) return undefined
    return { requireCompany: true, ownerCompanyId }
  }, [companyOptions.length, mode, ownerCompanyId, testId])

  const patchForm = useCallback((patch: Partial<EvaluationEditorForm>) => {
    setForm((current) => ({ ...current, ...patch }))
  }, [])

  const handleCloneConfirm = useCallback(async () => {
    if (!initialTestId) return
    setIsCloning(true)
    try {
      const detail = await openAssessmentTestDraft(initialTestId)
      await adoptDetail(detail)
      setAwaitingClone(false)
      showToast("success", t("toasts.cloned"))
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
    } finally {
      setIsCloning(false)
    }
  }, [adoptDetail, initialTestId, showToast, t, tEval])

  const ensureOpenDraft = useCallback(async (): Promise<boolean> => {
    if (!needsOpenDraftRef.current) return true
    const id = initialTestId ?? testId
    if (!id) return true
    try {
      await openAssessmentTestDraft(id)
      needsOpenDraftRef.current = false
      return true
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
      return false
    }
  }, [initialTestId, showToast, tEval, testId])

  const persistDraft = useCallback(async (): Promise<string | null> => {
    setIsSaving(true)
    try {
      const opened = await ensureOpenDraft()
      if (!opened) return null
      const content = {
        title: form.title.trim(),
        description: form.description.trim(),
        kind: PORTAL_ASSESSMENT_KIND,
        instructions: form.instructions.trim(),
        durationMinutes: form.durationMinutes,
        maxAttempts: form.maxAttempts,
      }

      if (!testId) {
        const questionsToCreate = form.questionIds
          .map((questionId) =>
            questions.find((question) => question.id === questionId),
          )
          .filter((question): question is AssessmentQuestionView =>
            Boolean(question),
          )
        let detail = await createAssessmentTest({
          ...content,
          questions: questionsToCreate,
          ...(companyOptions.length > 1 && ownerCompanyId.trim()
            ? { ownerCompanyId: ownerCompanyId.trim() }
            : {}),
        })
        if (
          questionsToCreate.length > 0 &&
          detail.currentQuestions.length === 0
        ) {
          detail = await getAssessmentTestDetail(detail.test.id)
        }
        if (
          questionsToCreate.length > 0 &&
          detail.currentQuestions.length === 0
        ) {
          throw new Error(
            "La evaluación se creó sin las preguntas enviadas. Revisa el borrador e inténtalo de nuevo.",
          )
        }
        await adoptDetail(detail)
        if (presentation !== "modal") {
          router.replace(
            `${PRUEBAS_HOME_HREF}/evaluaciones/${detail.test.id}/editar`,
          )
        }
        showToast("success", t("toasts.saved"))
        onPersisted?.({ published: false })
        return detail.test.id
      }

      const updated = await updateAssessmentTest(testId, content)
      const questionIds =
        mode === "create"
          ? await createLocalQuestions(testId)
          : form.questionIds
      if (mode === "edit") {
        const detail = await getAssessmentTestDetail(testId)
        setVersions(detail.versions)
      }
      setTest(updated)
      const snapshot: EvaluationEditorForm = {
        ...form,
        title: content.title,
        description: content.description,
        instructions: content.instructions,
        questionIds,
      }
      setForm(snapshot)
      setSavedSnapshot(snapshot)
      showToast("success", t("toasts.saved"))
      onPersisted?.({ published: false })
      return testId
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
      return null
    } finally {
      setIsSaving(false)
    }

    async function createLocalQuestions(id: string): Promise<string[]> {
      const known = new Set(serverQuestionIdsRef.current)
      const previousIds = savedSnapshot.questionIds.filter((questionId) =>
        known.has(questionId),
      )
      const byId = new Map(questions.map((question) => [question.id, question]))
      const previousVersionIds = resolveVersionQuestionOrderIds(
        previousIds,
        previousIds
          .map((questionId) => byId.get(questionId))
          .filter((question): question is AssessmentQuestionView =>
            Boolean(question),
          ),
      )
      const createdVersionIds: string[] = []
      let nextQuestions = [...questions]
      let nextIds = [...form.questionIds]

      for (const localId of form.questionIds) {
        if (serverQuestionIdsRef.current.has(localId)) continue
        const local = nextQuestions.find((question) => question.id === localId)
        if (!local) continue
        const created = await createAssessmentQuestion(id, local)
        serverQuestionIdsRef.current.add(created.id)
        createdVersionIds.push(created.versionQuestionId ?? created.id)
        nextQuestions = nextQuestions.map((question) =>
          question.id === localId ? created : question,
        )
        nextIds = nextIds.map((questionId) =>
          questionId === localId ? created.id : questionId,
        )
      }

      const desired = resolveVersionQuestionOrderIds(nextIds, nextQuestions)
      const expected = [...previousVersionIds, ...createdVersionIds]
      const sameOrder =
        desired.length === expected.length &&
        desired.every((value, index) => value === expected[index])
      if (!sameOrder && desired.length > 0) {
        await reorderAssessmentQuestions(id, desired)
      }
      setQuestions(nextQuestions)
      return nextIds
    }
  }, [
    companyOptions.length,
    ensureOpenDraft,
    adoptDetail,
    form,
    mode,
    onPersisted,
    ownerCompanyId,
    presentation,
    questions,
    router,
    savedSnapshot.questionIds,
    showToast,
    t,
    tEval,
    testId,
  ])

  const handleSaveDraft = useCallback(async () => {
    const errors = validateStep(step, form, questions, companySelection)
    if (
      Object.keys(errors).length > 0 &&
      (step === "info" || step === "config" || step === "questions")
    ) {
      reportValidationErrors(errors)
      return
    }
    const infoErrors = validateStep("info", form, questions, companySelection)
    if (Object.keys(infoErrors).length > 0) {
      setStep("info")
      reportValidationErrors(infoErrors)
      return
    }
    await persistDraft()
  }, [companySelection, form, persistDraft, questions, reportValidationErrors, step])

  const handleNext = useCallback(() => {
    const errors = validateStep(step, form, questions, companySelection)
    if (Object.keys(errors).length > 0) {
      reportValidationErrors(errors)
      return
    }
    const next = EDITOR_STEPS[stepIndex + 1]
    if (next) setStep(next)
  }, [companySelection, form, questions, reportValidationErrors, step, stepIndex])

  const handleBack = useCallback(() => {
    const prev = EDITOR_STEPS[stepIndex - 1]
    if (prev) setStep(prev)
  }, [stepIndex])

  const handlePublish = useCallback(async () => {
    const errors = validateStep("publish", form, questions, companySelection)
    if (Object.keys(errors).length > 0) {
      if (!isStepValid("info", form, questions, companySelection)) setStep("info")
      else if (!isStepValid("config", form, questions, companySelection)) {
        setStep("config")
      } else if (!isStepValid("questions", form, questions, companySelection)) {
        setStep("questions")
      }
      reportValidationErrors(errors)
      setShowPublishConfirm(false)
      return
    }

    setIsPublishing(true)
    try {
      const opened = await ensureOpenDraft()
      if (!opened) {
        setShowPublishConfirm(false)
        return
      }
      let id = testId
      if (isDirty || !id) {
        id = await persistDraft()
        if (!id) {
          setIsPublishing(false)
          setShowPublishConfirm(false)
          return
        }
      }
      await publishAssessmentTest(id)
      showToast("success", t("toasts.published"))
      setShowPublishConfirm(false)
      if (presentation === "modal") {
        onPersisted?.({ published: true })
      } else {
        router.push(`${PRUEBAS_HOME_HREF}/evaluaciones/${id}`)
      }
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
      setShowPublishConfirm(false)
    } finally {
      setIsPublishing(false)
    }
  }, [
    form,
    companySelection,
    ensureOpenDraft,
    isDirty,
    onPersisted,
    persistDraft,
    presentation,
    questions,
    reportValidationErrors,
    router,
    showToast,
    t,
    tEval,
    testId,
  ])

  const openCreateQuestion = useCallback(() => {
    const draft = blankQuestion("single_choice", "", crypto.randomUUID())
    setQuestionErrors({})
    setShowQuestionDiscard(false)
    setQuestionDialog({ mode: "create", draft, baseline: draft })
  }, [])

  const openEditQuestion = useCallback((question: MockQuestion) => {
    const draft = structuredClone(question)
    setQuestionErrors({})
    setShowQuestionDiscard(false)
    setQuestionDialog({
      mode: "edit",
      draft,
      baseline: structuredClone(question),
    })
  }, [])

  const requestCloseQuestion = useCallback(() => {
    if (!questionDialog) return
    if (!questionsEqual(questionDialog.draft, questionDialog.baseline)) {
      setShowQuestionDiscard(true)
      return
    }
    setQuestionDialog(null)
    setQuestionErrors({})
  }, [questionDialog])

  const saveLocalQuestion = useCallback(() => {
    if (!questionDialog) return
    const errors = validateQuestion(questionDialog.draft)
    setQuestionErrors(errors)
    if (!isQuestionValid(questionDialog.draft)) return
    const saved = normalizeQuestionForSave(questionDialog.draft)
    setQuestions((current) => {
      const index = current.findIndex((item) => item.id === saved.id)
      if (index === -1) return [...current, saved]
      const next = [...current]
      next[index] = { ...current[index], ...saved }
      return next
    })
    setForm((current) =>
      current.questionIds.includes(saved.id)
        ? current
        : { ...current, questionIds: [...current.questionIds, saved.id] },
    )
    setQuestionDialog(null)
    setQuestionErrors({})
  }, [questionDialog])

  const handleRemoveQuestion = useCallback(
    async (questionId: string) => {
      if (!testId || !serverQuestionIdsRef.current.has(questionId)) {
        patchForm({
          questionIds: removeQuestionId(form.questionIds, questionId),
        })
        setQuestions((current) =>
          current.filter((question) => question.id !== questionId),
        )
        return
      }
      setIsMutatingQuestion(true)
      try {
        const opened = await ensureOpenDraft()
        if (!opened) return
        await deleteAssessmentQuestion(testId, questionId)
        const nextIds = removeQuestionId(form.questionIds, questionId)
        setQuestions((current) =>
          current.filter((question) => question.id !== questionId),
        )
        patchForm({ questionIds: nextIds })
        setSavedSnapshot((current) => ({
          ...current,
          questionIds: nextIds,
        }))
      } catch (error) {
        showToast("error", resolveAssessmentErrorMessage(error, tEval))
      } finally {
        setIsMutatingQuestion(false)
      }
    },
    [ensureOpenDraft, form.questionIds, patchForm, showToast, tEval, testId],
  )

  const handleMoveQuestion = useCallback(
    async (index: number, direction: "up" | "down") => {
      const nextIds = reorderQuestionIds(form.questionIds, index, direction)
      if (nextIds.every((id, i) => id === form.questionIds[i])) return
      patchForm({ questionIds: nextIds })
      const allOnServer = nextIds.every((id) =>
        serverQuestionIdsRef.current.has(id),
      )
      if (!testId || !allOnServer) return
      setIsMutatingQuestion(true)
      try {
        const opened = await ensureOpenDraft()
        if (!opened) {
          patchForm({ questionIds: form.questionIds })
          return
        }
        await reorderAssessmentQuestions(
          testId,
          resolveVersionQuestionOrderIds(nextIds, questions),
        )
        setSavedSnapshot((current) => ({
          ...current,
          questionIds: nextIds,
        }))
      } catch (error) {
        patchForm({ questionIds: form.questionIds })
        showToast("error", resolveAssessmentErrorMessage(error, tEval))
      } finally {
        setIsMutatingQuestion(false)
      }
    },
    [ensureOpenDraft, form.questionIds, patchForm, questions, showToast, tEval, testId],
  )

  const requestClose = useCallback(() => {
    if (isSaving || isPublishing || isMutatingQuestion) return
    if (isDirty) {
      setShowDiscardConfirm(true)
      return
    }
    onRequestClose?.()
  }, [isDirty, isMutatingQuestion, isPublishing, isSaving, onRequestClose])

  const blockDismiss =
    showDiscardConfirm ||
    showPublishConfirm ||
    questionDialog !== null ||
    showQuestionDiscard ||
    previewQuestion !== null ||
    isSaving ||
    isPublishing

  const isModal = presentation === "modal"
  const editorTitle =
    mode === "edit" || (!isModal && Boolean(testId))
      ? t("editTitle")
      : t("createTitle")
  const editorDescription =
    mode === "edit" || (!isModal && Boolean(testId))
      ? t("editDescription")
      : t("createDescription")

  if (isBooting) {
    if (isModal) {
      return (
        <Modal
          isOpen
          onClose={() => onRequestClose?.()}
          title={editorTitle}
          description={editorDescription}
          size="screen"
        >
          <LoadingSkeleton rows={4} />
        </Modal>
      )
    }
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <LoadingSkeleton rows={4} />
      </div>
    )
  }

  if (bootError === "not_found" || (mode === "edit" && !initialTestId)) {
    const notFound = (
      <EmptyState
        title={t("errors.notFoundTitle")}
        description={t("errors.notFoundDescription")}
        action={
          <Link
            href={`${PRUEBAS_HOME_HREF}/evaluaciones`}
            className="inline-flex h-11 items-center rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
          >
            {t("errors.backToList")}
          </Link>
        }
      />
    )
    if (isModal) {
      return (
        <Modal
          isOpen
          onClose={() => onRequestClose?.()}
          title={editorTitle}
          description={editorDescription}
          size="screen"
        >
          {notFound}
        </Modal>
      )
    }
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        {notFound}
      </div>
    )
  }

  if (bootError === "load") {
    const loadError = (
      <ErrorState
        title={tEval("states.errorTitle")}
        description={tEval("states.errorDescription")}
        action={
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => window.location.reload()}
          >
            {tEval("states.retry")}
          </Button>
        }
      />
    )
    if (isModal) {
      return (
        <Modal
          isOpen
          onClose={() => onRequestClose?.()}
          title={editorTitle}
          description={editorDescription}
          size="screen"
        >
          {loadError}
        </Modal>
      )
    }
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        {loadError}
      </div>
    )
  }

  if (awaitingClone) {
    return (
      <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
        <PortalPageHeader
          id="pruebas-evaluation-editor-clone"
          title={test?.title ?? t("editTitle")}
          description={t("clonePublished.description")}
        />
        <ConfirmDialog
          isOpen
          title={t("clonePublished.title")}
          description={t("clonePublished.description")}
          confirmLabel={t("clonePublished.confirm")}
          cancelLabel={t("clonePublished.cancel")}
          isConfirmLoading={isCloning}
          onConfirm={() => {
            void handleCloneConfirm()
          }}
          onClose={() => {
            router.push(
              `${PRUEBAS_HOME_HREF}/evaluaciones/${initialTestId ?? ""}`,
            )
          }}
        />
      </div>
    )
  }

  const wizardBody = (
    <>
      {isModal ? null : (
        <PortalPageHeader
          id="pruebas-evaluation-editor"
          title={editorTitle}
          description={editorDescription}
        />
      )}

      {isModal ? (
        <ModalStepTrack step={step} stepIndex={stepIndex} t={t} />
      ) : (
      <nav aria-label={t("steps.navLabel")}>
        <ol className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:gap-3">
          {EDITOR_STEPS.map((id, index) => {
            const isCurrent = id === step
            const isPast = index < stepIndex
            return (
              <li key={id} className="flex items-center gap-2">
                <span
                  className={`inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3 font-sans text-sm font-medium ${
                    isCurrent
                      ? "bg-vo-purple text-white"
                      : isPast
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-muted text-muted-foreground"
                  }`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  {index + 1}. {t(`steps.${id}`)}
                </span>
              </li>
            )
          })}
        </ol>
      </nav>
      )}

      <div
        className={
          isModal
            ? "flex w-full min-w-0 flex-col gap-6 rounded-xl border border-border bg-card p-4 md:p-6"
            : "glass-card flex min-w-0 flex-col gap-6 p-4 md:p-6"
        }
      >
        {step === "info" ? (
          <InfoStep
            form={form}
            t={t}
            companies={
              mode === "create" && !testId && companyOptions.length > 1
                ? companyOptions
                : []
            }
            ownerCompanyId={ownerCompanyId}
            onChange={patchForm}
            onCompanyChange={setOwnerCompanyId}
          />
        ) : null}
        {step === "config" ? (
          <ConfigStep form={form} t={t} onChange={patchForm} />
        ) : null}
        {step === "questions" ? (
          <QuestionsStep
            form={form}
            attachedQuestions={attachedQuestions}
            disabled={isMutatingQuestion || isSaving}
            t={t}
            tEval={tEval}
            onRemove={(id) => {
              void handleRemoveQuestion(id)
            }}
            onMove={(index, direction) => {
              void handleMoveQuestion(index, direction)
            }}
            onAddNew={openCreateQuestion}
            onEdit={(id) => {
              const question = questions.find((item) => item.id === id)
              if (question) openEditQuestion(question)
            }}
            onPreview={(id) => {
              const question = questions.find((item) => item.id === id)
              if (question) setPreviewQuestion(question)
            }}
          />
        ) : null}
        {step === "preview" ? (
          <PreviewStep
            form={form}
            attachedQuestions={attachedQuestions}
            t={t}
          />
        ) : null}
        {step === "publish" ? (
          <PublishStep form={form} nextVersion={nextVersion} t={t} />
        ) : null}
      </div>
    </>
  )

  const wizardActions = (
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={
                stepIndex === 0 ||
                isSaving ||
                isPublishing ||
                isMutatingQuestion
              }
              onClick={handleBack}
            >
              {t("actions.back")}
            </Button>
            {step !== "publish" ? (
              <Button
                variant="primary"
                className="min-h-11"
                disabled={isSaving || isPublishing || isMutatingQuestion}
                onClick={handleNext}
              >
                {t("actions.next")}
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={isSaving || isPublishing || isMutatingQuestion}
              loading={isSaving}
              variant={isModal ? "ghost" : "outline"}
              onClick={() => {
                void handleSaveDraft()
              }}
            >
              {isSaving ? t("actions.saving") : t("actions.saveDraft")}
            </Button>
            {step === "publish" ? (
              <Button
                variant="primary"
                className="min-h-11"
                disabled={isSaving || isPublishing || isMutatingQuestion}
                onClick={() => setShowPublishConfirm(true)}
              >
                {t("actions.publish")}
              </Button>
            ) : null}
          </div>
        </div>
  )

  const wizardDialogs = (
    <>
      <ConfirmDialog
        isOpen={showPublishConfirm}
        title={t("publish.confirmTitle")}
        description={t("publish.confirmDescription", {
          number: nextVersion,
        })}
        confirmLabel={t("publish.confirm")}
        cancelLabel={t("publish.cancel")}
        isConfirmLoading={isPublishing}
        overlayZIndexClass="z-[60]"
        onConfirm={() => {
          void handlePublish()
        }}
        onClose={() => {
          if (!isPublishing) setShowPublishConfirm(false)
        }}
      />

      {presentation === "modal" ? (
        <ConfirmDialog
          isOpen={showDiscardConfirm}
          title={t("discard.title")}
          description={t("discard.description")}
          confirmLabel={t("discard.confirm")}
          cancelLabel={t("discard.cancel")}
          overlayZIndexClass="z-[60]"
          onConfirm={() => {
            setShowDiscardConfirm(false)
            onRequestClose?.()
          }}
          onClose={() => setShowDiscardConfirm(false)}
        />
      ) : null}

      {questionDialog ? (
        <Modal
          isOpen
          title={
            questionDialog.mode === "create"
              ? t("questions.addNew")
              : t("questions.edit")
          }
          size="xl"
          overlayZIndexClass="z-[60]"
          closeOnEscape={!showQuestionDiscard}
          closeOnOverlayClick={!showQuestionDiscard}
          onClose={requestCloseQuestion}
          footer={
            <>
              <Button
                variant="outline"
                className="min-h-11"
                onClick={requestCloseQuestion}
              >
                {tBank("actions.cancel")}
              </Button>
              <Button
                variant="primary"
                className="min-h-11"
                onClick={saveLocalQuestion}
              >
                {tBank("actions.save")}
              </Button>
            </>
          }
        >
          <QuestionFormFields
            form={questionDialog.draft}
            fieldErrors={questionErrors}
            kinds={TECHNICAL_QUESTION_KINDS}
            onChange={(next) => {
              setQuestionDialog((current) =>
                current ? { ...current, draft: next } : current,
              )
              if (next.kind !== questionDialog.draft.kind) {
                setQuestionErrors({})
              }
            }}
          />
        </Modal>
      ) : null}

      <ConfirmDialog
        isOpen={showQuestionDiscard}
        title={t("discard.title")}
        description={t("discard.description")}
        confirmLabel={t("discard.confirm")}
        cancelLabel={t("discard.cancel")}
        overlayZIndexClass="z-[70]"
        onConfirm={() => {
          setShowQuestionDiscard(false)
          setQuestionDialog(null)
          setQuestionErrors({})
        }}
        onClose={() => setShowQuestionDiscard(false)}
      />

      <Modal
        isOpen={previewQuestion !== null}
        title={t("questions.preview")}
        size="md"
        overlayZIndexClass="z-[60]"
        onClose={() => setPreviewQuestion(null)}
      >
        {previewQuestion ? (
          <QuestionCandidatePreview question={previewQuestion} />
        ) : null}
      </Modal>

      <Snackbar
        open={snackbar.open}
        variant={snackbar.variant}
        message={snackbar.message}
        onClose={() => setSnackbar((current) => ({ ...current, open: false }))}
      />
    </>
  )

  if (isModal) {
    return (
      <>
        <Modal
          isOpen
          onClose={requestClose}
          title={editorTitle}
          description={editorDescription}
          size="screen"
          closeOnEscape={!blockDismiss}
          closeOnOverlayClick={!blockDismiss}
          footer={wizardActions}
        >
          <div className="flex w-full min-w-0 flex-col gap-6">{wizardBody}</div>
        </Modal>
        {wizardDialogs}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6 md:px-6 lg:px-8">
      {wizardBody}
      <div className="border-t border-border pt-4">{wizardActions}</div>
      {wizardDialogs}
    </div>
  )
}

function ModalStepTrack({
  step,
  stepIndex,
  t,
}: {
  step: EditorStepId
  stepIndex: number
  t: ReturnType<typeof useTranslations>
}) {
  const label = t(`steps.${step}`)

  return (
    <div className="flex flex-col gap-4">
      <p
        className="font-sans text-sm font-medium text-foreground"
        aria-live="polite"
      >
        {t("steps.progress", {
          step: stepIndex + 1,
          total: EDITOR_STEPS.length,
          label,
        })}
      </p>
      <nav aria-label={t("steps.navLabel")} className="hidden md:flex">
        <ol className="flex w-full items-center">
          {EDITOR_STEPS.map((id, index) => {
            const isCurrent = id === step
            const isPast = index < stepIndex
            const isLast = index === EDITOR_STEPS.length - 1
            return (
              <li
                key={id}
                className={`flex min-w-0 items-center ${isLast ? "" : "flex-1"}`}
              >
                <span
                  className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full font-sans text-xs font-semibold ${
                    isCurrent
                      ? "bg-vo-purple text-white"
                      : isPast
                        ? "bg-emerald-100 text-emerald-900"
                        : "border border-border bg-background text-muted-foreground"
                  }`}
                  aria-current={isCurrent ? "step" : undefined}
                >
                  {isPast ? <Check className="size-4" aria-hidden /> : index + 1}
                  <span className="sr-only">{t(`steps.${id}`)}</span>
                </span>
                <span
                  className={`ml-2 hidden truncate font-sans text-xs font-medium lg:inline ${
                    isCurrent ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {t(`steps.${id}`)}
                </span>
                {isLast ? null : (
                  <span
                    aria-hidden
                    className={`mx-3 h-px min-w-4 flex-1 ${
                      isPast ? "bg-vo-purple" : "bg-border"
                    }`}
                  />
                )}
              </li>
            )
          })}
        </ol>
      </nav>
      <div>
        <h3 className="font-sans text-base font-semibold text-foreground">
          {label}
        </h3>
        <p className="mt-1 font-sans text-sm leading-6 text-muted-foreground">
          {t(`steps.${step}Hint`)}
        </p>
      </div>
    </div>
  )
}

function InfoStep({
  form,
  t,
  companies,
  ownerCompanyId,
  onChange,
  onCompanyChange,
}: {
  form: EvaluationEditorForm
  t: ReturnType<typeof useTranslations>
  companies: readonly RecruiterCompanyOption[]
  ownerCompanyId: string
  onChange: (patch: Partial<EvaluationEditorForm>) => void
  onCompanyChange: (companyId: string) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <Field id="editor-title" label={t("fields.title")}>
        <input
          id="editor-title"
          className={CONTROL_CLASS}
          value={form.title}
          maxLength={TITLE_MAX + 20}
          onChange={(event) => onChange({ title: event.target.value })}
        />
      </Field>
      <Field id="editor-description" label={t("fields.description")}>
        <textarea
          id="editor-description"
          className={TEXTAREA_CLASS}
          value={form.description}
          onChange={(event) => onChange({ description: event.target.value })}
        />
      </Field>
      {companies.length > 1 ? (
        <Field id="editor-company" label={t("fields.company")}>
          <select
            id="editor-company"
            className={CONTROL_CLASS}
            value={ownerCompanyId}
            onChange={(event) => onCompanyChange(event.target.value)}
          >
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
    </div>
  )
}

function ConfigStep({
  form,
  t,
  onChange,
}: {
  form: EvaluationEditorForm
  t: ReturnType<typeof useTranslations>
  onChange: (patch: Partial<EvaluationEditorForm>) => void
}) {
  return (
    <div className="flex flex-col gap-4">
      <Field id="editor-instructions" label={t("fields.instructions")}>
        <textarea
          id="editor-instructions"
          className={TEXTAREA_CLASS}
          value={form.instructions}
          onChange={(event) => onChange({ instructions: event.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="editor-duration" label={t("fields.duration")}>
          <input
            id="editor-duration"
            type="number"
            min={DURATION_MIN}
            max={DURATION_MAX}
            className={CONTROL_CLASS}
            value={form.durationMinutes}
            onChange={(event) =>
              onChange({
                durationMinutes: Number.parseInt(event.target.value, 10) || 0,
              })
            }
          />
        </Field>
        <Field id="editor-attempts" label={t("fields.maxAttempts")}>
          <input
            id="editor-attempts"
            type="number"
            min={ATTEMPTS_MIN}
            max={ATTEMPTS_MAX}
            className={CONTROL_CLASS}
            value={form.maxAttempts}
            onChange={(event) =>
              onChange({
                maxAttempts: Number.parseInt(event.target.value, 10) || 0,
              })
            }
          />
        </Field>
      </div>
      <p className="rounded-md border border-border bg-muted/40 px-3 py-3 font-sans text-sm text-muted-foreground">
        {t("fields.expiryNotice", { days: DEMO_EXPIRY_DAYS })}
      </p>
    </div>
  )
}

function QuestionsStep({
  form,
  attachedQuestions,
  disabled,
  t,
  tEval,
  onRemove,
  onMove,
  onAddNew,
  onEdit,
  onPreview,
}: {
  form: EvaluationEditorForm
  attachedQuestions: MockQuestion[]
  disabled: boolean
  t: ReturnType<typeof useTranslations>
  tEval: ReturnType<typeof useTranslations>
  onRemove: (id: string) => void
  onMove: (index: number, direction: "up" | "down") => void
  onAddNew: () => void
  onEdit: (id: string) => void
  onPreview: (id: string) => void
}) {
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="attached-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="attached-title"
            className="font-display text-base font-semibold text-foreground"
          >
            {t("questions.attachedTitle")}
          </h2>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={disabled}
            onClick={onAddNew}
          >
            <Plus className="size-4" aria-hidden />
            {t("questions.addNew")}
          </Button>
        </div>
        {form.questionIds.length === 0 ? (
          <p className="font-sans text-sm text-muted-foreground">
            {t("questions.emptyAttached")}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {form.questionIds.map((id, index) => {
              const question = attachedQuestions.find((item) => item.id === id)
              const incompatible =
                question != null &&
                !isQuestionCompatible(form.kind, question.kind)
              return (
                <li
                  key={id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
                  data-testid="editor-attached-question"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-sans text-sm text-foreground">
                      {question?.prompt ?? id}
                    </p>
                    <p className="font-sans text-xs text-muted-foreground">
                      {question
                        ? tEval(`questionKind.${question.kind}`)
                        : id}
                      {incompatible
                        ? ` · ${t("questions.incompatibleBadge")}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <IconAction
                      label={t("questions.edit")}
                      disabled={disabled || !question}
                      onClick={() => onEdit(id)}
                    >
                      <Pencil className="size-4" />
                    </IconAction>
                    <IconAction
                      label={t("questions.preview")}
                      disabled={disabled || !question}
                      onClick={() => onPreview(id)}
                    >
                      <Eye className="size-4" />
                    </IconAction>
                    <IconAction
                      label={t("questions.moveUp")}
                      disabled={disabled || index === 0}
                      onClick={() => onMove(index, "up")}
                    >
                      <ChevronUp className="size-4" />
                    </IconAction>
                    <IconAction
                      label={t("questions.moveDown")}
                      disabled={
                        disabled || index === form.questionIds.length - 1
                      }
                      onClick={() => onMove(index, "down")}
                    >
                      <ChevronDown className="size-4" />
                    </IconAction>
                    <IconAction
                      label={t("questions.remove")}
                      disabled={disabled}
                      onClick={() => onRemove(id)}
                    >
                      <Trash2 className="size-4" />
                    </IconAction>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function PreviewStep({
  form,
  attachedQuestions,
  t,
}: {
  form: EvaluationEditorForm
  attachedQuestions: MockQuestion[]
  t: ReturnType<typeof useTranslations>
}) {
  const points = totalTechnicalPoints(attachedQuestions)
  const dimensions = uniqueDimensions(attachedQuestions)
  const metricRowClass = "flex items-baseline gap-4"
  const rich = {
    label: (chunks: ReactNode) => (
      <span className="min-w-0 font-sans text-sm text-emerald-900/80">
        {chunks}
      </span>
    ),
    value: (chunks: ReactNode) => (
      <span className="ml-auto shrink-0 font-sans text-sm font-semibold text-emerald-950">
        {chunks}
      </span>
    ),
  }

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 md:p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-emerald-900">
          <span className="h-4 w-1 rounded-full bg-emerald-500" aria-hidden />
          {t("preview.staffTitle")}
        </h2>
        <p className="font-display text-lg font-bold leading-snug text-emerald-950">
          {form.title}
        </p>
        <ul className="flex flex-col gap-2">
          <li className={metricRowClass}>
            {t.rich("preview.questionCount", {
              count: form.questionIds.length,
              ...rich,
            })}
          </li>
          <li className={metricRowClass}>
            {t.rich("preview.duration", {
              minutes: form.durationMinutes,
              ...rich,
            })}
          </li>
          <li className={metricRowClass}>
            {t.rich("preview.attempts", { count: form.maxAttempts, ...rich })}
          </li>
          <li className={metricRowClass}>
            {t.rich("preview.expiry", { days: DEMO_EXPIRY_DAYS, ...rich })}
          </li>
          {form.kind === "technical" ? (
            <li className={metricRowClass}>
              {t.rich("preview.totalPoints", { points, ...rich })}
            </li>
          ) : (
            <li className={dimensions.length > 0 ? metricRowClass : undefined}>
              {dimensions.length > 0
                ? t.rich("preview.dimensions", {
                    list: dimensions.join(", "),
                    ...rich,
                  })
                : (
                    <span className="font-sans text-sm italic text-muted-foreground">
                      {t("preview.noDimensions")}
                    </span>
                  )}
            </li>
          )}
        </ul>
      </section>
      <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-emerald-200 bg-card p-4 md:p-5">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-emerald-900">
          <span className="h-4 w-1 rounded-full bg-emerald-500" aria-hidden />
          {t("preview.candidateTitle")}
        </h2>
        <p className="font-sans text-sm italic leading-6 text-muted-foreground">
          {t("preview.candidateHint")}
        </p>
        <h3 className="font-display text-lg font-bold leading-snug text-emerald-950">
          {form.title}
        </h3>
        <p className="font-sans text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {t("fields.instructions")}
        </p>
        <p className="font-serif text-base font-semibold italic leading-7 text-emerald-900">
          {form.instructions}
        </p>
        <ol className="flex min-w-0 list-decimal flex-col gap-4 pl-5 marker:font-bold marker:text-emerald-700">
          {attachedQuestions.map((question) => (
            <li key={question.id} className="font-sans text-sm">
              <p className="font-bold leading-6 text-emerald-950">
                {question.prompt}
              </p>
              {question.kind === "single_choice" ||
              question.kind === "multiple_choice" ? (
                <ul className="mt-2 list-none space-y-1.5 pl-0">
                  {question.options.map((option) => (
                    <li
                      key={option.id}
                      className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200"
                    >
                      <span
                        className="size-2 shrink-0 rounded-full bg-emerald-500"
                        aria-hidden
                      />
                      <span className="font-medium text-emerald-950">
                        {option.label}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {question.kind === "true_false" ? (
                <ul className="mt-2 list-none space-y-1.5 pl-0">
                  <li className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 ring-1 ring-emerald-200">
                    <span
                      className="size-2 shrink-0 rounded-full bg-emerald-500"
                      aria-hidden
                    />
                    <span className="font-medium italic text-emerald-950">
                      V / F
                    </span>
                  </li>
                </ul>
              ) : null}
              {question.kind === "likert" ? (
                <p className="mt-2 font-sans text-sm italic text-emerald-800">
                  {question.scaleMin} – {question.scaleMax}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

function PublishStep({
  form,
  nextVersion,
  t,
}: {
  form: EvaluationEditorForm
  nextVersion: number
  t: ReturnType<typeof useTranslations>
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-base font-semibold text-foreground">
        {t("publish.summaryTitle")}
      </h2>
      <p className="font-sans text-sm text-foreground">{form.title}</p>
      <p className="rounded-md border border-border bg-muted/40 px-3 py-3 font-sans text-sm text-muted-foreground">
        {t("publish.versionNotice", { number: nextVersion })}
      </p>
    </div>
  )
}

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-sans text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  )
}
