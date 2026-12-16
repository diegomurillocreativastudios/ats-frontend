import { apiClient, type ApiClientError } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import { normalizeDurationEstimate } from "@/lib/pruebas/duration-estimate"
import type {
  AssessmentKind,
  AssessmentLifecycleStatus,
  MockAssessmentTest,
  MockAssessmentVersion,
  MockQuestion,
  MockQuestionOption,
  QuestionKind,
} from "@/lib/pruebas/types"

const TESTS_PATH = "/api/recruiter/assessments/tests"
const QUESTIONS_PATH = "/api/recruiter/assessments/questions"

export type AssessmentTestView = MockAssessmentTest
export type AssessmentVersionView = MockAssessmentVersion
/** UI question plus optional draft-link id used by reorder. */
export type AssessmentQuestionView = MockQuestion & {
  versionQuestionId?: string
}

export interface AssessmentTestDetailView {
  test: AssessmentTestView
  openDraft: AssessmentVersionView | null
  versions: AssessmentVersionView[]
  /** Questions for the current version (open draft or latest published). */
  currentQuestions: AssessmentQuestionView[]
}

export interface AssessmentVersionSnapshotView {
  version: AssessmentVersionView
  questions: AssessmentQuestionView[]
}

export interface AssessmentTestsListFilters {
  type?: AssessmentKind | null
  status?: AssessmentLifecycleStatus | null
  q?: string | null
  ownerCompanyId?: string | null
  page?: number | null
  pageSize?: number | null
}

export interface CreateAssessmentTestInput {
  title: string
  description: string
  kind: AssessmentKind
  ownerCompanyId?: string | null
  instructions?: string
  durationMinutes?: number
  maxAttempts?: number
  questions?: readonly MockQuestion[]
  /**
   * Catalog ids to send as questionId. Local drafts are omitted.
   * Combined with serverQuestionIds on update.
   */
  linkQuestionIds?: ReadonlySet<string>
}

export interface UpdateAssessmentTestInput {
  title?: string
  description?: string
  kind?: AssessmentKind
  ownerCompanyId?: string | null
  instructions?: string
  durationMinutes?: number
  /** Removes the time limit (IPIP copies). Ignored when durationMinutes is set. */
  clearDurationMinutes?: boolean
  maxAttempts?: number
  /** Full draft list. Omit to keep the metadata-only patch. */
  questions?: readonly MockQuestion[]
  /** Ids already returned by the server. Only those are sent as questionId. */
  serverQuestionIds?: ReadonlySet<string>
  /** Catalog links not yet on this draft. Also sent as questionId. */
  linkQuestionIds?: ReadonlySet<string>
}

export interface ReusableQuestionsFilters {
  ownerCompanyId?: string
  search?: string
  type?: QuestionKind | null
}

const KIND_TO_API: Record<AssessmentKind, string> = {
  technical: "Technical",
  psychometric: "Psychometric",
}

const KIND_FROM_API: Record<string, AssessmentKind> = {
  Technical: "technical",
  Psychometric: "psychometric",
  technical: "technical",
  psychometric: "psychometric",
}

const STATUS_TO_API: Record<AssessmentLifecycleStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
}

const STATUS_FROM_API: Record<string, AssessmentLifecycleStatus> = {
  Draft: "draft",
  Published: "published",
  Archived: "archived",
  draft: "draft",
  published: "published",
  archived: "archived",
}

const QUESTION_KIND_TO_API: Record<QuestionKind, string> = {
  single_choice: "SingleChoice",
  multiple_choice: "MultipleChoice",
  true_false: "TrueFalse",
  likert: "Likert",
  numeric: "Numeric",
  open: "OpenText",
  short_text: "ShortText",
}

const QUESTION_KIND_FROM_API: Record<string, QuestionKind> = {
  SingleChoice: "single_choice",
  MultipleChoice: "multiple_choice",
  TrueFalse: "true_false",
  Likert: "likert",
  Numeric: "numeric",
  OpenText: "open",
  Open: "open",
  ShortText: "short_text",
  short_text: "short_text",
  single_choice: "single_choice",
  multiple_choice: "multiple_choice",
  true_false: "true_false",
  likert: "likert",
  numeric: "numeric",
  open: "open",
}

const KNOWN_ERROR_CODES = new Set([
  "template_source_not_published",
  "assessment_is_template",
  "not_found",
  "not_draft",
  "not_published",
  "no_draft",
  "no_published_version",
  "test_archived",
  "questions_required",
  "questions_incompatible",
  "publish_integrity",
  "ipip_locked",
  "ipip_required",
  "ipip_official_instructions_required",
  "ipip_duration_below_minimum",
  "ai_unavailable",
  "ai_invalid_response",
])

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function pickString(
  raw: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = raw[key]
    if (value != null && String(value).trim() !== "") {
      return String(value).trim()
    }
  }
  return null
}

