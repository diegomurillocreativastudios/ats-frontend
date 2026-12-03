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
import { Check, ChevronDown, ChevronUp, Eye, Pencil, Plus, Search, Trash2 } from "lucide-react"

import { IpipCopyEditor } from "@/components/pruebas/evaluations/ipip-copy-editor"
import { QuestionFormFields } from "@/components/pruebas/questions/question-form-fields"
import { QuestionCandidatePreview } from "@/components/pruebas/questions/question-candidate-preview"
import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { StepIndicator } from "@/components/pruebas/shared/step-indicator"
import { Button } from "@/components/ui/Button"
import Modal from "@/components/ui/Modal"
import PortalPageHeader from "@/components/ui/PortalPageHeader"
import Snackbar from "@/components/ui/Snackbar"
import {
  createAssessmentTest,
  getAssessmentApiErrorCode,
  getAssessmentTestDetail,
  getAssessmentVersionSnapshot,
  openAssessmentTestDraft,
  regenerateAssessmentQuestion,
  resolveAssessmentErrorMessage,
  updateAssessmentQuestion,
  updateAssessmentTest,
  type AssessmentQuestionView,
  type AssessmentTestDetailView,
  type AssessmentTestView,
  type AssessmentVersionView,
  type CreateAssessmentTestInput,
} from "@/lib/api/recruiter-assessments-tests"
import {
  listRecruiterCompanies,
  type RecruiterCompanyOption,
} from "@/lib/api/recruiter-companies"
import { listReusableQuestions } from "@/lib/api/recruiter-assessments-questions"
import {
  createAndLinkVacancyAssessment,
  resolveVacancyAssessmentErrorMessage,
} from "@/lib/api/recruiter-vacancy-assessments"
import { PORTAL_ASSESSMENT_KIND } from "@/lib/pruebas/assessment-kind"
import { SHOW_VACANCY_ASSESSMENT_WIZARD } from "@/lib/pruebas/wizard-feature"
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
import { isIpipLockedCopy } from "@/lib/pruebas/ipip"
import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"
import {
  blankQuestion,
  isQuestionValid,
  normalizeQuestionForSave,
  questionsEqual,
  validateQuestion,
  type QuestionFieldErrors,
} from "@/lib/pruebas/question-editor"
import type { MockQuestion, QuestionKind } from "@/lib/pruebas/types"

function questionWithLinkScore(
  question: AssessmentQuestionView,
): AssessmentQuestionView {
  if (question.kind === "open") return { ...question, maxPoints: 1 }
  if (question.kind === "likert") return { ...question, reversed: false }
  return { ...question, points: 1 }
}

const CONTROL_CLASS =
  "h-11 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const CATALOG_SEARCH_CLASS =
  "h-11 w-full rounded-md border border-border bg-background pl-10 pr-3 font-sans text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"

const KIND_BADGE_CLASS =
  "inline-flex w-fit shrink-0 items-center rounded-full border border-vo-purple/40 bg-vo-purple/10 px-2.5 py-1 font-sans text-xs font-medium text-emerald-900"

function catalogQuestionMeta(
  question: AssessmentQuestionView,
  t: ReturnType<typeof useTranslations>,
): string | null {
  const pointsLabel = (points: number) =>
    t("questions.catalogMetaPoints", { points })

  if (question.kind === "single_choice" || question.kind === "multiple_choice") {
    return [
      t("questions.catalogMetaOptions", { count: question.options.length }),
      pointsLabel(question.points),
    ].join(" · ")
  }
  if (question.kind === "true_false" || question.kind === "short_text") return pointsLabel(question.points)
  if (question.kind === "open") return pointsLabel(question.maxPoints)
  return null
}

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
  /** Id del vínculo creado (`link.id`), solo en el atajo desde una vacante. */
  linkId?: string
  /** Id de versión publicada que necesita el flujo de asignación. */
  testVersionId?: string
}