function pickNumber(
  raw: Record<string, unknown>,
  keys: string[],
  fallback = 0,
): number {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "number" && Number.isFinite(value)) {
      return value
    }
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return fallback
}

function pickBoolean(
  raw: Record<string, unknown>,
  keys: string[],
): boolean | null {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === "boolean") return value
  }
  return null
}

function testPath(testId: string, suffix = ""): string {
  return `${TESTS_PATH}/${encodeURIComponent(testId)}${suffix}`
}

export function buildAssessmentTestsQuery(
  filters: AssessmentTestsListFilters = {},
): string {
  const params = new URLSearchParams()
  if (filters.type) params.set("type", KIND_TO_API[filters.type])
  if (filters.status) params.set("status", STATUS_TO_API[filters.status])
  const q = filters.q?.trim()
  if (q) params.set("q", q)
  const owner = filters.ownerCompanyId?.trim()
  if (owner) params.set("ownerCompanyId", owner)
  if (filters.page != null && filters.page > 0) {
    params.set("page", String(filters.page))
  }
  if (filters.pageSize != null && filters.pageSize > 0) {
    params.set("pageSize", String(filters.pageSize))
  }
  const qs = params.toString()
  return qs === "" ? "" : `?${qs}`
}

export function getAssessmentApiErrorCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null
  const body = "body" in error ? (error as ApiClientError).body : undefined
  const record = asRecord(body)
  if (!record) return null
  const code = pickString(record, ["code"])
  if (!code) return null
  const normalized = code.trim()
  if (KNOWN_ERROR_CODES.has(normalized)) return normalized
  // Accept PascalCase service codes mapped to snake_case UI keys
  const snake = normalized
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .toLowerCase()
  return KNOWN_ERROR_CODES.has(snake) ? snake : normalized
}

function validationListMessage(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("body" in error)) {
    return null
  }
  const record = asRecord((error as ApiClientError).body)
  if (!record || !Array.isArray(record.errors)) return null
  const messages = record.errors.flatMap((item) => {
    const row = asRecord(item)
    const message = row ? pickString(row, ["message", "Message"]) : null
    return message ? [message] : []
  })
  if (messages.length === 0) return null
  return messages.join(" ")
}

export function resolveAssessmentErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = getAssessmentApiErrorCode(error)
  if (code && KNOWN_ERROR_CODES.has(code)) {
    return t(`errors.${code}`)
  }
  if (code === "validation") {
    const listed = validationListMessage(error)
    if (listed) return listed
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error as ApiClientError).status === 404
  ) {
    return t("errors.not_found")
  }
  return getApiErrorMessage(error)
}

function mapKind(raw: string | null): AssessmentKind {
  if (!raw) return "technical"
  return KIND_FROM_API[raw] ?? "technical"
}

function mapStatus(raw: string | null): AssessmentLifecycleStatus {
  if (!raw) return "draft"
  return STATUS_FROM_API[raw] ?? "draft"
}

/** BE enum: SingleChoice=0 … OpenText=4 */
const QUESTION_KIND_FROM_NUMBER: Record<number, QuestionKind> = {
  0: "single_choice",
  1: "multiple_choice",
  2: "true_false",
  3: "likert",
  4: "open",
  6: "short_text",
}

function mapQuestionKind(raw: string | number | null): QuestionKind | null {
  if (raw == null) return null
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return QUESTION_KIND_FROM_NUMBER[raw] ?? null
  }
  const asString = String(raw).trim()
  if (/^\d+$/.test(asString)) {
    return QUESTION_KIND_FROM_NUMBER[Number(asString)] ?? null
  }
  return QUESTION_KIND_FROM_API[asString] ?? null
}

export function normalizeAssessmentTest(
  raw: unknown,
): AssessmentTestView | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "testId", "assessmentId"])
  if (!id) return null
  return {
    id,
    companyId:
      pickString(record, ["ownerCompanyId", "companyId", "clientId"]) ??
      undefined,
    title: pickString(record, ["title", "name"]) ?? "—",
    description: pickString(record, ["description"]) ?? "",
    kind: mapKind(pickString(record, ["type", "category", "kind"])),
    lifecycleStatus: mapStatus(pickString(record, ["status", "lifecycleStatus"])),
    origin: (pickString(record, ["origin", "Origin"]) as AssessmentTestView["origin"]) ?? undefined,
    draftVersion: Math.max(
      0,
      Math.floor(
        pickNumber(record, ["draftVersionNumber", "draftVersion", "version"], 0),
      ),
    ),
    createdAt:
      pickString(record, [
        "createdAtUtc",
        "CreatedAtUtc",
        "createdAt",
        "CreatedAt",
        "created_at_utc",
        "created_at",
      ]) ?? "",
    ...readTemplateFields(record),
  }
}

function readTemplateFields(
  record: Record<string, unknown>,
): Partial<AssessmentTestView> {
  const out: Partial<AssessmentTestView> = {}
  const isTemplate = pickBoolean(record, ["isTemplate", "IsTemplate"])
  if (isTemplate != null) out.isTemplate = isTemplate
  const origin = pickString(record, ["origin", "Origin"])
  if (origin) out.origin = origin
  const area = pickString(record, ["area", "Area"])
  if (area) out.area = area
  const roleTitle = pickString(record, ["roleTitle", "RoleTitle"])
  if (roleTitle) out.roleTitle = roleTitle
  const seniority = pickString(record, ["seniority", "Seniority"])
  if (seniority) out.seniority = seniority
  const language = pickString(record, ["language", "Language"])
  if (language) out.language = language
  const updatedAt = pickString(record, ["updatedAtUtc", "updatedAt"])
  if (updatedAt) out.updatedAt = updatedAt
  if ("ownerCompanyId" in record) {
    out.ownerCompanyId = pickString(record, ["ownerCompanyId"])
  }
  return { ...out, ...readIpipFields(record) }
}

function readIpipFields(
  record: Record<string, unknown>,
): Partial<AssessmentTestView> {
  const out: Partial<AssessmentTestView> = {}
  if ("catalogFormCode" in record) {
    out.catalogFormCode = pickString(record, ["catalogFormCode"])
  }
  const locked = pickBoolean(record, ["isContentLocked", "IsContentLocked"])
  if (locked != null) out.isContentLocked = locked
  if ("sourceIpipInstrumentVersionId" in record) {
    out.sourceIpipInstrumentVersionId = pickString(record, [
      "sourceIpipInstrumentVersionId",
    ])
  }
  // Kept verbatim: the intro split compares this exact suffix.
  const official = record.ipipOfficialInstructions
  if (typeof official === "string" && official.trim() !== "") {
    out.ipipOfficialInstructions = official
  }
  const minimum = pickNumber(record, ["minimumDurationMinutes"], 0)
  if (minimum > 0) out.minimumDurationMinutes = Math.ceil(minimum)
  return out
}

function mapOptions(raw: unknown): MockQuestionOption[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item, index) => {
      const record = asRecord(item)
      if (!record) return null
      const id =
        pickString(record, ["id", "optionId", "Id", "OptionId"]) ??
        `opt-${index + 1}`
      const label =
        pickString(record, ["label", "text", "value", "Label", "Text", "Value"]) ??
        ""
      return { id, label }
    })
    .filter((item): item is MockQuestionOption => item != null)
}

function pickOptionsRaw(record: Record<string, unknown>): unknown {
  return record.options ?? record.Options
}

function correctFromTrueFalseOptions(raw: unknown): boolean | null {
  if (!Array.isArray(raw)) return null
  for (const item of raw) {
    const record = asRecord(item)
    if (!record) continue
    const value = pickString(record, [
      "value",
      "Value",
      "label",
      "Label",
      "text",
      "Text",
    ])
    if (!value || value.toLowerCase() !== "true") continue
    return (
      pickBoolean(record, ["isCorrect", "IsCorrect", "correct", "Correct"]) ??
      false
    )
  }
  return null
}

function correctIdsFromOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => {
      const record = asRecord(item)
      if (!record) return null
      const isCorrect =
        pickBoolean(record, ["isCorrect", "IsCorrect", "correct", "Correct"]) ??
        false
      if (!isCorrect) return null
      return pickString(record, ["id", "optionId", "Id", "OptionId"])
    })
    .filter((value): value is string => Boolean(value))
}