interface PruebasEvaluationEditorProps {
  mode: "create" | "edit"
  testId?: string
  presentation?: "page" | "modal"
  /**
   * Atajo desde una vacante: al guardar, crea + publica + vincula en una sola
   * llamada atómica en vez de dejar un borrador sin vincular.
   */
  vacancyId?: string
  /** Copia IPIP recién creada desde la biblioteca: al guardar se publica y se vincula a esta vacante. */
  linkVacancyId?: string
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
  vacancyId,
  linkVacancyId,
  onRequestClose,
  onPersisted,
}: PruebasEvaluationEditorProps) {
  const t = useTranslations("PruebasPortal.evaluations.editor")
  const tEval = useTranslations("PruebasPortal.evaluations")
  const tWizard = useTranslations("PruebasPortal.wizard")
  const [regeneratingQuestionId, setRegeneratingQuestionId] = useState<string | null>(null)
  const tBank = useTranslations("PruebasPortal.questionsBank")
  const router = useRouter()

  const [isBooting, setIsBooting] = useState(true)
  const [bootError, setBootError] = useState<"not_found" | "load" | null>(null)
  const [testId, setTestId] = useState<string | null>(
    mode === "edit" ? (initialTestId ?? null) : null,
  )
  const [test, setTest] = useState<AssessmentTestView | null>(null)
  /** IPIP copy (isContentLocked): handed to its own editor, questions stay fixed. */
  const [ipipDetail, setIpipDetail] = useState<AssessmentTestDetailView | null>(
    null,
  )
  const [questions, setQuestions] = useState<AssessmentQuestionView[]>([])
  const [form, setForm] = useState<EvaluationEditorForm>(emptyEditorForm())
  const [savedSnapshot, setSavedSnapshot] = useState<EvaluationEditorForm>(
    emptyEditorForm(),
  )
  const [savedQuestions, setSavedQuestions] = useState<AssessmentQuestionView[]>(
    [],
  )
  const [step, setStep] = useState<EditorStepId>("info")
  const [isSaving, setIsSaving] = useState(false)
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [questionDialog, setQuestionDialog] = useState<QuestionDialogState | null>(
    null,
  )
  const [questionErrors, setQuestionErrors] = useState<QuestionFieldErrors>({})
  const [showQuestionDiscard, setShowQuestionDiscard] = useState(false)
  const [previewQuestion, setPreviewQuestion] = useState<MockQuestion | null>(null)
  const serverQuestionIdsRef = useRef<Set<string>>(new Set())
  const linkQuestionIdsRef = useRef<Set<string>>(new Set())
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [catalogQuery, setCatalogQuery] = useState("")
  const [catalogKind, setCatalogKind] = useState<QuestionKind | null>(null)
  const [catalogQuestions, setCatalogQuestions] = useState<
    AssessmentQuestionView[]
  >([])
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const questionsRef = useRef(questions)
  questionsRef.current = questions
  const [awaitingClone, setAwaitingClone] = useState(false)
  const [isCloning, setIsCloning] = useState(false)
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
      setQuestions(storedQuestions)
      setSavedQuestions(storedQuestions)
      if (!keepLocal) {
        const ids = new Set(storedQuestions.map((question) => question.id))
        serverQuestionIdsRef.current = ids
        linkQuestionIdsRef.current = new Set(ids)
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
        setSavedQuestions(snapshot.questions)
        serverQuestionIdsRef.current = new Set(ids)
        linkQuestionIdsRef.current = new Set(ids)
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
      linkQuestionIdsRef.current = new Set()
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
        if (isIpipLockedCopy(detail.test)) {
          setIpipDetail(detail)
          setIsBooting(false)
          return
        }
        if (
          detail.test.lifecycleStatus === "published" &&
          !detail.openDraft
        ) {
          if (presentation === "modal") {
            await adoptDetail(detail, () => cancelled)
            if (cancelled) return
            setIsBooting(false)
            return
          }
          setTest(detail.test)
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

  const attachedQuestions = useMemo(() => {
    const byId = new Map(questions.map((question) => [question.id, question]))
    return form.questionIds
      .map((id) => byId.get(id))
      .filter((question): question is MockQuestion => Boolean(question))
  }, [form.questionIds, questions])

  const isDirty = useMemo(() => {
    if (!formsEqual(form, savedSnapshot)) return true
    const savedById = new Map(
      savedQuestions.map((question) => [question.id, question]),
    )
    const byId = new Map(questions.map((question) => [question.id, question]))
    return form.questionIds.some((id) => {
      const current = byId.get(id)
      const saved = savedById.get(id)
      if (!current || !saved) return true
      return !questionsEqual(current, saved)
    })
  }, [form, questions, savedQuestions, savedSnapshot])

  const createAndLinkVacancyId = useMemo(() => {
    if (mode !== "create" || testId) return null
    const trimmed = vacancyId?.trim() ?? ""
    return trimmed === "" ? null : trimmed
  }, [mode, testId, vacancyId])

  const companySelection = useMemo((): CompanySelection | undefined => {
    if (mode !== "create" || testId || companyOptions.length <= 1) return undefined
    // El atajo desde una vacante hereda la empresa de la vacante y el endpoint
    // ignora `ownerCompanyId`: no se pide elegir empresa.
    if (createAndLinkVacancyId) return undefined
    return { requireCompany: true, ownerCompanyId }
  }, [
    companyOptions.length,
    createAndLinkVacancyId,
    mode,
    ownerCompanyId,
    testId,
  ])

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

  const persistDraft = useCallback(async (): Promise<string | null> => {
    setIsSaving(true)
    try {
      const content: CreateAssessmentTestInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        kind: PORTAL_ASSESSMENT_KIND,
        instructions: form.instructions.trim(),
        durationMinutes: form.durationMinutes,
        maxAttempts: form.maxAttempts,
      }
      const orderedQuestions = form.questionIds
        .map((questionId) =>
          questions.find((question) => question.id === questionId),
        )
        .filter((question): question is AssessmentQuestionView =>
          Boolean(question),
        )

      if (!testId) {
        let detail = await createAssessmentTest({
          ...content,
          questions: orderedQuestions,
          linkQuestionIds: linkQuestionIdsRef.current,
          ...(companyOptions.length > 1 && ownerCompanyId.trim()
            ? { ownerCompanyId: ownerCompanyId.trim() }
            : {}),
        })
        if (
          orderedQuestions.length > 0 &&
          detail.currentQuestions.length === 0
        ) {
          detail = await getAssessmentTestDetail(detail.test.id)
        }
        if (
          orderedQuestions.length > 0 &&
          detail.currentQuestions.length === 0
        ) {
          throw new Error(
            "La evaluación se creó sin las preguntas enviadas. Revisa el borrador e inténtalo de nuevo.",
          )
        }
        await adoptDetail(detail)
        return detail.test.id
      }

      let detail = await updateAssessmentTest(testId, {
        ...content,
        questions: orderedQuestions,
        serverQuestionIds: serverQuestionIdsRef.current,
        linkQuestionIds: linkQuestionIdsRef.current,
      })
      if (orderedQuestions.length > 0 && detail.currentQuestions.length === 0) {
        detail = await getAssessmentTestDetail(testId)
      }
      if (orderedQuestions.length > 0 && detail.currentQuestions.length === 0) {
        throw new Error(
          "La evaluación se guardó sin las preguntas enviadas. Revisa el borrador e inténtalo de nuevo.",
        )
      }
      await adoptDetail(detail)
      return testId
    } catch (error) {
      showToast("error", resolveAssessmentErrorMessage(error, tEval))
      return null
    } finally {
      setIsSaving(false)
    }
  }, [
    companyOptions.length,
    adoptDetail,
    form,
    ownerCompanyId,
    questions,
    showToast,
    tEval,
    testId,
  ])

  const persistCreateAndLink = useCallback(
    async (targetVacancyId: string): Promise<EvaluationPersistNotice | null> => {
      setIsSaving(true)
      try {
        const orderedQuestions = form.questionIds
          .map((questionId) =>
            questions.find((question) => question.id === questionId),
          )
          .filter((question): question is AssessmentQuestionView =>
            Boolean(question),
          )
        const result = await createAndLinkVacancyAssessment(targetVacancyId, {
          title: form.title.trim(),
          description: form.description.trim(),
          instructions: form.instructions.trim(),
          durationMinutes: form.durationMinutes,
          maxAttempts: form.maxAttempts,
          questions: orderedQuestions,
          linkQuestionIds: linkQuestionIdsRef.current,
        })
        return {
          published: true,
          linkId: result.link.id,
          testVersionId: result.link.testVersionId,
        }
      } catch (error) {
        showToast("error", resolveVacancyAssessmentErrorMessage(error, tEval))
        return null
      } finally {
        setIsSaving(false)
      }
    },
    [form, questions, showToast, tEval],
  )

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

  const handleSave = useCallback(async () => {
    const errors = validateStep("publish", form, questions, companySelection)
    if (Object.keys(errors).length > 0) {
      if (!isStepValid("info", form, questions, companySelection)) setStep("info")
      else if (!isStepValid("config", form, questions, companySelection)) {
        setStep("config")
      } else if (!isStepValid("questions", form, questions, companySelection)) {
        setStep("questions")
      }
      reportValidationErrors(errors)
      return
    }

    if (createAndLinkVacancyId) {
      const notice = await persistCreateAndLink(createAndLinkVacancyId)
      if (!notice) return
      onPersisted?.(notice)
      return
    }

    const id = await persistDraft()
    if (!id) return
    if (presentation === "modal") {
      onPersisted?.({ published: false })
    } else {
      router.push(`${PRUEBAS_HOME_HREF}/evaluaciones/${id}`)
    }
  }, [
    companySelection,
    createAndLinkVacancyId,
    form,
    onPersisted,
    persistCreateAndLink,
    persistDraft,
    presentation,
    questions,
    reportValidationErrors,
    router,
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

  const saveLocalQuestion = useCallback(async () => {
    if (!questionDialog) return
    const errors = validateQuestion(questionDialog.draft)
    setQuestionErrors(errors)
    if (!isQuestionValid(questionDialog.draft)) return
    const saved = normalizeQuestionForSave(questionDialog.draft)
    const sourceId = questionDialog.baseline.id
    const alreadyOnServer = serverQuestionIdsRef.current.has(sourceId)
    let nextQuestion: AssessmentQuestionView = saved

    if (alreadyOnServer && testId) {
      setIsSaving(true)
      try {
        const updated = await updateAssessmentQuestion(testId, sourceId, saved)
        nextQuestion = updated
        if (updated.id !== sourceId) {
          serverQuestionIdsRef.current.delete(sourceId)
          serverQuestionIdsRef.current.add(updated.id)
          linkQuestionIdsRef.current.delete(sourceId)
          linkQuestionIdsRef.current.add(updated.id)
          showToast("success", tBank("toasts.cloned"))
        }
      } catch (error) {
        showToast("error", resolveAssessmentErrorMessage(error, tEval))
        setIsSaving(false)
        return
      }
      setIsSaving(false)
    }

    setQuestions((current) => {
      const index = current.findIndex((item) => item.id === sourceId)
      if (index === -1) return [...current, nextQuestion]
      const next = [...current]
      next[index] = { ...current[index], ...nextQuestion }
      return next
    })
    if (alreadyOnServer) {
      setSavedQuestions((current) => {
        const index = current.findIndex((item) => item.id === sourceId)
        if (index === -1) return [...current, nextQuestion]
        const next = [...current]
        next[index] = nextQuestion
        return next
      })
    }
    setForm((current) => ({
      ...current,
      questionIds: current.questionIds.includes(sourceId)
        ? current.questionIds.map((id) => (id === sourceId ? nextQuestion.id : id))
        : [...current.questionIds, nextQuestion.id],
    }))
    if (alreadyOnServer && nextQuestion.id !== sourceId) {
      setSavedSnapshot((saved) => ({
        ...saved,
        questionIds: saved.questionIds.map((id) =>
          id === sourceId ? nextQuestion.id : id,
        ),
      }))
    }
    setQuestionDialog(null)
    setQuestionErrors({})
  }, [questionDialog, showToast, tBank, tEval, testId])

  const attachCatalogQuestion = useCallback(
    (question: AssessmentQuestionView) => {
      if (form.questionIds.includes(question.id)) return
      const linked = questionWithLinkScore(question)
      linkQuestionIdsRef.current.add(linked.id)
      setQuestions((current) =>
        current.some((item) => item.id === linked.id)
          ? current
          : [...current, linked],
      )
      patchForm({ questionIds: [...form.questionIds, linked.id] })
      setCatalogOpen(false)
    },
    [form.questionIds, patchForm],
  )

  const canEditQuestion = useCallback((id: string) => {
    if (serverQuestionIdsRef.current.has(id)) return true
    return !linkQuestionIdsRef.current.has(id)
  }, [])

  const catalogOwnerId =
    companyOptions.length > 1
      ? ownerCompanyId.trim()
      : (test?.companyId ?? "")

  const catalogRequestId = useRef(0)

  const loadCatalog = useCallback(async () => {
    const requestId = ++catalogRequestId.current
    setCatalogLoading(true)
    setCatalogError(null)
    try {
      const rows = await listReusableQuestions(
        catalogOwnerId ? { ownerCompanyId: catalogOwnerId } : {},
      )
      if (catalogRequestId.current !== requestId) return
      setCatalogQuestions(rows)
    } catch (error) {
      if (catalogRequestId.current !== requestId) return
      setCatalogQuestions([])
      setCatalogError(
        resolveAssessmentErrorMessage(error, tEval) ||
          t("questions.catalogError"),
      )
    } finally {
      if (catalogRequestId.current === requestId) setCatalogLoading(false)
    }
  }, [catalogOwnerId, t, tEval])

  useEffect(() => {
    if (!catalogOpen) return
    void loadCatalog()
  }, [catalogOpen, loadCatalog])

  const clearCatalogFilters = useCallback(() => {
    setCatalogQuery("")
    setCatalogKind(null)
  }, [])

  const closeCatalog = useCallback(() => {
    setCatalogOpen(false)
    setCatalogQuery("")
    setCatalogKind(null)
  }, [])

  const catalogChoices = useMemo(() => {
    const attached = new Set(form.questionIds)
    const compatible = catalogQuestions.filter(
      (question) =>
        isQuestionCompatible(PORTAL_ASSESSMENT_KIND, question.kind) &&
        !attached.has(question.id) &&
        (catalogKind == null || question.kind === catalogKind),
    )
    const query = catalogQuery.trim().toLowerCase()
    return compatible
      .filter((question) =>
        query ? question.prompt.toLowerCase().includes(query) : true,
      )
      .slice()
      .sort((a, b) =>
        a.prompt.localeCompare(b.prompt, undefined, { sensitivity: "base" }),
      )
  }, [catalogKind, catalogQuery, catalogQuestions, form.questionIds])

  const handleRemoveQuestion = useCallback(
    (questionId: string) => {
      patchForm({
        questionIds: removeQuestionId(form.questionIds, questionId),
      })
      setQuestions((current) =>
        current.filter((question) => question.id !== questionId),
      )
    },
    [form.questionIds, patchForm],
  )

  const handleMoveQuestion = useCallback(
    (index: number, direction: "up" | "down") => {
      const nextIds = reorderQuestionIds(form.questionIds, index, direction)
      if (nextIds.every((id, i) => id === form.questionIds[i])) return
      patchForm({ questionIds: nextIds })
    },
    [form.questionIds, patchForm],
  )

  const handleRegenerateQuestion = useCallback(
    async (questionId: string) => {
      if (!testId) return
      setRegeneratingQuestionId(questionId)
      try {
        const updated = await regenerateAssessmentQuestion(testId, questionId)
        setQuestions(updated.currentQuestions)
      } catch (error) {
        const code = getAssessmentApiErrorCode(error)
        const message =
          code === "generation_unavailable"
            ? tWizard("errors.generation_unavailable")
            : tWizard("errors.generation_failed")
        showToast("error", message)
      } finally {
        setRegeneratingQuestionId(null)
      }
    },
    [showToast, tWizard, testId],
  )

  const requestClose = useCallback(() => {
    if (isSaving) return
    if (isDirty) {
      setShowDiscardConfirm(true)
      return
    }
    onRequestClose?.()
  }, [isDirty, isSaving, onRequestClose])

  const blockDismiss =
    showDiscardConfirm ||
    questionDialog !== null ||
    showQuestionDiscard ||
    previewQuestion !== null ||
    catalogOpen ||
    isSaving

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

  if (ipipDetail) {
    return <IpipCopyEditor initialDetail={ipipDetail} linkVacancyId={linkVacancyId} />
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
              mode === "create" &&
              !testId &&
              !createAndLinkVacancyId &&
              companyOptions.length > 1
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
            disabled={isSaving}
            t={t}
            tEval={tEval}
            onRemove={(id) => {
              void handleRemoveQuestion(id)
            }}
            onMove={(index, direction) => {
              void handleMoveQuestion(index, direction)
            }}
            onAddNew={openCreateQuestion}
            onAddFromCatalog={() => setCatalogOpen(true)}
            canEdit={canEditQuestion}
            onEdit={(id) => {
              const question = questions.find((item) => item.id === id)
              if (question && canEditQuestion(id)) openEditQuestion(question)
            }}
            onPreview={(id) => {
              const question = questions.find((item) => item.id === id)
              if (question) setPreviewQuestion(question)
            }}
            canRegenerate={
              mode === "edit" &&
              Boolean(testId) &&
              form.kind === "technical" &&
              SHOW_VACANCY_ASSESSMENT_WIZARD
            }
            regeneratingQuestionId={regeneratingQuestionId}
            regenerateLabel={tWizard("review.regenerateAi")}
            regeneratingLabel={tWizard("review.regenerating")}
            onRegenerate={(id) => {
              void handleRegenerateQuestion(id)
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
          <PublishStep
            form={form}
            t={t}
            linkToVacancy={Boolean(createAndLinkVacancyId)}
          />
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
              disabled={stepIndex === 0 || isSaving}
              onClick={handleBack}
            >
              {t("actions.back")}
            </Button>
            {step !== "publish" ? (
              <Button
                variant="primary"
                className="min-h-11"
                disabled={isSaving}
                onClick={handleNext}
              >
                {t("actions.next")}
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {step === "publish" ? (
              <Button
                variant="primary"
                className="min-h-11"
                disabled={isSaving}
                loading={isSaving}
                onClick={() => {
                  void handleSave()
                }}
              >
                {isSaving
                  ? t("actions.saving")
                  : createAndLinkVacancyId
                    ? t("actions.createAndLink")
                    : t("actions.save")}
              </Button>
            ) : null}
          </div>
        </div>
  )

  const wizardDialogs = (
    <>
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
                disabled={isSaving}
                loading={isSaving}
                onClick={() => {
                  void saveLocalQuestion()
                }}
              >
                {tBank("actions.save")}
              </Button>
            </>
          }
        >
          {questionDialog.mode === "edit" &&
          serverQuestionIdsRef.current.has(questionDialog.baseline.id) ? (
            <p className="mb-4 rounded-md border border-border bg-muted/40 px-3 py-3 font-sans text-sm text-muted-foreground">
              {t("questions.sharedEditWarning")}
            </p>
          ) : null}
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
        isOpen={catalogOpen}
        title={t("questions.bankTitle")}
        description={t("questions.bankDescription")}
        size="xl"
        fillHeight
        overlayZIndexClass="z-[60]"
        onClose={closeCatalog}
      >
        <div className="flex flex-col gap-4">
          <div className="sticky top-0 z-10 -mx-6 -mt-5 flex flex-col gap-3 bg-background px-6 pb-4 pt-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  htmlFor="editor-catalog-search"
                  className="font-sans text-sm font-medium text-foreground"
                >
                  {t("questions.catalogSearch")}
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <input
                    id="editor-catalog-search"
                    type="search"
                    className={CATALOG_SEARCH_CLASS}
                    placeholder={t("questions.catalogPlaceholder")}
                    value={catalogQuery}
                    onChange={(event) => setCatalogQuery(event.target.value)}
                  />
                </div>
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label
                  htmlFor="editor-catalog-kind"
                  className="font-sans text-sm font-medium text-foreground"
                >
                  {t("questions.catalogKind")}
                </label>
                <select
                  id="editor-catalog-kind"
                  className={CONTROL_CLASS}
                  value={catalogKind ?? ""}
                  onChange={(event) =>
                    setCatalogKind(
                      (event.target.value || null) as QuestionKind | null,
                    )
                  }
                >
                  <option value="">{t("questions.catalogAllKinds")}</option>
                  {TECHNICAL_QUESTION_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {tEval(`questionKind.${kind}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {catalogLoading || catalogError ? null : (
              <p className="font-sans text-sm text-muted-foreground">
                {t("questions.catalogCount", { count: catalogChoices.length })}
              </p>
            )}
          </div>
          {catalogLoading ? (
            <LoadingSkeleton rows={4} />
          ) : catalogError ? (
            <ErrorState
              title={t("questions.catalogErrorTitle")}
              description={catalogError}
              action={
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    void loadCatalog()
                  }}
                >
                  {t("questions.catalogRetry")}
                </Button>
              }
            />
          ) : catalogChoices.length === 0 ? (
            catalogQuery.trim() || catalogKind != null ? (
              <EmptyState
                title={t("questions.catalogNoMatchesTitle")}
                description={t("questions.catalogNoMatchesDescription")}
                action={
                  <Button
                    variant="outline"
                    className="min-h-11"
                    onClick={clearCatalogFilters}
                  >
                    {t("questions.catalogClear")}
                  </Button>
                }
              />
            ) : (
              <EmptyState title={t("questions.emptyBank")} />
            )
          ) : (
            <ul className="flex flex-col gap-3">
              {catalogChoices.map((question) => {
                const meta = catalogQuestionMeta(question, t)
                return (
                  <li
                    key={question.id}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-vo-purple/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-sans text-sm font-medium text-foreground">
                        {question.prompt}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className={KIND_BADGE_CLASS}>
                          {tEval(`questionKind.${question.kind}`)}
                        </span>
                        {meta ? (
                          <span className="font-sans text-xs text-muted-foreground">
                            {meta}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      className="min-h-11 shrink-0"
                      aria-label={t("questions.attachNamed", {
                        prompt: question.prompt,
                      })}
                      onClick={() => attachCatalogQuestion(question)}
                    >
                      <Plus className="size-4" aria-hidden />
                      {t("questions.attach")}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </Modal>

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
      <StepIndicator
        navLabel={t("steps.navLabel")}
        steps={EDITOR_STEPS.map((id) => ({ id, label: t(`steps.${id}`) }))}
        currentIndex={stepIndex}
      />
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
  onAddFromCatalog,
  canEdit,
  onEdit,
  onPreview,
  canRegenerate,
  regeneratingQuestionId,
  regenerateLabel,
  regeneratingLabel,
  onRegenerate,
}: {
  form: EvaluationEditorForm
  attachedQuestions: MockQuestion[]
  disabled: boolean
  t: ReturnType<typeof useTranslations>
  tEval: ReturnType<typeof useTranslations>
  onRemove: (id: string) => void
  onMove: (index: number, direction: "up" | "down") => void
  onAddNew: () => void
  onAddFromCatalog: () => void
  canEdit: (id: string) => boolean
  onEdit: (id: string) => void
  onPreview: (id: string) => void
  canRegenerate: boolean
  regeneratingQuestionId: string | null
  regenerateLabel: string
  regeneratingLabel: string
  onRegenerate: (id: string) => void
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
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={disabled}
              onClick={onAddFromCatalog}
            >
              {t("questions.addFromCatalog")}
            </Button>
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
                  <div className="flex flex-wrap items-center gap-1">
                    {canRegenerate && question ? (
                      <Button
                        variant="outline"
                        className="h-9 whitespace-nowrap px-3 text-xs"
                        loading={regeneratingQuestionId === id}
                        disabled={disabled || regeneratingQuestionId !== null}
                        onClick={() => onRegenerate(id)}
                      >
                        {regeneratingQuestionId === id ? regeneratingLabel : regenerateLabel}
                      </Button>
                    ) : null}
                    <IconAction
                      label={t("questions.edit")}
                      disabled={disabled || !question || !canEdit(id)}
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
  t,
  linkToVacancy = false,
}: {
  form: EvaluationEditorForm
  t: ReturnType<typeof useTranslations>
  linkToVacancy?: boolean
}) {
  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-display text-base font-semibold text-foreground">
        {linkToVacancy
          ? t("publish.vacancySummaryTitle")
          : t("publish.summaryTitle")}
      </h2>
      <p className="font-sans text-sm text-foreground">{form.title}</p>
      <p className="rounded-md border border-border bg-muted/40 px-3 py-3 font-sans text-sm text-muted-foreground">
        {linkToVacancy
          ? t("publish.vacancyNotice")
          : t("publish.versionNotice")}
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