export function normalizeAssessmentQuestion(
  raw: unknown,
): AssessmentQuestionView | null {
  const wrapper = asRecord(raw)
  if (!wrapper) return null
  const nestedQuestion =
    asRecord(wrapper.question) ?? asRecord(wrapper.Question)
  // Content lives on the nested question; link ids stay on the wrapper.
  const record = nestedQuestion ?? wrapper
  const versionQuestionId =
    pickString(wrapper, ["versionQuestionId", "VersionQuestionId"]) ??
    pickString(record, ["versionQuestionId", "VersionQuestionId"]) ??
    undefined
  const id =
    pickString(wrapper, ["questionId", "QuestionId"]) ??
    pickString(record, ["questionId", "QuestionId"]) ??
    pickString(record, ["id", "Id"]) ??
    pickString(wrapper, ["id", "Id"])
  if (!id) return null
  const typeRaw = record.type ?? record.Type ?? record.kind ?? record.Kind ??
    record.questionType ?? record.QuestionType
  const kind =
    typeof typeRaw === "number"
      ? mapQuestionKind(typeRaw)
      : mapQuestionKind(
          typeRaw != null && String(typeRaw).trim() !== ""
            ? String(typeRaw).trim()
            : null,
        )
  if (!kind) return null
  const prompt =
    pickString(record, ["prompt", "text", "stem", "Prompt", "Text", "Stem"]) ??
    ""
  const optionsRaw = pickOptionsRaw(record)
  const linkMeta = versionQuestionId ? { versionQuestionId } : {}

  switch (kind) {
    case "single_choice": {
      const options = mapOptions(optionsRaw)
      const fromFlags = correctIdsFromOptions(optionsRaw)
      const correctOptionId =
        pickString(record, [
          "correctOptionId",
          "correctOption",
          "CorrectOptionId",
        ]) ??
        fromFlags[0] ??
        options[0]?.id ??
        ""
      return {
        id,
        kind,
        prompt,
        options,
        correctOptionId,
        points: Math.max(
          0,
          pickNumber(record, ["points", "score", "Points", "Score"], 1),
        ),
        ...linkMeta,
      }
    }
    case "multiple_choice": {
      const options = mapOptions(optionsRaw)
      const correctRaw =
        record.correctOptionIds ??
        record.correctOptions ??
        record.CorrectOptionIds ??
        record.CorrectOptions
      const fromArray = Array.isArray(correctRaw)
        ? correctRaw.map((value) => String(value)).filter(Boolean)
        : []
      const fromFlags = correctIdsFromOptions(optionsRaw)
      const correctOptionIds =
        fromArray.length > 0
          ? fromArray
          : fromFlags.length > 0
            ? fromFlags
            : options[0]
              ? [options[0].id]
              : []
      return {
        id,
        kind,
        prompt,
        options,
        correctOptionIds,
        points: Math.max(
          0,
          pickNumber(record, ["points", "score", "Points", "Score"], 1),
        ),
        ...linkMeta,
      }
    }
    case "true_false": {
      const explicit = pickBoolean(record, [
        "correct",
        "isCorrect",
        "expected",
        "Correct",
        "IsCorrect",
        "Expected",
      ])
      const correct =
        explicit ?? correctFromTrueFalseOptions(optionsRaw) ?? true
      return {
        id,
        kind,
        prompt,
        correct,
        points: Math.max(
          0,
          pickNumber(record, ["points", "score", "Points", "Score"], 1),
        ),
        ...linkMeta,
      }
    }
    case "likert": {
      return {
        id,
        kind,
        prompt,
        scaleMin: 1,
        scaleMax: 5,
        dimension:
          pickString(record, [
            "dimensionKey",
            "dimension",
            "trait",
            "DimensionKey",
            "Dimension",
            "Trait",
          ]) ?? "—",
        reversed:
          pickBoolean(record, [
            "reverseScored",
            "reversed",
            "isReversed",
            "ReverseScored",
            "Reversed",
            "IsReversed",
          ]) ?? false,
        ...linkMeta,
      }
    }
    case "numeric": {
      return {
        id,
        kind,
        prompt,
        expected: pickNumber(
          record,
          ["expected", "expectedValue", "Expected", "ExpectedValue"],
          0,
        ),
        tolerance: pickNumber(record, ["tolerance", "Tolerance"], 0),
        points: Math.max(
          0,
          pickNumber(record, ["points", "score", "Points", "Score"], 1),
        ),
        ...linkMeta,
      }
    }
    case "short_text": {
      return {
        id,
        kind,
        prompt,
        acceptedAnswers: mapOptions(optionsRaw)
          .map((option) => option.label)
          .filter((label) => label.trim() !== ""),
        points: Math.max(
          0,
          pickNumber(record, ["points", "score", "Points", "Score"], 1),
        ),
        ...linkMeta,
      }
    }
    case "open": {
      return {
        id,
        kind,
        prompt,
        rubric:
          pickString(record, [
            "rubric",
            "scoringRubric",
            "Rubric",
            "ScoringRubric",
          ]) ?? "",
        maxPoints: Math.max(
          0,
          pickNumber(
            record,
            ["maxPoints", "points", "MaxPoints", "Points"],
            1,
          ),
        ),
        ...linkMeta,
      }
    }
  }
}

export function normalizeAssessmentVersion(
  raw: unknown,
  fallbackTestId?: string,
): AssessmentVersionView | null {
  const record = asRecord(raw)
  if (!record) return null
  const id = pickString(record, ["id", "versionId"])
  if (!id) return null
  const testId =
    pickString(record, ["testId", "assessmentId", "assessmentTestId"]) ??
    fallbackTestId ??
    ""
  const isPublished =
    pickBoolean(record, ["isPublished", "published"]) ??
    Boolean(pickString(record, ["publishedAtUtc", "publishedAt"]))
  const publishedAt = isPublished
    ? (pickString(record, ["publishedAtUtc", "publishedAt"]) ?? undefined)
    : undefined

  const questionsRaw = Array.isArray(record.questions)
    ? record.questions
    : Array.isArray(record.Questions)
      ? record.Questions
      : []
  const questionIdsFromObjects = questionsRaw
    .map((item) => {
      const q = asRecord(item)
      if (!q) return null
      const nested = asRecord(q.question) ?? asRecord(q.Question)
      return (
        pickString(q, ["questionId", "QuestionId"]) ??
        (nested
          ? pickString(nested, ["questionId", "QuestionId", "id", "Id"])
          : null) ??
        pickString(q, ["id", "Id"])
      )
    })
    .filter((value): value is string => Boolean(value))
  const questionIdsArray = Array.isArray(record.questionIds)
    ? record.questionIds.map((value) => String(value)).filter(Boolean)
    : Array.isArray(record.QuestionIds)
      ? record.QuestionIds.map((value) => String(value)).filter(Boolean)
      : []

  return {
    id,
    testId,
    versionNumber: Math.max(
      0,
      Math.floor(pickNumber(record, ["versionNumber", "number"], 0)),
    ),
    instructions:
      typeof record.instructions === "string" ? record.instructions : "",
    ...(record.durationMinutes === null ? { hasNoTimeLimit: true } : {}),
    durationMinutes: Math.max(
      1,
      Math.floor(pickNumber(record, ["durationMinutes", "duration"], 45)),
    ),
    maxAttempts: Math.max(
      1,
      Math.floor(pickNumber(record, ["maxAttempts", "allowedAttempts"], 1)),
    ),
    publishedAt,
    questionIds:
      questionIdsFromObjects.length > 0
        ? questionIdsFromObjects
        : questionIdsArray,
    durationEstimate: normalizeDurationEstimate(
      record.durationEstimate ?? record.DurationEstimate,
    ),
  }
}

function extractQuestionsFromVersion(raw: unknown): AssessmentQuestionView[] {
  const record = asRecord(raw)
  if (!record) return []
  const questionsRaw = Array.isArray(record.questions)
    ? record.questions
    : Array.isArray(record.Questions)
      ? record.Questions
      : []
  return questionsRaw
    .map((item) => normalizeAssessmentQuestion(item))
    .filter((item): item is AssessmentQuestionView => item != null)
}

export function normalizeAssessmentTestDetail(
  raw: unknown,
): AssessmentTestDetailView | null {
  const root = asRecord(raw)
  if (!root) return null

  const nestedTest = asRecord(root.test) ?? asRecord(root.assessment)
  const normalized = normalizeAssessmentTest(nestedTest ?? root)
  if (!normalized) return null
  // IPIP detail fields may sit on the root when the test is nested.
  const test = nestedTest
    ? { ...readIpipFields(root), ...normalized }
    : normalized

  const openDraftRaw = root.openDraft ?? root.OpenDraft ?? null
  const openDraft = openDraftRaw
    ? normalizeAssessmentVersion(openDraftRaw, test.id)
    : null

  const versionsRaw = Array.isArray(root.versions)
    ? root.versions
    : Array.isArray(root.Versions)
      ? root.Versions
      : []
  const versions = versionsRaw
    .map((item) => normalizeAssessmentVersion(item, test.id))
    .filter((item): item is AssessmentVersionView => item != null)

  if (openDraft && !versions.some((version) => version.id === openDraft.id)) {
    versions.unshift(openDraft)
  }

  const current =
    openDraft ??
    [...versions]
      .filter((version) => version.publishedAt)
      .sort((a, b) => b.versionNumber - a.versionNumber)[0] ??
    null

  let currentQuestions: AssessmentQuestionView[] = []
  if (openDraftRaw) {
    currentQuestions = extractQuestionsFromVersion(openDraftRaw)
  }
  if (currentQuestions.length === 0 && current) {
    const matchingRaw = versionsRaw.find((item) => {
      const record = asRecord(item)
      return record && pickString(record, ["id", "versionId"]) === current.id
    })
    if (matchingRaw) {
      currentQuestions = extractQuestionsFromVersion(matchingRaw)
    }
  }
  if (currentQuestions.length === 0 && Array.isArray(root.questions)) {
    currentQuestions = root.questions
      .map((item) => normalizeAssessmentQuestion(item))
      .filter((item): item is AssessmentQuestionView => item != null)
  }
  if (currentQuestions.length === 0 && Array.isArray(root.Questions)) {
    currentQuestions = root.Questions
      .map((item) => normalizeAssessmentQuestion(item))
      .filter((item): item is AssessmentQuestionView => item != null)
  }

  if (current && currentQuestions.length > 0) {
    current.questionIds = currentQuestions.map((question) => question.id)
  }

  return {
    test,
    openDraft,
    versions,
    currentQuestions,
  }
}

export function normalizeAssessmentTestsList(
  raw: unknown,
): AssessmentTestView[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => normalizeAssessmentTest(item))
      .filter((item): item is AssessmentTestView => item != null)
  }
  const root = asRecord(raw)
  if (!root) return []
  const items = Array.isArray(root.items)
    ? root.items
    : Array.isArray(root.tests)
      ? root.tests
      : Array.isArray(root.data)
        ? root.data
        : []
  return items
    .map((item) => normalizeAssessmentTest(item))
    .filter((item): item is AssessmentTestView => item != null)
}

export function normalizeVersionSnapshot(
  raw: unknown,
  fallbackTestId?: string,
): AssessmentVersionSnapshotView | null {
  const version = normalizeAssessmentVersion(raw, fallbackTestId)
  if (!version) return null
  const questions = extractQuestionsFromVersion(raw)
  if (questions.length > 0) {
    version.questionIds = questions.map((question) => question.id)
  }
  return { version, questions }
}

/** Outbound wire body for BE (no option ids — server assigns GUIDs). */
export function questionToApiBody(
  question: MockQuestion,
): Record<string, unknown> {
  const base = {
    type: QUESTION_KIND_TO_API[question.kind],
    prompt: question.prompt,
  }
  switch (question.kind) {
    case "single_choice":
      return {
        ...base,
        options: question.options.map((option) => ({
          label: option.label,
          value: option.label,
          isCorrect: option.id === question.correctOptionId,
          weight: 1,
        })),
        points: question.points,
      }
    case "multiple_choice": {
      const correct = new Set(question.correctOptionIds)
      return {
        ...base,
        options: question.options.map((option) => ({
          label: option.label,
          value: option.label,
          isCorrect: correct.has(option.id),
          weight: 1,
        })),
        points: question.points,
      }
    }
    case "true_false":
      return {
        ...base,
        correct: question.correct,
        points: question.points,
      }
    case "likert":
      return {
        ...base,
        scaleMin: question.scaleMin,
        scaleMax: question.scaleMax,
        dimensionKey: question.dimension,
        reverseScored: question.reversed,
      }
    case "numeric":
      return {
        ...base,
        expected: question.expected,
        tolerance: question.tolerance,
        points: question.points,
      }
    case "open":
      return {
        ...base,
        rubric: question.rubric,
        maxPoints: question.maxPoints,
      }
    case "short_text":
      // Las opciones son las respuestas aceptadas, todas correctas (backend CA-15).
      return {
        ...base,
        points: question.points,
        options: question.acceptedAnswers
          .map((answer) => answer.trim())
          .filter((answer) => answer !== "")
          .map((answer) => ({ label: answer, value: answer, isCorrect: true, weight: 1 })),
      }
  }
}

export function questionKindToApi(kind: QuestionKind): string {
  return QUESTION_KIND_TO_API[kind]
}

export function buildReusableQuestionsQuery(
  filters: ReusableQuestionsFilters = {},
): string {
  const params = new URLSearchParams()
  const owner = filters.ownerCompanyId?.trim()
  if (owner) params.set("ownerCompanyId", owner)
  const search = filters.search?.trim()
  if (search) params.set("search", search)
  if (filters.type) params.set("type", questionKindToApi(filters.type))
  const qs = params.toString()
  return qs === "" ? "" : `?${qs}`
}

export function questionRowsForDraft(
  questions: readonly MockQuestion[],
  linkQuestionIds: ReadonlySet<string> | undefined,
): Record<string, unknown>[] {
  return questions.map((question) => {
    const row = questionToApiBody(question)
    if (!linkQuestionIds?.has(question.id)) return row
    row.questionId = question.id
    if (row.reverseScored === undefined) row.reverseScored = false
    return row
  })
}

function resolveLinkQuestionIds(input: {
  serverQuestionIds?: ReadonlySet<string>
  linkQuestionIds?: ReadonlySet<string>
}): ReadonlySet<string> | undefined {
  if (!input.serverQuestionIds && !input.linkQuestionIds) return undefined
  const ids = new Set<string>()
  input.serverQuestionIds?.forEach((id) => ids.add(id))
  input.linkQuestionIds?.forEach((id) => ids.add(id))
  return ids
}

function extractQuestionRows(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw
  const record = asRecord(raw)
  if (!record) return []
  for (const key of ["questions", "Questions", "items", "Items"]) {
    if (Array.isArray(record[key])) return record[key]
  }
  return []
}

export async function listReusableQuestions(
  filters: ReusableQuestionsFilters = {},
): Promise<AssessmentQuestionView[]> {
  const raw = await apiClient.get(
    `${QUESTIONS_PATH}${buildReusableQuestionsQuery(filters)}`,
  )
  return extractQuestionRows(raw)
    .map((item) => normalizeAssessmentQuestion(item))
    .filter((item): item is AssessmentQuestionView => item != null)
}

export function buildCompatibleQuestionDraft(
  kind: AssessmentKind,
): MockQuestion {
  if (kind === "psychometric") {
    return {
      id: "local-temp",
      kind: "likert",
      prompt: "Indica tu grado de acuerdo con el enunciado.",
      scaleMin: 1,
      scaleMax: 5,
      dimension: "Análisis",
      reversed: false,
    }
  }
  return {
    id: "local-temp",
    kind: "single_choice",
    prompt: "Selecciona la opción correcta.",
    options: [
      { id: "opt-a", label: "Opción A" },
      { id: "opt-b", label: "Opción B" },
    ],
    correctOptionId: "opt-a",
    points: 1,
  }
}

export async function listAssessmentTests(
  filters: AssessmentTestsListFilters = {},
): Promise<AssessmentTestView[]> {
  const query = buildAssessmentTestsQuery(filters)
  const raw = await apiClient.get(`${TESTS_PATH}${query}`)
  return normalizeAssessmentTestsList(raw)
}

export async function getAssessmentTestDetail(
  testId: string,
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.get(testPath(testId))
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { message: "not_found", code: "not_found" }
    throw err
  }
  return detail
}

export async function createAssessmentTest(
  input: CreateAssessmentTestInput,
): Promise<AssessmentTestDetailView> {
  const body: Record<string, unknown> = {
    title: input.title,
    description: input.description,
    type: KIND_TO_API[input.kind],
    instructions: input.instructions?.trim() ?? "",
    questions: questionRowsForDraft(
      input.questions ?? [],
      input.linkQuestionIds,
    ),
  }
  if (input.ownerCompanyId) {
    body.ownerCompanyId = input.ownerCompanyId
  }
  if (input.durationMinutes !== undefined) {
    body.durationMinutes = input.durationMinutes
  }
  if (input.maxAttempts !== undefined) {
    body.maxAttempts = input.maxAttempts
  }
  const raw = await apiClient.post(TESTS_PATH, body)
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) {
    throw new Error("Respuesta de creación inválida")
  }
  return detail
}

export async function updateAssessmentTest(
  testId: string,
  input: UpdateAssessmentTestInput & { questions: readonly MockQuestion[] },
): Promise<AssessmentTestDetailView>
export async function updateAssessmentTest(
  testId: string,
  input: UpdateAssessmentTestInput,
): Promise<AssessmentTestView>
export async function updateAssessmentTest(
  testId: string,
  input: UpdateAssessmentTestInput,
): Promise<AssessmentTestView | AssessmentTestDetailView> {
  const body: Record<string, unknown> = {}
  if (input.title !== undefined) body.title = input.title
  if (input.description !== undefined) body.description = input.description
  if (input.kind !== undefined) body.type = KIND_TO_API[input.kind]
  if (input.ownerCompanyId !== undefined) {
    body.ownerCompanyId = input.ownerCompanyId
  }
  if (input.instructions !== undefined) body.instructions = input.instructions
  if (input.durationMinutes !== undefined) {
    body.durationMinutes = input.durationMinutes
  } else if (input.clearDurationMinutes) {
    body.clearDurationMinutes = true
  }
  if (input.maxAttempts !== undefined) body.maxAttempts = input.maxAttempts
  if (input.questions !== undefined) {
    body.questions = questionRowsForDraft(
      input.questions,
      resolveLinkQuestionIds(input),
    )
  }
  const raw = await apiClient.patch(testPath(testId), body)
  if (input.questions !== undefined) {
    const detail = normalizeAssessmentTestDetail(raw)
    if (!detail) {
      throw new Error("Respuesta de actualización inválida")
    }
    return detail
  }
  const test = normalizeAssessmentTest(raw) ??
    (await getAssessmentTestDetail(testId)).test
  return test
}

export async function publishAssessmentTest(
  testId: string,
): Promise<AssessmentVersionView | null> {
  const raw = await apiClient.post(testPath(testId, "/publish"), {})
  const record = asRecord(raw)
  // La respuesta es la prueba con `versions`: su `id` es el de la prueba, no el de la versión.
  // Hay que tomar la versión publicada más reciente (sin depender de durationMinutes, que puede ser null).
  const versionsRaw = record
    ? Array.isArray(record.versions)
      ? record.versions
      : Array.isArray(record.Versions)
        ? record.Versions
        : null
    : null
  if (versionsRaw) {
    // `isPublished` manda sobre la fecha: el backend puede no enviar `publishedAtUtc`.
    const published = versionsRaw
      .filter((item) => {
        const row = asRecord(item)
        return (
          row !== null &&
          (pickBoolean(row, ["isPublished", "published"]) ??
            Boolean(pickString(row, ["publishedAtUtc", "publishedAt"])))
        )
      })
      .map((item) => normalizeAssessmentVersion(item, testId))
      .filter((item): item is AssessmentVersionView => item != null)
      .sort((a, b) => b.versionNumber - a.versionNumber)
    return published[0] ?? null
  }
  return normalizeAssessmentVersion(raw, testId)
}

/** Publica y vincula la prueba a su vacante (`?linkToVacancy=true`). 400 `vacancy_missing` si no tiene vacante. */
export async function publishAssessmentTestLinked(
  testId: string,
): Promise<{ vacancyLinkId: string | null }> {
  const raw = await apiClient.post(
    `${testPath(testId, "/publish")}?linkToVacancy=true`,
    {},
  )
  const link =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>).vacancyLinkId
      : null
  return { vacancyLinkId: typeof link === "string" && link ? link : null }
}

export async function openAssessmentTestDraft(
  testId: string,
): Promise<AssessmentTestDetailView> {
  await apiClient.post(testPath(testId, "/versions"), {})
  return getAssessmentTestDetail(testId)
}

export async function archiveAssessmentTest(
  testId: string,
): Promise<AssessmentTestView> {
  const raw = await apiClient.post(testPath(testId, "/archive"), {})
  const test = normalizeAssessmentTest(raw)
  if (test) return test
  return (await getAssessmentTestDetail(testId)).test
}

export async function deleteAssessmentTest(testId: string): Promise<void> {
  await apiClient.delete(testPath(testId))
}

export async function duplicateAssessmentTest(
  testId: string,
  title: string,
): Promise<AssessmentTestView> {
  const raw = await apiClient.post(testPath(testId, "/duplicate"), { title })
  const test = normalizeAssessmentTest(raw)
  if (!test) {
    throw new Error("Respuesta de duplicado inválida")
  }
  return test
}

export async function getAssessmentVersionSnapshot(
  testId: string,
  versionId: string,
): Promise<AssessmentVersionSnapshotView> {
  const raw = await apiClient.get(
    testPath(testId, `/versions/${encodeURIComponent(versionId)}`),
  )
  const snapshot = normalizeVersionSnapshot(raw, testId)
  if (!snapshot) {
    const err = new Error("not_found") as ApiClientError
    err.status = 404
    err.body = { message: "not_found", code: "not_found" }
    throw err
  }
  return snapshot
}

function pickQuestionFromDetailOrRaw(
  raw: unknown,
  fallbackId?: string,
): AssessmentQuestionView | null {
  const direct = normalizeAssessmentQuestion(raw)
  if (direct) return direct
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail || detail.currentQuestions.length === 0) return null
  if (fallbackId) {
    const match = detail.currentQuestions.find((item) => item.id === fallbackId)
    if (match) return match
  }
  return detail.currentQuestions[detail.currentQuestions.length - 1] ?? null
}

export async function createAssessmentQuestion(
  testId: string,
  question: MockQuestion,
): Promise<AssessmentQuestionView> {
  const raw = await apiClient.post(
    testPath(testId, "/questions"),
    questionToApiBody(question),
  )
  const created = pickQuestionFromDetailOrRaw(raw)
  if (!created) {
    throw new Error("Respuesta de pregunta inválida")
  }
  return created
}

export async function updateAssessmentQuestion(
  testId: string,
  questionId: string,
  question: MockQuestion,
): Promise<AssessmentQuestionView> {
  const raw = await apiClient.patch(
    testPath(testId, `/questions/${encodeURIComponent(questionId)}`),
    questionToApiBody(question),
  )
  const updated = pickQuestionFromDetailOrRaw(raw, questionId)
  if (!updated) {
    return { ...question, id: questionId }
  }
  return updated
}

export async function deleteAssessmentQuestion(
  testId: string,
  questionId: string,
): Promise<void> {
  await apiClient.delete(
    testPath(testId, `/questions/${encodeURIComponent(questionId)}`),
  )
}

/**
 * Reorders draft questions. Pass version-link ids when available
 * (`versionQuestionId` from the detail DTO); falls back to question ids.
 */
export async function reorderAssessmentQuestions(
  testId: string,
  orderedIds: string[],
): Promise<void> {
  await apiClient.put(testPath(testId, "/questions/order"), {
    versionQuestionIds: orderedIds,
    questionIds: orderedIds,
  })
}

/** Resolve reorder payload ids preferring versionQuestionId. */
export function resolveVersionQuestionOrderIds(
  orderedQuestionIds: string[],
  questions: readonly AssessmentQuestionView[],
): string[] {
  const byId = new Map(questions.map((question) => [question.id, question]))
  return orderedQuestionIds.map((id) => {
    const question = byId.get(id)
    return question?.versionQuestionId ?? id
  })
}

export async function regenerateAssessmentQuestion(
  testId: string,
  questionId: string,
): Promise<AssessmentTestDetailView> {
  const raw = await apiClient.post(
    testPath(testId, `/questions/${encodeURIComponent(questionId)}/regenerate`),
    {},
  )
  const detail = normalizeAssessmentTestDetail(raw)
  if (!detail) {
    return getAssessmentTestDetail(testId)
  }
  return detail
}
