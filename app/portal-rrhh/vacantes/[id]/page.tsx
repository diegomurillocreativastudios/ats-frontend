"use client";

import { useState, useEffect, useCallback, useMemo, useRef, Suspense } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Briefcase,
  Building2,
  Calendar,
  CalendarCheck,
  CheckSquare,
  ClipboardList,
  FileText,
  Gift,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  Phone,
  Scale,
  Search,
  Sparkles,
  Trash2,
  User,
  Users,
  UserX,
} from "lucide-react";
import { GiBrain } from "react-icons/gi";
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell";
import Snackbar from "@/components/ui/Snackbar";
import { CopyPublicVacancyLinkButton } from "@/components/shared/copy-public-vacancy-link-button";
import { apiClient } from "@/lib/api"
import { listAdminVacancyCatalog } from "@/lib/api/admin-vacancy-catalogs"
import { currentRelativeUrl } from "@/lib/navigation/return-to"
import { buildApplicationSuitePath } from "@/lib/rrhh/application-suite-path"
import { buildEvaluationOverviewPath } from "@/lib/rrhh/evaluation-overview"
import { listRecruiterDataProtectionLaws } from "@/lib/api/data-protection-laws"
import {
  adminStagesCatalogHref,
  listCompanyApplicantStatuses,
  listRecruiterCompanies,
  listRecruiterStages,
  resolveVacancyCompanyId,
} from "@/lib/api/recruiter-companies"
import {
  isVacancyReadOnlyConflict,
  mapVacancyCompanyPatchError,
  patchVacancyClientCompany,
  patchVacancyIsPublished,
} from "@/lib/api/recruiter-vacancies"
import { ActivateVacancyButton } from "@/components/rrhh/ActivateVacancyButton"
import { finishVacancyProcess } from "@/lib/api/recruiter-vacancy-finish"
import { canFinishVacancyProcess } from "@/lib/vacancies/can-finish-vacancy-process"
import { fetchRecruiterVacancyByPathSegment } from "@/lib/api/recruiter-vacancy-by-path"
import { fetchFilteredApplicants } from "@/lib/api/vacancy-applications"
import {
  KanbanCriteriaBadge,
  KanbanCriteriaFiltersContext,
} from "@/components/rrhh/kanban-criteria/kanban-criteria-badge"
import { KanbanCriteriaFilterBar } from "@/components/rrhh/kanban-criteria/kanban-criteria-filter-bar"
import {
  EMPTY_KANBAN_CRITERIA_FILTERS,
  countActiveKanbanCriteria,
  kanbanCriteriaKey,
  readKanbanCriteriaFromUrl,
  writeKanbanCriteriaToUrl,
  type KanbanCriteriaFilters,
} from "@/lib/vacancies/kanban-criteria-filters"
import { unwrapListArray } from "@/lib/api/query-paging"
import {
  extractStructuredApiErrorMessage,
  getApiErrorMessage,
} from "@/lib/api-error"
import { buildSafeLogoDataUri } from "@/lib/safe-logo-data-uri"
import {
  formatApplicationSourceBadge,
  isPersonalApplicationSource,
} from "@/lib/application-source"
import DeleteConfirmModal from "@/components/rrhh/DeleteConfirmModal"
import { AssessmentStageOpenButton } from "@/components/rrhh/assessment-stage/assessment-stage-open-button"
import { AssessmentStageSendDialog } from "@/components/rrhh/assessment-stage/assessment-stage-send-dialog"
import {
  normalizeAssessmentPrompt,
  type AssessmentPrompt,
} from "@/lib/api/recruiter-assessment-stage-send"
import { HiredCandidateBadge } from "@/components/rrhh/hired-candidate-badge"
import { readCandidateHired } from "@/lib/rrhh/candidate-hired"
import { CandidateRestrictionBadges } from "@/components/rrhh/restrictions/CandidateRestrictionBadges"
import RestrictCandidateModal, {
  type RestrictCandidateResult,
} from "@/components/rrhh/restrictions/RestrictCandidateModal"
import { readCandidateRestrictionSummary } from "@/lib/api/candidate-restrictions"
import RematchButton from "@/components/rrhh/RematchButton"
import { ExportXlsxButton } from "@/components/shared/ExportXlsxButton"
import { VacancyReadOnlyBanner } from "@/components/rrhh/VacancyReadOnlyBanner"
import { VacancyAiClosedNotice } from "@/components/rrhh/VacancyAiClosedNotice"
import { isVacancyClosedForAi } from "@/lib/vacancies/is-vacancy-closed-for-ai"
import { VacancyFinishedSummary } from "@/components/rrhh/VacancyFinishedSummary"
import { FinishVacancyProcessModal } from "@/components/rrhh/FinishVacancyProcessModal"
import { VacancyPasteConfirmModal } from "@/components/rrhh/vacancy-paste-confirm-modal"
import { VacancyLocationFields } from "@/components/rrhh/VacancyLocationFields"
import { VacancyAllowedCountriesFields } from "@/components/rrhh/VacancyAllowedCountriesFields"
import {
  appendAllowedCountriesToPayload,
  isAllowedCountriesSelectionValid,
  readVacancyAllowedCountries,
  sameAllowedCountries,
} from "@/lib/vacancies/allowed-countries"
import { VacancyDataProtectionLawsField } from "@/components/rrhh/VacancyDataProtectionLawsField"
import { RequirementsDisplay } from "@/components/rrhh/requirements-display"
import { toRequirementStorageKey } from "@/lib/vacancies/format-requirement-key"
import {
  buildRecruiterVacancyPath,
  isVacancyGuid,
  isVacancyPublicLinkShareable,
  readPublicSlug,
} from "@/lib/vacancies/vacancy-public-path"
import {
  normalizeLinkedInShareReason,
  type PublishVacancyOnLinkedInOutcome,
} from "@/lib/api/linkedin-vacancy-share"
import { PublishVacancyOnLinkedInButton } from "@/components/rrhh/publish-vacancy-on-linkedin-button"
import { VacancyDelimitedText } from "@/components/rrhh/vacancy-delimited-text"
import { VacancyDetailsCard } from "@/components/rrhh/vacancy-details-readout"
import { VacancySalaryCard } from "@/components/rrhh/vacancy-salary-card"
import { VacancyReadOnlyIdentity } from "@/components/rrhh/vacancy-read-only-identity"
import { VacancyPublicationSwitch } from "@/components/rrhh/vacancy-publication-switch"
import { CandidateProfileModal } from "@/components/rrhh/candidate-profile-modal"
import { TechnicalSheetModal } from "@/components/rrhh/technical-sheet/technical-sheet-modal"
import { readRecruiterGuide } from "@/lib/vacancies/recruiter-guide"
import {
  InterviewFeedbackModal,
  type InterviewFeedbackCompletePayload,
} from "@/components/rrhh/interview-feedback-modal"
import { EvaluationFollowUpModal } from "@/components/rrhh/evaluation-follow-up-modal"
import { InterviewCreateModal } from "@/components/rrhh/interviews/interview-create-modal"
import { InterviewDetailModal } from "@/components/rrhh/interviews/interview-detail-modal"
import {
  getInterviewsByVacancy,
  type Interview,
} from "@/lib/api/interviews"
import {
  AiDisclosureBadge,
  AiDisclosureNotice,
  AiKpiCard,
} from "@/components/rrhh/AiDisclosure"
import { VacancyAiSearchLoadingState } from "@/components/rrhh/vacancy-ai-search-loading-state"
import { VacancyPreliminaryMatchProgress } from "@/components/rrhh/vacancy-preliminary-match-progress"
import {
  buildPersonIdentityKeySet,
  filterCandidatesNotInProcess,
  getApplicantPrimaryScore01,
  shownScore,
  getCandidateId,
  getKanbanRowId,
  isPersonInIdentitySet,
  normalizeKanbanStage,
  parseFallbackKanbanStages,
  pickApplicantDisplayName,
  resolveOrderedStageNames,
  type VacancyApplicantLike,
} from "@/lib/rrhh/vacancy-pipeline-stats"
import { readExpectedSalaryUsdDisplay } from "@/lib/rrhh/read-expected-salary-usd"
import {
  buildManualSearchResults,
  mapBankCandidateToMatchCard,
} from "@/lib/rrhh/manual-candidate-search"
import { runVacancyPreliminaryMatchBatch } from "@/lib/rrhh/run-vacancy-preliminary-match-batch"
import {
  isApplicationWithdrawn,
  isApplicationWithdrawnError,
  readApplicationWithdrawnMessage,
  readWithdrawnAtUtc,
} from "@/lib/rrhh/application-withdrawal"
import { listRecruiterCandidatesAll } from "@/lib/api/recruiter-candidates"
import { QUERY_FETCH_ALL_PAGE_SIZE } from "@/lib/api/query-paging"
import {
  isFinalApplicationStatus,
  isHiredTerminalStage,
  isRejectionShortcutStage,
  validateStageMove,
} from "@/lib/recruiter/stage-move-validation"
import {
  buildActiveInterviewIdByCandidate,
  isInterviewPipelineStage,
  readApplicationId,
  readHasInterviewFeedbackFromApplicant,
  readInterviewDoneFromApplicant,
  resolveInterviewKanbanCardControls,
  validateInterviewStageLeaveMove,
  type VacancyInterviewsLoadState,
} from "@/lib/recruiter/interview-stage"
import { getVacancyAssessmentTab } from "@/lib/api/recruiter-assessment-wizard"
import {
  assessmentStageIdsFromTab,
  shouldShowAssessmentSendButton,
} from "@/lib/pruebas/auto-assign-stage"
import { isEvaluationPipelineStage } from "@/lib/recruiter/evaluation-stage"
import {
  buildAssessmentCompletedByApplication,
  resolveEvaluationKanbanCardControls,
} from "@/lib/recruiter/evaluation-follow-up"
import { listAllAssessmentAssignmentsForVacancy } from "@/lib/api/recruiter-assessments-assignments"
import {
  downloadRecruiterCandidateCv,
  isRecruiterCandidateCvError,
} from "@/lib/api/recruiter-candidate-cv"
import { getInitials } from "@/lib/getInitials";
import { readVacancyIsActive } from "@/lib/vacancies/read-vacancy-is-active";
import { readVacancyIsPublished } from "@/lib/vacancies/read-vacancy-is-published";
import {
  getVacancyRecruiterReadOnlyReason,
  isVacancyRecruiterReadOnly,
  vacancyRecruiterReadOnlyTitle,
} from "@/lib/vacancies/read-vacancy-recruiter-read-only";
import {
  appendVacancyLocationToPayload,
  normalizeStateCode,
  readVacancyStateCode,
} from "@/lib/vacancies/vacancy-location";
import {
  normalizeDataProtectionLawIds,
  sameDataProtectionLawIds,
  suggestDataProtectionLawIds,
} from "@/lib/vacancies/data-protection-law-suggestion";
import {
  mergeLinkedLawOptions,
  readVacancyDataProtectionLawIds,
  readVacancyDataProtectionLaws,
  type VacancyDataProtectionLaw,
} from "@/lib/vacancies/vacancy-data-protection-laws";
import { formatVacancyDetailDocumentTitle } from "@/lib/pageTitles";
import {
  getVacancyDepartmentId,
  getVacancyDepartmentLabel,
  getVacancyDepartmentSummary,
  getVacancyModalityId,
  getVacancyModalityLabel,
  getVacancyModalitySummary,
  getVacancyPresentationDueAtUtc,
  getVacancyTypeId,
  getVacancyTypeLabel,
  getVacancyTypeSummary,
  mapActiveCatalogItemsToOptions,
  mergeCatalogOption,
} from "@/lib/vacancy-catalogs";
import {
  dateInputValueToPresentationDueAtUtc,
  formatPresentationDueAtLabel,
  isPresentationDueOverdue,
  presentationDueAtUtcToDateInputValue,
  suggestPresentationDueAtUtc,
} from "@/lib/vacancies/presentation-due-at";
import { getVacancyStatusLabel } from "@/lib/vacancies/vacancy-status-labels";
import { VACANCY_STATUS_STYLES } from "@/lib/vacancies/vacancy-status-styles";
import {
  buildVacancyClipboardPayload,
  clipboardPayloadToRequirementRows,
  readVacancyClipboard,
  resolveClipboardCatalogId,
  writeVacancyClipboard,
  type VacancyClipboardPayload,
} from "@/lib/vacancies/vacancy-clipboard";

const LOCALE_DATE_MAP = {
  es: "es-CL",
  en: "en-US",
  it: "it-IT",
  de: "de-DE",
  fr: "fr-FR",
};

const formatDate = (value, locale = "es") => {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const dateLocale = LOCALE_DATE_MAP[locale] ?? locale;
  return d.toLocaleDateString(dateLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatShortDate = (value, locale = "es") => {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const dateLocale = LOCALE_DATE_MAP[locale] ?? locale;
  return d.toLocaleDateString(dateLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const emptyToDash = (value) =>
  value != null && String(value).trim() !== "" ? String(value).trim() : "—";

/** Mensaje legible desde el objeto que lanza `apiClient` en errores HTTP. */
const extractApiErrorMessage = (err) => {
  if (err == null) return null
  if (typeof err === "string") return err
  const msg =
    err.message ??
    err.detail ??
    err.title ??
    (typeof err.errors === "string" ? err.errors : null)
  if (msg != null && String(msg).trim() !== "") return String(msg).trim()
  if (Array.isArray(err.errors)) {
    const first = err.errors[0]
    if (typeof first === "string") return first
    if (first?.message) return String(first.message)
  }
  return null
}

/**
 * El API de move-to-stage exige un "estado de postulación por defecto" en la empresa.
 * Si falta, el backend devuelve un mensaje en inglés; aquí lo traducimos y damos contexto.
 */
type ApplicationActionNotice = {
  text: string
  showEstadosLink: boolean
  /** Presente cuando el 409 es `APPLICATION_WITHDRAWN`. */
  withdrawn?: boolean
}

/** 409 `APPLICATION_WITHDRAWN`: se muestra el `message` del backend tal cual. */
const normalizeApplicationWithdrawnError = (err, t): ApplicationActionNotice | null =>
  isApplicationWithdrawnError(err)
    ? {
        text:
          readApplicationWithdrawnMessage(err) ?? t("errors.applicationWithdrawn"),
        showEstadosLink: false,
        withdrawn: true,
      }
    : null

const normalizeMoveStageError = (err, t): ApplicationActionNotice => {
  const withdrawn = normalizeApplicationWithdrawnError(err, t)
  if (withdrawn) return withdrawn
  const fallback = t("errors.moveStageFailed")
  const raw = extractApiErrorMessage(err) ?? fallback
  const lower = raw.toLowerCase()
  const errorCode =
    typeof err?.body?.code === "string"
      ? String(err.body.code).trim().toLowerCase()
      : typeof err?.code === "string"
        ? String(err.code).trim().toLowerCase()
        : ""
  if (
    errorCode === "interview_not_done" ||
    lower.includes("interview has not been marked as done")
  ) {
    return {
      text: t("errors.interviewNotDone"),
      showEstadosLink: false,
    }
  }
  if (
    errorCode === "interview_feedback_required" ||
    (lower.includes("interview feedback") && lower.includes("required"))
  ) {
    return {
      text: t("errors.interviewFeedbackRequired"),
      showEstadosLink: false,
    }
  }
  const isDefaultStatusMissing =
    lower.includes("default application status") ||
    lower.includes("missing default application status")
  if (isDefaultStatusMissing) {
    return {
      text: t("errors.missingDefaultApplicationStatus"),
      showEstadosLink: true,
    }
  }
  const isSequentialConflict =
    err?.status === 409 ||
    lower.includes("adjacent pipeline stage") ||
    lower.includes("final stage that is not the hiring")
  if (isSequentialConflict) {
    return {
      text: t("errors.stageMoveConflict"),
      showEstadosLink: false,
    }
  }
  return { text: raw, showEstadosLink: false }
}

const normalizeApplicationStatusError = (err, t): ApplicationActionNotice => {
  const withdrawn = normalizeApplicationWithdrawnError(err, t)
  if (withdrawn) return withdrawn
  const fallback = t("errors.updateApplicationStatusFailed")
  const raw = extractApiErrorMessage(err) ?? fallback
  const lower = raw.toLowerCase()
  const errorCode =
    typeof err?.body?.code === "string"
      ? String(err.body.code).trim().toLowerCase()
      : typeof err?.code === "string"
        ? String(err.code).trim().toLowerCase()
        : ""
  if (
    errorCode === "interview_not_done" ||
    lower.includes("interview has not been marked as done")
  ) {
    return {
      text: t("errors.interviewNotDone"),
      showEstadosLink: false,
    }
  }
  return { text: raw, showEstadosLink: false }
}

const normalizeStageMoveValidationError = (code, t) => {
  if (code === "final_status_required") {
    return {
      text: t("errors.finalStatusRequiredForStageMove"),
      showEstadosLink: true,
    }
  }
  if (code === "skip_not_allowed") {
    return {
      text: t("errors.stageSkipNotAllowed"),
      showEstadosLink: false,
    }
  }
  if (code === "interview_not_done") {
    return {
      text: t("errors.interviewNotDone"),
      showEstadosLink: false,
    }
  }
  if (code === "interview_feedback_required") {
    return {
      text: t("errors.interviewFeedbackRequired"),
      showEstadosLink: false,
    }
  }
  return {
    text: t("errors.moveStageFailed"),
    showEstadosLink: false,
  }
}

/** Converts any value to a string safe for React (never render an object). */
const safeString = (value) => {
  if (value == null) return "—";
  if (typeof value === "string") return value.trim() || "—";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([k, v]) => {
        if (v != null && typeof v === "object") return `${k}: ${JSON.stringify(v)}`;
        return `${k}: ${v}`;
      })
      .join(", ");
  }
  return "—";
};

const STATUS_STYLES = VACANCY_STATUS_STYLES;

const normalizeVacancyStatusKey = (status) => {
  if (!status) return "activa";
  const key = String(status).toLowerCase();
  if (key === "open") return "activa";
  if (key === "closed") return "cerrada";
  if (key === "paused") return "pausada";
  if (key === "draft") return "borrador";
  return key;
};

const getStatusStyleKey = (status) => {
  if (!status) return "activa";
  const key = String(status).toLowerCase();
  return STATUS_STYLES[key] ? key : "activa";
};

const getStatusConfig = (status, t) => {
  const styleKey = getStatusStyleKey(status);
  const styles = STATUS_STYLES[styleKey] ?? STATUS_STYLES.activa;
  const mapperKey = normalizeVacancyStatusKey(status);
  const label = getVacancyStatusLabel(mapperKey, t) || String(status ?? "");
  return { ...styles, label };
};

const AI_EFFICIENCY_KPI_KEYS = [
  {
    titleKey: "kpis.preliminarySearchTitle",
    valueKey: "kpis.preliminarySearchSubtitle",
    helperKey: "kpis.prioritizationTitle",
  },
  {
    titleKey: "kpis.preliminaryMatchTitle",
    valueKey: "kpis.preliminaryMatchSubtitle",
    helperKey: "kpis.preliminaryMatchGoal",
  },
  {
    titleKey: "kpis.coverageTitle",
    valueKey: "kpis.coverageSubtitle",
    helperKey: "kpis.coverageHint",
  },
] as const;

const REQUIREMENT_SCALE_MIN = 1;
const REQUIREMENT_SCALE_MAX = 10;

const createEmptyRequirement = () => ({
  id: crypto.randomUUID?.() ?? `req-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  requirementName: "",
  requirementValue: "",
  scale: 5,
});

const vacancyInfoCardClass =
  "flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm";
const vacancyInfoCardBodyClass =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1";

function vacancyHasRequirements(value: unknown): boolean {
  if (value == null) return false
  if (typeof value === "string") return value.trim() !== ""
  if (Array.isArray(value)) {
    return value.some((item) => item != null && String(item).trim() !== "")
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(
      ([key, entryValue]) =>
        !String(key).startsWith("additionalProp") &&
        entryValue != null &&
        String(entryValue).trim() !== ""
    )
  }
  return false
}

const MatchCard = ({
  match,
  candidateId,
  isSelected,
  onToggle,
  showVerPerfil = false,
  showScore = true,
  aiLabel = null,
  readOnly = false,
}) => {
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching");
  const locale = useLocale();
  const [showModal, setShowModal] = useState(false);
  const initials = getInitials(
    emptyToDash(match.name) !== "—" ? match.name : "",
    match.email ?? ""
  );

  const handleCheckboxChange = (e) => {
    onToggle?.(candidateId, e.target.checked);
  };

  const handleOpenModal = () => setShowModal(true);
  const handleCloseModal = () => setShowModal(false);
  const salaryExpectationDisplay = readExpectedSalaryUsdDisplay(match);

  return (
    <>
      <article
        className="rounded-xl border border-border bg-card p-5"
        aria-label={tMatching("aria.candidateCard", { name: emptyToDash(match.name) })}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <div className="flex shrink-0 items-start gap-3">
              <label
                className={`flex items-center justify-center rounded ${readOnly ? "cursor-not-allowed opacity-60" : "cursor-pointer focus-within:ring-2 focus-within:ring-vo-purple focus-within:ring-offset-2"}`}
                aria-label={tMatching("aria.selectCandidate", { name: emptyToDash(match.name) })}
              >
                <input
                  type="checkbox"
                  checked={isSelected ?? false}
                  onChange={handleCheckboxChange}
                  disabled={readOnly}
                  className="h-4 w-4 rounded border-border text-vo-purple focus:ring-vo-purple focus:ring-offset-0 disabled:cursor-not-allowed"
                  aria-label={tMatching("aria.selectCandidate", { name: emptyToDash(match.name) })}
                />
              </label>
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-vo-purple font-sans text-base font-semibold text-white"
                aria-hidden
              >
                {initials}
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {aiLabel ? (
                <div className="mb-1">
                  <AiDisclosureBadge label={aiLabel} />
                </div>
              ) : null}
              <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-base font-semibold text-foreground">
                {emptyToDash(match.name)}
                <HiredCandidateBadge hired={readCandidateHired(match)} />
              </h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-sans text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {emptyToDash(match.email)}
                </span>
                {match.phone != null && String(match.phone).trim() !== "" && (
                  <span className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {emptyToDash(match.phone)}
                  </span>
                )}
              </div>
              <p
                className={
                  salaryExpectationDisplay
                    ? "font-sans text-sm font-semibold text-foreground"
                    : "font-sans text-sm text-muted-foreground"
                }
              >
                {tMatching("salaryExpectation")}:{" "}
                {salaryExpectationDisplay ?? tMatching("salaryExpectationUnset")}
              </p>
              <p className="font-sans text-xs text-muted-foreground">
                {tMatching("uploadedPrefix")} {formatDate(match.uploadedAt, locale)}
              </p>
            </div>
          </div>
          {(showScore || showVerPerfil) && (
            <div className="flex flex-wrap items-center gap-3">
              {showScore ? (
                <div className="flex flex-col items-center rounded-lg bg-muted/50 px-4 py-2">
                  <span className="font-sans text-lg font-semibold text-foreground">
                    {(() => {
                      const score01 = getApplicantPrimaryScore01(match)
                      return score01 != null ? (score01 * 100).toFixed(2) : "—"
                    })()}
                  </span>
                  <span className="font-sans text-xs text-muted-foreground">
                    {tMatching("score")}
                  </span>
                </div>
              ) : null}
              {showVerPerfil && (
                <button
                  type="button"
                  onClick={handleOpenModal}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                  aria-label={tMatching("aria.viewCandidate", { name: emptyToDash(match.name) })}
                >
                  <GiBrain className="h-4 w-4" aria-hidden />
                  {tMatching("viewProfile")}
                </button>
              )}
            </div>
          )}
        </div>
      </article>
      {showVerPerfil && showModal && (
        <CandidateProfileModal
          match={match}
          candidateId={candidateId}
          uploadedAtLabel={`${tMatching("uploadedPrefix")} ${formatDate(match.uploadedAt, locale)}`}
          onClose={handleCloseModal}
        />
      )}
    </>
  );
};

const mapStatusFromApi = (item, index = 0) => {
  const id = String(item?.id ?? item?.uuid ?? index);
  const name = item?.name ?? item?.status_name ?? "";
  const final = Boolean(item?.final ?? item?.isFinal ?? item?.is_final);
  return { id, name, final };
};

const KanbanCard = ({
  match,
  candidateId,
  stage,
  stageId = null,
  isInterviewStage = false,
  isEvaluationStage = false,
  hasAssessmentsForStage = false,
  assessmentCompleted = false,
  assignmentsReady = false,
  statuses,
  currentStatusId,
  onStatusChange,
  statusSelectDisabled,
  vacancyId = null,
  vacancyTitle = null,
  readOnly: vacancyReadOnly = false,
  shortcutStages = [],
  onMoveToStage,
  onPipelineDragStart,
  onPipelineDragEnd,
  onInterviewFeedbackComplete = () => {},
  onTechnicalSheetDisplayCopySaved = () => {},
  interviewsLoadState = "idle",
  activeInterviewId = null,
  onInterviewBoardRefresh = () => {},
  onCandidateRestricted = () => {},
}: {
  interviewsLoadState?: VacancyInterviewsLoadState
  isEvaluationStage?: boolean
  hasAssessmentsForStage?: boolean
  assessmentCompleted?: boolean
  assignmentsReady?: boolean
  [key: string]: any
}) => {
  const tTechnicalSheet = useTranslations("RecruiterPortal.technicalSheet")
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching")
  const tRestrictions = useTranslations("CandidateRestrictions")
  const locale = useLocale();
  const [restrictOpen, setRestrictOpen] = useState(false);
  const cardPathname = usePathname();
  const cardSearchParams = useSearchParams();
  /* Pantalla actual (pestaña y filtros incluidos) para volver aquí desde suite/dashboard. */
  const kanbanReturnTo = currentRelativeUrl(cardPathname ?? "", cardSearchParams);
  const [technicalSheetOpen, setTechnicalSheetOpen] = useState(false);
  const [interviewFeedbackOpen, setInterviewFeedbackOpen] = useState(false);
  const [scheduleInterviewOpen, setScheduleInterviewOpen] = useState(false);
  const [manageInterviewOpen, setManageInterviewOpen] = useState(false);
  const [analysisModalOpen, setAnalysisModalOpen] = useState(false);
  const [evaluationFollowUpOpen, setEvaluationFollowUpOpen] = useState(false);
  /* Retirada por el candidato → solo lectura: sin arrastre, atajos, estado ni entrevistas. */
  const isWithdrawn = isApplicationWithdrawn(match);
  const withdrawnAtUtc = isWithdrawn ? readWithdrawnAtUtc(match) : null;
  const readOnly = vacancyReadOnly || isWithdrawn;
  const sheetCandidateProfileId =
    match.candidateProfileId != null && String(match.candidateProfileId).trim() !== ""
      ? String(match.candidateProfileId).trim()
      : null;
  const candidateLabelForSheet =
    emptyToDash(match.name) !== "—" ? String(match.name) : sheetCandidateProfileId ?? "";
  const initials = getInitials(
    emptyToDash(match.name) !== "—" ? match.name : "",
    match.email ?? ""
  );
  const rawScore = getApplicantPrimaryScore01(match);
  const score = rawScore != null ? String(shownScore(rawScore)) : "—";
  const applicationSourceRaw = match.applicationSource ?? match.application_source;
  const isPersonalSource = isPersonalApplicationSource(applicationSourceRaw);
  const applicationSourceLabel = formatApplicationSourceBadge(applicationSourceRaw);
  const applicationId = readApplicationId(match);
  const interviewDone = readInterviewDoneFromApplicant(match);
  const hasInterviewFeedback = readHasInterviewFeedbackFromApplicant(match);
  const interviewControls = resolveInterviewKanbanCardControls({
    isInterviewStage,
    readOnly,
    interviewsLoadState,
    candidateProfileId: sheetCandidateProfileId,
    activeInterviewId,
    interviewDone,
    hasInterviewFeedback,
    applicationId,
  });

  const handleDragStart = (e) => {
    if (readOnly) {
      e.preventDefault();
      return;
    }
    onPipelineDragStart?.(stage, currentStatusId, interviewDone, hasInterviewFeedback);
    try {
      e.dataTransfer.setData(
        "application/json",
        JSON.stringify({
          candidateId,
          stage,
          stageId,
          statusId: currentStatusId,
          interviewDone,
          hasInterviewFeedback,
        })
      );
      e.dataTransfer.effectAllowed = "move";
    } catch {
      // Some browsers reject setData outside a user-initiated drag.
    }
    e.currentTarget.setAttribute("data-dragging", "true");
  };

  const handleDragEnd = (e) => {
    e.currentTarget.removeAttribute("data-dragging");
    onPipelineDragEnd?.();
  };

  const handleStatusChange = (e) => {
    e.stopPropagation();
    const value = e.target.value;
    if (value) onStatusChange?.(candidateId, value);
  };

  const handleSelectMouseDown = (e) => e.stopPropagation();
  const handleSelectClick = (e) => e.stopPropagation();

  const handleMoveToShortcut = (targetStageName) => {
    if (readOnly || !targetStageName) return;
    onMoveToStage?.(candidateId, targetStageName);
  };

  const handleShortcutSelectChange = (e) => {
    e.stopPropagation();
    const value = e.target.value;
    if (value) handleMoveToShortcut(value);
    e.target.value = "";
  };

  const displayName = emptyToDash(match.name);
  const showTechnicalSheetButton = Boolean(vacancyId && sheetCandidateProfileId);
  const showInterviewFeedbackButton = interviewControls.showInterviewFeedback;
  const evaluationControls = resolveEvaluationKanbanCardControls({
    isEvaluationStage,
    assessmentCompleted,
    assignmentsReady,
  });
  const hasStatuses = statuses.length > 0;
  const showStatusSelect =
    hasStatuses &&
    (isInterviewStage !== true || interviewControls.showStatusSelect) &&
    evaluationControls.showStatusSelect;
  const showEvaluationFollowUp =
    evaluationControls.showFollowUp && Boolean(applicationId);
  const visibleShortcutStages = Array.isArray(shortcutStages) ? shortcutStages : [];
  const canLeaveStageByStatus = isFinalApplicationStatus(currentStatusId, statuses);
  const showShortcutActions =
    !readOnly && canLeaveStageByStatus && visibleShortcutStages.length > 0;
  const salaryExpectationDisplay = readExpectedSalaryUsdDisplay(match);
  const interviewPrimaryButtonClass =
    "inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-vo-purple px-2.5 py-1.5 font-sans text-xs font-medium text-white transition-colors hover:bg-vo-purple/90 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2";
  const secondaryKanbanButtonClass =
    "inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 font-sans text-xs font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2";

  return (
    <>
      {sheetCandidateProfileId ? (
        <RestrictCandidateModal
          open={restrictOpen}
          candidates={[{ id: sheetCandidateProfileId, name: displayName }]}
          onClose={() => setRestrictOpen(false)}
          onRestricted={(result: RestrictCandidateResult) => {
            setRestrictOpen(false);
            onCandidateRestricted(result);
          }}
        />
      ) : null}
      <div
        draggable={!readOnly}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        data-candidate-profile-id={sheetCandidateProfileId ?? undefined}
        data-testid="pipeline-card"
        data-candidate-name={displayName}
        data-withdrawn={isWithdrawn ? "true" : undefined}
        className={`flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3 shadow-sm transition-shadow hover:shadow-md data-[withdrawn=true]:border-dashed data-[withdrawn=true]:bg-muted/40 data-[focused-candidate=true]:ring-2 data-[focused-candidate=true]:ring-vo-purple data-[focused-candidate=true]:ring-offset-2 ${readOnly ? "cursor-default" : "cursor-grab active:cursor-grabbing data-[dragging=true]:opacity-50 data-[dragging=true]:cursor-grabbing"}`}
        role={readOnly ? undefined : "button"}
        tabIndex={readOnly ? -1 : 0}
        aria-label={readOnly ? undefined : tMatching("kanban.moveStageAria", { name: displayName })}
        aria-describedby={`kanban-card-${candidateId}`}
      >
        <div className="flex items-center gap-2.5" id={`kanban-card-${candidateId}`}>
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-vo-purple font-sans text-sm font-semibold text-white"
            aria-hidden
          >
            {initials}
          </div>
          <p
            className="min-w-0 flex-1 truncate font-sans text-sm font-semibold text-foreground"
            title={displayName}
          >
            {displayName}
          </p>
          <HiredCandidateBadge hired={readCandidateHired(match)} />
          <KanbanCriteriaBadge match={match} />
          {sheetCandidateProfileId && !vacancyReadOnly && !readCandidateRestrictionSummary(match.restriction) ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRestrictOpen(true);
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className="shrink-0 rounded-md border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
              aria-label={tRestrictions("list.restrictRow", { name: displayName })}
              title={tRestrictions("list.restrictRow", { name: displayName })}
            >
              <UserX className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          {showTechnicalSheetButton ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setTechnicalSheetOpen(true);
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className="shrink-0 rounded-md border border-border bg-background p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
              aria-label={tTechnicalSheet("aria.viewSheet")}
            >
              <FileText className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>

        <CandidateRestrictionBadges
          restriction={readCandidateRestrictionSummary(match.restriction)}
          possibleRestrictionMatch={match.possibleRestrictionMatch === true}
          className="self-start"
        />

        {isWithdrawn ? (
          <p
            className="inline-flex items-start gap-1.5 self-start rounded-md border border-gray-200 bg-gray-50 px-2 py-1 font-sans text-xs font-medium text-gray-700"
            data-testid="kanban-withdrawn-badge"
          >
            <Ban className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              {withdrawnAtUtc
                ? tMatching("kanban.withdrawnBadgeWithDate", {
                    date: formatShortDate(withdrawnAtUtc, locale),
                  })
                : tMatching("kanban.withdrawnBadge")}
            </span>
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 font-sans text-xs">
            <span className="text-muted-foreground">{tMatching("kanban.score")}</span>
            <span className="font-semibold tabular-nums text-foreground">{score}</span>
          </div>
          <span
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground"
            title={applicationSourceLabel}
            aria-label={
              isPersonalSource
                ? tMatching("kanban.sourcePersonalAria")
                : tMatching("kanban.sourceRecruiterAria")
            }
          >
            {isPersonalSource ? (
              <User className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Building2 className="h-3.5 w-3.5" aria-hidden />
            )}
          </span>
        </div>

        <p
          className={
            salaryExpectationDisplay
              ? "font-sans text-xs font-semibold text-foreground"
              : "font-sans text-xs text-muted-foreground"
          }
        >
          {tMatching("salaryExpectation")}:{" "}
          {salaryExpectationDisplay ?? tMatching("salaryExpectationUnset")}
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setAnalysisModalOpen(true);
          }}
          onMouseDown={(e) => e.stopPropagation()}
          className={secondaryKanbanButtonClass}
          aria-label={tMatching("kanban.analysisAria", { name: displayName })}
        >
          <GiBrain className="h-3.5 w-3.5" aria-hidden />
          {tMatching("kanban.analysis")}
        </button>

        {showEvaluationFollowUp ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEvaluationFollowUpOpen(true);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className={secondaryKanbanButtonClass}
            aria-label={tMatching("evaluationFollowUp.buttonAria", {
              name: displayName,
            })}
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden />
            {tMatching("evaluationFollowUp.button")}
          </button>
        ) : null}

        {vacancyId && sheetCandidateProfileId && applicationId ? (
          <Link
            href={buildApplicationSuitePath(vacancyId, sheetCandidateProfileId, applicationId, null, kanbanReturnTo)}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className={secondaryKanbanButtonClass}
          >
            Suite de resultados
          </Link>
        ) : null}

        {vacancyId && applicationId ? (
          <Link
            href={buildEvaluationOverviewPath({ vacancyId, applicationId, returnTo: kanbanReturnTo })}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            className={secondaryKanbanButtonClass}
            aria-label={tMatching("kanban.evaluationDashboardAria", {
              name: displayName,
            })}
          >
            {tMatching("kanban.evaluationDashboard")}
          </Link>
        ) : null}

        {shouldShowAssessmentSendButton({
          isEvaluationStage,
          hasAssessmentsForStage,
          applicationId,
          readOnly,
        }) && applicationId ? (
          <AssessmentStageOpenButton
            applicationId={applicationId}
            candidateName={displayName}
            vacancyId={vacancyId}
            candidateProfileId={sheetCandidateProfileId}
            targetStageId={stageId}
          />
        ) : null}

        {interviewControls.showScheduleInterview && vacancyId && sheetCandidateProfileId ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setScheduleInterviewOpen(true);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className={interviewPrimaryButtonClass}
            aria-label={tMatching("kanban.scheduleInterviewAria", {
              name: displayName,
            })}
          >
            <Calendar className="h-3.5 w-3.5" aria-hidden />
            {tMatching("kanban.scheduleInterview")}
          </button>
        ) : null}

        {interviewControls.showManageInterview &&
        interviewControls.activeInterviewId ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setManageInterviewOpen(true);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className={interviewPrimaryButtonClass}
            aria-label={tMatching("kanban.manageInterviewAria", {
              name: displayName,
            })}
          >
            <CalendarCheck className="h-3.5 w-3.5" aria-hidden />
            {tMatching("kanban.manageInterview")}
          </button>
        ) : null}

        {showInterviewFeedbackButton ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setInterviewFeedbackOpen(true);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-sans text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
            aria-label={tMatching("interviewFeedback.buttonAria", {
              name: displayName,
            })}
          >
            <MessageSquare className="h-3.5 w-3.5" aria-hidden />
            {tMatching("interviewFeedback.button")}
          </button>
        ) : null}

        {showStatusSelect ? (
          <select
            value={currentStatusId ?? ""}
            onChange={handleStatusChange}
            onMouseDown={handleSelectMouseDown}
            onClick={handleSelectClick}
            disabled={
              statusSelectDisabled ||
              readOnly ||
              interviewControls.isStatusSelectLockedByInterview
            }
            className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 font-sans text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            aria-label={tMatching("kanban.statusAria", { name: displayName })}
          >
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name || s.id}
              </option>
            ))}
          </select>
        ) : null}

        {showShortcutActions && visibleShortcutStages.length === 1 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleMoveToShortcut(visibleShortcutStages[0].name);
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-sans text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
            aria-label={tMatching("kanban.moveToStageAria", {
              name: displayName,
              stageName: visibleShortcutStages[0].name,
            })}
          >
            <Ban className="h-3.5 w-3.5" aria-hidden />
            {tMatching("kanban.moveToStage", {
              stageName: visibleShortcutStages[0].name,
            })}
          </button>
        ) : null}

        {showShortcutActions && visibleShortcutStages.length > 1 ? (
          <select
            defaultValue=""
            onChange={handleShortcutSelectChange}
            onMouseDown={handleSelectMouseDown}
            onClick={handleSelectClick}
            className="w-full rounded-md border border-dashed border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-sans text-xs text-zinc-700 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
            aria-label={tMatching("kanban.moveToShortcutPlaceholder")}
          >
            <option value="" disabled>
              {tMatching("kanban.moveToShortcutPlaceholder")}
            </option>
            {visibleShortcutStages.map((shortcutStage) => (
              <option key={shortcutStage.id} value={shortcutStage.name}>
                {tMatching("kanban.moveToStage", {
                  stageName: shortcutStage.name,
                })}
              </option>
            ))}
          </select>
        ) : null}
      </div>
      {vacancyId && sheetCandidateProfileId && technicalSheetOpen ? (
        <TechnicalSheetModal
          isOpen={technicalSheetOpen}
          onClose={() => setTechnicalSheetOpen(false)}
          vacancyId={vacancyId}
          candidateProfileId={sheetCandidateProfileId}
          vacancyTitle={vacancyTitle}
          candidateLabel={candidateLabelForSheet}
          recruiterGuide={readRecruiterGuide(match)}
          onDisplayCopySaved={onTechnicalSheetDisplayCopySaved}
        />
      ) : null}
      {showInterviewFeedbackButton && interviewFeedbackOpen ? (
        <InterviewFeedbackModal
          isOpen={interviewFeedbackOpen}
          onClose={() => setInterviewFeedbackOpen(false)}
          applicationId={applicationId}
          candidateLabel={displayName}
          vacancyLabel={vacancyTitle}
          onComplete={onInterviewFeedbackComplete}
        />
      ) : null}
      {showEvaluationFollowUp && evaluationFollowUpOpen ? (
        <EvaluationFollowUpModal
          isOpen={evaluationFollowUpOpen}
          onClose={() => setEvaluationFollowUpOpen(false)}
          applicationId={applicationId}
          candidateLabel={displayName}
        />
      ) : null}
      {vacancyId && sheetCandidateProfileId && scheduleInterviewOpen ? (
        <InterviewCreateModal
          isOpen={scheduleInterviewOpen}
          onClose={() => setScheduleInterviewOpen(false)}
          vacancyId={vacancyId}
          initialCandidateProfileId={sheetCandidateProfileId}
          onCreated={() => {
            onInterviewBoardRefresh();
          }}
        />
      ) : null}
      {manageInterviewOpen && interviewControls.activeInterviewId ? (
        <InterviewDetailModal
          isOpen={manageInterviewOpen}
          onClose={() => setManageInterviewOpen(false)}
          interviewId={interviewControls.activeInterviewId}
          vacancyIdFromQuery={vacancyId}
          candidateLabel={displayName}
          vacancyTitle={vacancyTitle}
          onSaved={() => {
            onInterviewBoardRefresh();
          }}
          onDeleted={() => {
            setManageInterviewOpen(false);
            onInterviewBoardRefresh();
          }}
        />
      ) : null}
      {analysisModalOpen ? (
        <CandidateProfileModal
          match={match}
          candidateId={candidateId}
          uploadedAtLabel={`${tMatching("uploadedPrefix")} ${formatDate(match.uploadedAt, locale)}`}
          onClose={() => setAnalysisModalOpen(false)}
        />
      ) : null}
    </>
  );
};

const MoveStageErrorBanner = ({ error }) => {
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching")
  if (!error) return null
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2"
      role="alert"
    >
      <p className="font-sans text-sm text-destructive">{error.text}</p>
      {error.showEstadosLink ? (
        <Link
          href={adminStagesCatalogHref()}
          className="font-sans text-sm font-medium text-vo-purple underline underline-offset-2 hover:text-vo-purple/90 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded-sm"
          aria-label={tMatching("errors.goToStagesAria")}
        >
          {tMatching("goToStagesLink")}
        </Link>
      ) : null}
    </div>
  )
}

const KanbanStagesHeading = ({
  applicantCount,
  headingClassName,
  iconClassName,
}) => {
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching")

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <h2 className={headingClassName}>
        <Users className={iconClassName} aria-hidden />
        {tMatching("stagesTitle")}
        <span className="font-sans text-sm font-normal text-muted-foreground">
          ({applicantCount})
        </span>
      </h2>
      <Link
        href={adminStagesCatalogHref()}
        className="shrink-0 font-sans text-sm font-medium text-vo-purple underline-offset-2 hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded-sm"
        aria-label={tMatching("manageStagesAria")}
      >
        {tMatching("manageStages")}
      </Link>
    </div>
  )
}

const getKanbanColumnKind = (stageMeta) => {
  if (isRejectionShortcutStage(stageMeta)) return "shortcut";
  if (isHiredTerminalStage(stageMeta)) return "hired";
  return "pipeline";
};

const KanbanColumn = ({
  stage,
  stageMeta = null,
  candidates,
  onDrop,
  onDropBlocked,
  onDragEnter,
  onDragLeave,
  isOver,
  dropAllowed = false,
  dropBlockCode = null,
  isDragActive = false,
  statuses,
  candidateStatusOverrides,
  onStatusChange,
  updatingStatusCandidateId,
  vacancyId = null,
  vacancyTitle = null,
  readOnly = false,
  shortcutStages = [],
  onPipelineDragStart,
  onPipelineDragEnd,
  onInterviewFeedbackComplete,
  onTechnicalSheetDisplayCopySaved,
  interviewsLoadState = "idle",
  activeInterviewIdByCandidate = null,
  onInterviewBoardRefresh,
  onCandidateRestricted,
  assessmentCompletedByApplication = null,
  assignmentsReady = false,
  assessmentStageIds = null,
}: {
  interviewsLoadState?: VacancyInterviewsLoadState
  assessmentStageIds?: ReadonlySet<string> | null
  assessmentCompletedByApplication?: Map<string, boolean> | null
  assignmentsReady?: boolean
  [key: string]: any
}) => {
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching")
  const columnKind = getKanbanColumnKind(stageMeta);
  const canAcceptDrop = !readOnly && dropAllowed;
  const showInvalidDrop = !readOnly && isDragActive && !dropAllowed;
  const handleDragOver = (e) => {
    if (readOnly || !isDragActive) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = canAcceptDrop ? "move" : "none";
  };

  const handleDrop = (e) => {
    if (readOnly) return;
    e.preventDefault();
    onDragLeave?.();
    if (!canAcceptDrop) {
      if (
        isDragActive &&
        (dropBlockCode === "final_status_required" ||
          dropBlockCode === "interview_not_done" ||
          dropBlockCode === "interview_feedback_required")
      ) {
        onDropBlocked?.(dropBlockCode);
      }
      return;
    }
    try {
      const raw = e.dataTransfer.getData("application/json");
      const payload = raw ? JSON.parse(raw) : null;
      if (payload?.candidateId && payload.stage !== stage) {
        onDrop?.(payload.candidateId, stage);
      }
    } catch {
      // ignore invalid payload
    }
  };

  const handleDragEnter = (e) => {
    if (readOnly) return;
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    onDragEnter?.(stage);
  };

  const handleDragLeave = (e) => {
    if (readOnly) return;
    if (e.currentTarget.contains(e.relatedTarget)) return;
    onDragLeave?.();
  };

  const getCurrentStatusId = (match, candidateId) => {
    const override = candidateStatusOverrides?.[candidateId];
    if (override) return override;
    const fromMatch =
      match.applicationStatusId ??
      match.statusId ??
      (statuses.find(
        (s) =>
          (s.name || "").toLowerCase() ===
          (match.applicationStatus ?? match.status ?? stage ?? "").toLowerCase()
      )?.id);
    return fromMatch ?? statuses[0]?.id ?? "";
  };

  const hasCandidates = candidates.length > 0;
  /* Retiradas: siguen visibles (al final) pero no cuentan como pipeline activo. */
  const orderedCandidates = [
    ...candidates.filter(({ match }) => !isApplicationWithdrawn(match)),
    ...candidates.filter(({ match }) => isApplicationWithdrawn(match)),
  ];
  const withdrawnCount = candidates.filter(({ match }) =>
    isApplicationWithdrawn(match)
  ).length;
  const activeCount = candidates.length - withdrawnCount;
  const widthClasses = hasCandidates
    ? "min-w-[320px] max-w-[420px] flex-1"
    : "min-w-[140px] max-w-[180px] flex-none";
  const columnShellClass =
    columnKind === "shortcut"
      ? "border-dashed border-zinc-300 bg-zinc-100/80"
      : columnKind === "hired"
        ? "border-emerald-200 bg-emerald-50/50"
        : "border-border bg-muted/30";
  const columnAriaKey =
    columnKind === "shortcut"
      ? "kanban.shortcutColumnAria"
      : columnKind === "hired"
        ? "kanban.hiredColumnAria"
        : "kanban.columnAria";
  const dropZoneClass = [
    "flex min-h-[260px] flex-1 flex-col gap-3 p-4 transition-colors",
    isOver && canAcceptDrop
      ? "bg-vo-purple/10 ring-2 ring-inset ring-vo-purple"
      : isOver && showInvalidDrop
        ? "cursor-not-allowed bg-destructive/5 ring-2 ring-inset ring-destructive/30"
        : showInvalidDrop
          ? "cursor-not-allowed"
          : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={`flex min-h-[320px] flex-col rounded-xl border ${columnShellClass} ${widthClasses}`}
      aria-label={tMatching(columnAriaKey, { stage })}
      data-column-kind={columnKind}
      title={
        isOver && showInvalidDrop
          ? dropBlockCode === "interview_not_done"
            ? tMatching("errors.interviewNotDone")
            : dropBlockCode === "interview_feedback_required"
              ? tMatching("errors.interviewFeedbackRequired")
              : tMatching(
                  dropBlockCode === "final_status_required"
                    ? "kanban.finalStatusRequiredTooltip"
                    : "kanban.dropNotAllowedTooltip"
                )
          : undefined
      }
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h3 className="flex min-w-0 items-center gap-1.5 font-sans text-sm font-semibold text-foreground">
          {columnKind === "shortcut" ? (
            <Ban className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden />
          ) : null}
          {columnKind === "hired" ? (
            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden />
          ) : null}
          <span className="truncate">{stage}</span>
        </h3>
        <span className="flex shrink-0 items-center gap-1.5" aria-live="polite">
          <span className="rounded-full bg-muted px-2 py-0.5 font-sans text-xs text-muted-foreground">
            {activeCount}
          </span>
          {withdrawnCount > 0 ? (
            <span
              className="font-sans text-xs text-muted-foreground"
              data-testid="kanban-withdrawn-count"
            >
              {tMatching("kanban.withdrawnCount", { count: withdrawnCount })}
            </span>
          ) : null}
        </span>
      </div>
      <div
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        className={dropZoneClass}
        data-stage={stage}
        data-drop-allowed={isDragActive ? String(canAcceptDrop) : undefined}
      >
        {orderedCandidates.map(({ match, candidateId }) => {
          const profileId =
            match.candidateProfileId != null &&
            String(match.candidateProfileId).trim() !== ""
              ? String(match.candidateProfileId).trim()
              : null
          const cardActiveInterviewId =
            profileId && activeInterviewIdByCandidate
              ? activeInterviewIdByCandidate.get(profileId) ?? null
              : null
          const cardApplicationId = readApplicationId(match)
          const cardAssessmentCompleted =
            cardApplicationId != null &&
            assessmentCompletedByApplication != null
              ? assessmentCompletedByApplication.get(cardApplicationId) === true
              : false
          return (
          <KanbanCard
            key={candidateId}
            match={match}
            candidateId={candidateId}
            stage={stage}
            stageId={stageMeta?.id ?? null}
            isInterviewStage={isInterviewPipelineStage(stageMeta)}
            isEvaluationStage={isEvaluationPipelineStage(stageMeta)}
            hasAssessmentsForStage={
              stageMeta?.id != null &&
              assessmentStageIds?.has(String(stageMeta.id)) === true
            }
            assessmentCompleted={cardAssessmentCompleted}
            assignmentsReady={assignmentsReady}
            statuses={statuses}
            currentStatusId={getCurrentStatusId(match, candidateId)}
            onStatusChange={onStatusChange}
            statusSelectDisabled={updatingStatusCandidateId === candidateId}
            vacancyId={vacancyId}
            vacancyTitle={vacancyTitle}
            readOnly={readOnly}
            shortcutStages={shortcutStages}
            onMoveToStage={onDrop}
            onPipelineDragStart={onPipelineDragStart}
            onPipelineDragEnd={onPipelineDragEnd}
            onInterviewFeedbackComplete={onInterviewFeedbackComplete}
            onTechnicalSheetDisplayCopySaved={onTechnicalSheetDisplayCopySaved}
            interviewsLoadState={interviewsLoadState}
            activeInterviewId={cardActiveInterviewId}
            onInterviewBoardRefresh={onInterviewBoardRefresh}
            onCandidateRestricted={onCandidateRestricted}
          />
          )
        })}
      </div>
    </div>
  );
};

function VacanteDetallePage() {
  const t = useTranslations("RecruiterPortal.vacancies");
  const tDetail = useTranslations("RecruiterPortal.vacancies.detail");
  const tExport = useTranslations("RecruiterPortal.export");
  const tForm = useTranslations("RecruiterPortal.vacancies.form");
  const tMatching = useTranslations("RecruiterPortal.vacancies.matching");
  const locale = useLocale();
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const focusedCandidateId = searchParams.get("candidato")?.trim() ?? "";
  const searchParamsString = searchParams.toString();
  /** Criterios del tablero: viven en la URL (`kf*`) para sobrevivir recargas y enlaces. */
  const kanbanCriteria = useMemo(
    () => readKanbanCriteriaFromUrl(new URLSearchParams(searchParamsString)),
    [searchParamsString]
  );
  const kanbanCriteriaRef = useRef<KanbanCriteriaFilters>(kanbanCriteria);
  kanbanCriteriaRef.current = kanbanCriteria;
  const kanbanCriteriaKeyValue = kanbanCriteriaKey(kanbanCriteria);
  /** Clave de criterios con la que se pidió por última vez el tablero. */
  const appliedKanbanCriteriaKeyRef = useRef(kanbanCriteriaKeyValue);
  const kanbanCriteriaRequestId = useRef(0);
  const [kanbanCriteriaLoading, setKanbanCriteriaLoading] = useState(false);
  const [kanbanCriteriaError, setKanbanCriteriaError] = useState<string | null>(null);
  const pathSegmentRaw = params?.id ?? null;
  const pathSegment = Array.isArray(pathSegmentRaw)
    ? pathSegmentRaw[0]
    : pathSegmentRaw;
  /** Guid used for recruiter APIs (match, edit, applications). */
  const [vacancyId, setVacancyId] = useState<string | null>(null);
  const [linkedInPublishing, setLinkedInPublishing] = useState(false);
  const [linkedInPendingRepublish, setLinkedInPendingRepublish] = useState(false);
  const [vacancy, setVacancy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editDetails, setEditDetails] = useState("");
  const [editSalary, setEditSalary] = useState("");
  const [editAdvantages, setEditAdvantages] = useState("");
  const [editCountryCode, setEditCountryCode] = useState("");
  const [editStateCode, setEditStateCode] = useState("");
  const [editAllowedCountries, setEditAllowedCountries] = useState({
    isOpenToAllCountries: true,
    allowedCountryCodes: [],
  });
  const [editVacancyDepartmentId, setEditVacancyDepartmentId] = useState("");
  const [editVacancyModalityId, setEditVacancyModalityId] = useState("");
  const [editVacancyTypeId, setEditVacancyTypeId] = useState("");
  const [editPresentationDueDate, setEditPresentationDueDate] = useState("");
  const [editDataProtectionLawIds, setEditDataProtectionLawIds] = useState<string[]>([]);
  const [lawOptions, setLawOptions] = useState<VacancyDataProtectionLaw[]>([]);
  const [loadingLaws, setLoadingLaws] = useState(false);
  const [lawsLoadError, setLawsLoadError] = useState<string | null>(null);
  const [editCompanyId, setEditCompanyId] = useState("");
  const [editRequirements, setEditRequirements] = useState(() => [createEmptyRequirement()]);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingVacancy, setSavingVacancy] = useState(false);
  const [saveVacancyError, setSaveVacancyError] = useState(null);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [modalityOptions, setModalityOptions] = useState([]);
  const [typeOptions, setTypeOptions] = useState([]);
  const [loadingVacancyCatalogs, setLoadingVacancyCatalogs] = useState(false);
  const [vacancyCatalogsError, setVacancyCatalogsError] = useState(null);
  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success",
    message: "",
  });

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const [smartCandidates, setSmartCandidates] = useState(null);
  const [loadingSmart, setLoadingSmart] = useState(false);
  const [smartError, setSmartError] = useState(null);
  const [searchMode, setSearchMode] = useState<"ai" | "manual">("ai");
  const [manualPool, setManualPool] = useState<VacancyApplicantLike[]>([]);
  const [manualQuery, setManualQuery] = useState("");
  const [loadingManualPool, setLoadingManualPool] = useState(false);
  const [manualSearchError, setManualSearchError] = useState(null);
  const [selectedManualCandidateIds, setSelectedManualCandidateIds] = useState(
    () => new Set<string>()
  );
  const [selectedManualById, setSelectedManualById] = useState(
    () => new Map<string, VacancyApplicantLike>()
  );
  const manualSearchRequestId = useRef(0);
  const MANUAL_SEARCH_DEBOUNCE_MS = 300;
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [matchError, setMatchError] = useState(null);
  const [matchProgress, setMatchProgress] = useState({
    cycleKey: null,
    isCompleted: false,
    batchIndex: 0,
    batchTotal: 0,
    currentName: null,
  });
  const [loadingStartProcess, setLoadingStartProcess] = useState(false);
  const [startProcessError, setStartProcessError] = useState(null);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState(
    () => new Set<string>()
  );
  const [selectedPossibleCandidateIds, setSelectedPossibleCandidateIds] =
    useState(() => new Set<string>());
  const [candidateStageOverrides, setCandidateStageOverrides] = useState(() => ({}));
  const [candidateStatusOverrides, setCandidateStatusOverrides] = useState(() => ({}));
  const [dragOverStage, setDragOverStage] = useState(null);
  const [dragFromStage, setDragFromStage] = useState(null);
  const [dragFromStatusId, setDragFromStatusId] = useState(null);
  const [dragFromInterviewDone, setDragFromInterviewDone] = useState(null);
  const [dragFromHasInterviewFeedback, setDragFromHasInterviewFeedback] =
    useState(null);
  const [stages, setStages] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingMoveStage, setLoadingMoveStage] = useState(false);
  const [pendingStageMove, setPendingStageMove] = useState(null);
  const [assessmentPrompt, setAssessmentPrompt] = useState<AssessmentPrompt | null>(null);
  const [assessmentPromptProfileId, setAssessmentPromptProfileId] = useState<string | null>(null);
  const [assessmentPromptStageId, setAssessmentPromptStageId] = useState<string | null>(null);
  const [applicationStatusError, setApplicationStatusError] = useState(null);
  const [updatingStatusCandidateId, setUpdatingStatusCandidateId] = useState(null);
  const [vacancyInterviews, setVacancyInterviews] = useState<Interview[]>([]);
  const [vacancyInterviewsLoadState, setVacancyInterviewsLoadState] =
    useState<VacancyInterviewsLoadState>("idle");
  const vacancyInterviewsRequestId = useRef(0);
  const [assessmentCompletedByApplication, setAssessmentCompletedByApplication] =
    useState<Map<string, boolean>>(() => new Map());
  const [assessmentAssignmentsLoadState, setAssessmentAssignmentsLoadState] =
    useState<VacancyInterviewsLoadState>("idle");
  const assessmentAssignmentsRequestId = useRef(0);
  const [assessmentStageIds, setAssessmentStageIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [finishProcessModalOpen, setFinishProcessModalOpen] = useState(false);
  const [finishingProcess, setFinishingProcess] = useState(false);
  const [updatingPublication, setUpdatingPublication] = useState(false);
  const [pasteConfirmOpen, setPasteConfirmOpen] = useState(false);

  const possibleCandidatesSectionDesktopRef = useRef(null);
  const possibleCandidatesSectionMobileRef = useRef(null);
  const etapasSectionDesktopRef = useRef(null);
  const etapasSectionMobileRef = useRef(null);
  const pendingPastePayloadRef = useRef<VacancyClipboardPayload | null>(null);
  const originalCompanyIdAtEditRef = useRef("");
  const lawSelectionTouchedRef = useRef(false);
  const presentationDueTouchedRef = useRef(false);

  const vacancyDepartmentSummary = useMemo(
    () =>
      getVacancyDepartmentSummary(
        vacancy && typeof vacancy === "object" ? vacancy : null
      ),
    [vacancy]
  );

  const vacancyModalitySummary = useMemo(
    () =>
      getVacancyModalitySummary(
        vacancy && typeof vacancy === "object" ? vacancy : null
      ),
    [vacancy]
  );

  const vacancyTypeSummary = useMemo(
    () =>
      getVacancyTypeSummary(
        vacancy && typeof vacancy === "object" ? vacancy : null
      ),
    [vacancy]
  );

  const vacancyPresentationDueAtUtc = useMemo(
    () =>
      getVacancyPresentationDueAtUtc(
        vacancy && typeof vacancy === "object" ? vacancy : null
      ),
    [vacancy]
  );

  const mergedDepartmentOptions = useMemo(
    () => mergeCatalogOption(departmentOptions, vacancyDepartmentSummary),
    [departmentOptions, vacancyDepartmentSummary]
  );

  const mergedModalityOptions = useMemo(
    () => mergeCatalogOption(modalityOptions, vacancyModalitySummary),
    [modalityOptions, vacancyModalitySummary]
  );

  const mergedTypeOptions = useMemo(
    () => mergeCatalogOption(typeOptions, vacancyTypeSummary),
    [typeOptions, vacancyTypeSummary]
  );

  const createCatalogSummary = useCallback((option) => {
    if (!option) return null
    return {
      id: option.id,
      code: option.code,
      displayName: option.displayName,
    }
  }, []);

  const scrollToPossibleCandidates = useCallback(() => {
    const run = () => {
      if (typeof window === "undefined") return;
      const isLg = window.matchMedia("(min-width: 1024px)").matches;
      const el = isLg
        ? possibleCandidatesSectionDesktopRef.current
        : possibleCandidatesSectionMobileRef.current;
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
  }, []);

  const scrollToEtapas = useCallback(() => {
    const run = () => {
      if (typeof window === "undefined") return;
      const isLg = window.matchMedia("(min-width: 1024px)").matches;
      const el = isLg ? etapasSectionDesktopRef.current : etapasSectionMobileRef.current;
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(run);
    });
  }, []);

  const savedCompanyId = useMemo(
    () =>
      resolveVacancyCompanyId(
        vacancy && typeof vacancy === "object" ? vacancy : null
      ),
    [vacancy]
  );

  const companySelectOptions = useMemo(() => {
    if (companies.length > 0) return companies;
    if (!savedCompanyId) return [];
    const fallbackName = String(vacancy?.company ?? vacancy?.companyName ?? "").trim();
    return [
      {
        id: savedCompanyId,
        name: fallbackName || "—",
        isActive: true,
      },
    ];
  }, [companies, vacancy, savedCompanyId]);

  const vacancyCompanyDisplayName = useMemo(() => {
    const match = companySelectOptions.find((c) => c.id === savedCompanyId);
    if (match?.name && match.name !== "—") return match.name;
    const fromVacancy = String(vacancy?.company ?? vacancy?.companyName ?? "").trim();
    return fromVacancy || "—";
  }, [companySelectOptions, savedCompanyId, vacancy]);

  const companyLogoSrc = useMemo(() => {
    const logo = vacancy?.logo;
    const hasLogo = Boolean(vacancy?.hasLogo ?? vacancy?.has_logo);
    if (!hasLogo || !logo || typeof logo !== "object") return null;
    return buildSafeLogoDataUri({
      base64: String(logo.base64 ?? "").trim() || null,
      contentType:
        String(logo.contentType ?? logo.content_type ?? "").trim() || null,
    });
  }, [vacancy?.hasLogo, vacancy?.has_logo, vacancy?.logo]);

  const fetchStages = useCallback(async () => {
    try {
      const list = await listRecruiterStages();
      setStages(list);
    } catch {
      setStages([]);
    }
  }, []);

  const fetchStatuses = useCallback(async () => {
    try {
      const list = await listCompanyApplicantStatuses();
      setStatuses(list.map((item, i) => mapStatusFromApi(item, i)));
    } catch {
      setStatuses([]);
    }
  }, []);

  const fetchVacancyCatalogs = useCallback(async () => {
    setLoadingVacancyCatalogs(true)
    setVacancyCatalogsError(null)

    try {
      const [departments, modalities, vacancyTypes] = await Promise.all([
        listAdminVacancyCatalog("departments"),
        listAdminVacancyCatalog("modalities"),
        listAdminVacancyCatalog("vacancyTypes"),
      ])

      setDepartmentOptions(mapActiveCatalogItemsToOptions(departments))
      setModalityOptions(mapActiveCatalogItemsToOptions(modalities))
      setTypeOptions(mapActiveCatalogItemsToOptions(vacancyTypes))
    } catch (err) {
      setDepartmentOptions([])
      setModalityOptions([])
      setTypeOptions([])
      setVacancyCatalogsError(
        getApiErrorMessage(err) ||
          t("form.errors.catalogsLoadFailed")
      )
    } finally {
      setLoadingVacancyCatalogs(false)
    }
  }, [t])

  useEffect(() => {
    if (focusedCandidateId === "" || loading) return
    const selector = `[data-candidate-profile-id="${CSS.escape(focusedCandidateId)}"]`
    const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector))
    document.querySelectorAll<HTMLElement>("[data-focused-candidate]").forEach((node) => {
      node.removeAttribute("data-focused-candidate")
    })
    const visible = nodes.find((node) => node.getClientRects().length > 0) ?? null
    if (!visible) return
    visible.setAttribute("data-focused-candidate", "true")
    visible.scrollIntoView({ block: "center" })
    visible.focus({ preventScroll: true })
  }, [focusedCandidateId, loading, vacancy])

  useEffect(() => {
    let cancelled = false
    const loadLaws = async () => {
      setLoadingLaws(true)
      setLawsLoadError(null)
      try {
        const laws = await listRecruiterDataProtectionLaws()
        if (!cancelled) setLawOptions(laws)
      } catch (err) {
        if (!cancelled) {
          setLawOptions([])
          setLawsLoadError(getApiErrorMessage(err) || t("form.fields.dataProtectionLaws.loadFailed"))
        }
      } finally {
        if (!cancelled) setLoadingLaws(false)
      }
    }
    void loadLaws()
    return () => {
      cancelled = true
    }
  }, [t])

  const fetchVacancy = useCallback(async (silentFlag?: unknown) => {
    const silent = silentFlag === true
    if (!pathSegment) {
      if (!silent) setLoading(false);
      if (!silent) setFetchError(tDetail("errors.missingId"));
      return;
    }
    if (!silent) {
      setLoading(true);
      setFetchError(null);
    }
    try {
      const requestedCriteriaKey = kanbanCriteriaKey(kanbanCriteriaRef.current);
      const resolved = await fetchRecruiterVacancyByPathSegment(pathSegment, {
        applicationCriteria: kanbanCriteriaRef.current,
      });
      appliedKanbanCriteriaKeyRef.current = requestedCriteriaKey;
      if (!resolved) {
        if (!silent) {
          setFetchError(tDetail("errors.loadFailed"));
          setVacancy(null);
          setVacancyId(null);
        }
        return;
      }
      setVacancyId(resolved.id);
      setVacancy(resolved.vacancy);

      const canonicalSlug = resolved.publicSlug;
      if (canonicalSlug && pathSegment && pathSegment !== canonicalSlug) {
        const canonicalPath = buildRecruiterVacancyPath({
          id: resolved.id,
          publicSlug: canonicalSlug,
        });
        const currentQuery =
          typeof window !== "undefined" ? window.location.search : "";
        router.replace(
          currentQuery ? `${canonicalPath}${currentQuery}` : canonicalPath
        );
      }
    } catch (err: unknown) {
      if (!silent) {
        setFetchError(
          getApiErrorMessage(err) || tDetail("errors.loadFailed")
        );
        setVacancy(null);
        setVacancyId(null);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [pathSegment, router, tDetail]);

  useEffect(() => {
    fetchVacancy();
  }, [fetchVacancy]);

  const fetchVacancyInterviews = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!vacancyId) {
        setVacancyInterviews([]);
        setVacancyInterviewsLoadState("idle");
        return;
      }
      const soft = opts?.soft === true;
      const requestId = ++vacancyInterviewsRequestId.current;
      if (soft) {
        setVacancyInterviewsLoadState((prev) =>
          prev === "ready" ? "ready" : "loading"
        );
      } else {
        setVacancyInterviews([]);
        setVacancyInterviewsLoadState("loading");
      }
      try {
        const list = await getInterviewsByVacancy(vacancyId, {});
        if (requestId !== vacancyInterviewsRequestId.current) return;
        setVacancyInterviews(list);
        setVacancyInterviewsLoadState("ready");
      } catch {
        if (requestId !== vacancyInterviewsRequestId.current) return;
        // Keep prior successful list on soft refresh; first failure uses fallback UI.
        setVacancyInterviewsLoadState((prev) =>
          soft && prev === "ready" ? "ready" : "error"
        );
      }
    },
    [vacancyId]
  );

  useEffect(() => {
    void fetchVacancyInterviews({ soft: false });
  }, [fetchVacancyInterviews]);

  const fetchVacancyAssessmentAssignments = useCallback(
    async (opts?: { soft?: boolean }) => {
      if (!vacancyId) {
        setAssessmentCompletedByApplication(new Map());
        setAssessmentAssignmentsLoadState("idle");
        return;
      }
      const soft = opts?.soft === true;
      const requestId = ++assessmentAssignmentsRequestId.current;
      if (soft) {
        setAssessmentAssignmentsLoadState((prev) =>
          prev === "ready" ? "ready" : "loading"
        );
      } else {
        setAssessmentCompletedByApplication(new Map());
        setAssessmentAssignmentsLoadState("loading");
      }
      try {
        const rows = await listAllAssessmentAssignmentsForVacancy(vacancyId);
        if (requestId !== assessmentAssignmentsRequestId.current) return;
        setAssessmentCompletedByApplication(
          buildAssessmentCompletedByApplication(rows)
        );
        setAssessmentAssignmentsLoadState("ready");
      } catch {
        if (requestId !== assessmentAssignmentsRequestId.current) return;
        setAssessmentAssignmentsLoadState((prev) =>
          soft && prev === "ready" ? "ready" : "error"
        );
      }
    },
    [vacancyId]
  );

  useEffect(() => {
    void fetchVacancyAssessmentAssignments({ soft: false });
  }, [fetchVacancyAssessmentAssignments]);

  /* Etapas de envío de las pruebas activas; si falla, se degrada al flag isEvaluationStage. */
  const fetchVacancyAssessmentStageIds = useCallback(async () => {
    if (!vacancyId) {
      setAssessmentStageIds(new Set());
      return;
    }
    try {
      const tab = await getVacancyAssessmentTab(vacancyId);
      setAssessmentStageIds(assessmentStageIdsFromTab(tab));
    } catch {
      setAssessmentStageIds(new Set());
    }
  }, [vacancyId]);

  useEffect(() => {
    void fetchVacancyAssessmentStageIds();
  }, [fetchVacancyAssessmentStageIds]);

  const activeInterviewIdByCandidate = useMemo(
    () => buildActiveInterviewIdByCandidate(vacancyInterviews),
    [vacancyInterviews]
  );

  const assessmentAssignmentsReady =
    assessmentAssignmentsLoadState === "ready";

  const refreshVacancyInterviewBoard = useCallback(() => {
    void fetchVacancy(true);
    void fetchVacancyInterviews({ soft: true });
    void fetchVacancyAssessmentAssignments({ soft: true });
    void fetchVacancyAssessmentStageIds();
  }, [
    fetchVacancy,
    fetchVacancyInterviews,
    fetchVacancyAssessmentAssignments,
    fetchVacancyAssessmentStageIds,
  ]);

  const tRestrictionsPage = useTranslations("CandidateRestrictions");
  /** CA-37: restringido desde la tarjeta; si el motivo oculta, la recarga lo saca del tablero. */
  const handleCandidateRestricted = useCallback(
    (result: RestrictCandidateResult) => {
      if (result.succeeded.length > 0) {
        setSnackbar({ open: true, variant: "success", message: tRestrictionsPage("list.restrictedOne") });
        void fetchVacancy(true);
      }
    },
    [fetchVacancy, tRestrictionsPage]
  );

  const vacancyPathSource = useMemo(
    () => ({
      id: vacancyId ?? pathSegment ?? "",
      publicSlug:
        readPublicSlug(vacancy) ??
        (pathSegment && !isVacancyGuid(pathSegment) ? pathSegment : null),
    }),
    [vacancy, vacancyId, pathSegment]
  );

  const resultadosHref = buildRecruiterVacancyPath(
    vacancyPathSource,
    "resultados"
  );
  const pruebasHref = buildRecruiterVacancyPath(vacancyPathSource, "pruebas");
  const entrevistasHref =
    vacancyId != null && vacancyId !== ""
      ? `/portal-rrhh/entrevistas/${encodeURIComponent(vacancyId)}`
      : "/portal-rrhh/entrevistas";
  useEffect(() => {
    let cancelled = false;
    const loadCompanies = async () => {
      setLoadingCompanies(true);
      try {
        const list = await listRecruiterCompanies();
        if (!cancelled) setCompanies(list);
      } catch {
        if (!cancelled) setCompanies([]);
      } finally {
        if (!cancelled) setLoadingCompanies(false);
      }
    };
    void loadCompanies();
    return () => {
      cancelled = true;
    };
  }, []);

  const hydrateEditFormFromVacancy = useCallback((v) => {
    if (!v) return;
    const ccRaw = v.countryCode ?? v.country_code;
    setEditCountryCode(
      ccRaw != null && String(ccRaw).trim() !== ""
        ? String(ccRaw).trim().toUpperCase()
        : ""
    );
    setEditStateCode(readVacancyStateCode(v) ?? "");
    setEditAllowedCountries(readVacancyAllowedCountries(v));
    setEditTitle(String(v.title ?? "").trim());
    setEditDescription(String(v.description ?? "").trim());
    setEditDetails(v.details == null ? "" : String(v.details));
    setEditSalary(v.salary == null ? "" : String(v.salary));
    setEditAdvantages(v.advantages == null ? "" : String(v.advantages));
    setEditVacancyDepartmentId(getVacancyDepartmentId(v))
    setEditVacancyModalityId(getVacancyModalityId(v))
    setEditVacancyTypeId(getVacancyTypeId(v))
    setEditPresentationDueDate(
      presentationDueAtUtcToDateInputValue(getVacancyPresentationDueAtUtc(v))
    )
    presentationDueTouchedRef.current = false
    const linkedLawIds = readVacancyDataProtectionLawIds(v)
    if (linkedLawIds.length > 0) {
      setEditDataProtectionLawIds(linkedLawIds)
    } else {
      const country =
        ccRaw != null && String(ccRaw).trim() !== ""
          ? String(ccRaw).trim().toUpperCase()
          : ""
      setEditDataProtectionLawIds(suggestDataProtectionLawIds(country, lawOptions))
    }

    const rawReqs = v.requirements;
    const reqObj =
      rawReqs && typeof rawReqs === "object" && !Array.isArray(rawReqs)
        ? rawReqs
        : null;
    const attributes =
      v.weights && typeof v.weights === "object" && typeof v.weights.attributes === "object" && !Array.isArray(v.weights.attributes)
        ? v.weights.attributes
        : {};

    if (!reqObj) {
      setEditRequirements([createEmptyRequirement()]);
      return;
    }

    const entries = Object.entries(reqObj).filter(
      ([k]) => k != null && !String(k).startsWith("additionalProp")
    );

    if (entries.length === 0) {
      setEditRequirements([createEmptyRequirement()]);
      return;
    }

    setEditRequirements(
      entries.map(([key, value]) => {
        const attrWeight = attributes?.[key];
        const scaleFromWeight =
          typeof attrWeight === "number" && Number.isFinite(attrWeight)
            ? Math.round(attrWeight * 10)
            : 5;
        const boundedScale = Math.min(
          REQUIREMENT_SCALE_MAX,
          Math.max(REQUIREMENT_SCALE_MIN, scaleFromWeight)
        );
        return {
          id: crypto.randomUUID?.() ?? `req-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          requirementName: String(key ?? ""),
          requirementValue: typeof value === "string" ? value : safeString(value),
          scale: boundedScale,
        };
      })
    );
  }, [lawOptions]);

  const validateEditForm = useCallback(() => {
    const nextErrors: Record<string, string> = {};
    if (!String(editTitle ?? "").trim()) nextErrors.title = t("form.validation.nameRequired");
    if (!String(editDescription ?? "").trim()) nextErrors.description = t("form.validation.descriptionRequired");
    if (!String(editVacancyTypeId ?? "").trim()) {
      nextErrors.vacancyType = t("form.validation.vacancyTypeRequired");
    }
    if (!String(editPresentationDueDate ?? "").trim()) {
      nextErrors.presentationDueAt = t("form.validation.presentationDueAtRequired");
    } else if (!dateInputValueToPresentationDueAtUtc(editPresentationDueDate)) {
      nextErrors.presentationDueAt = t("form.validation.presentationDueAtInvalid");
    }

    editRequirements.forEach((req) => {
      const hasName = !!String(req.requirementName ?? "").trim();
      const hasValue = !!String(req.requirementValue ?? "").trim();
      if (hasName && !hasValue) nextErrors[`req-value-${req.id}`] = t("form.validation.requirementValueRequired");
      if (!hasName && hasValue) nextErrors[`req-name-${req.id}`] = t("form.validation.requirementNameRequired");
    });

    if (normalizeDataProtectionLawIds(editDataProtectionLawIds).length === 0) {
      nextErrors.laws = t("form.validation.lawsRequired");
    }
    if (!isAllowedCountriesSelectionValid(editAllowedCountries)) {
      nextErrors.allowedCountries = t("form.validation.allowedCountriesRequired");
    }

    setEditErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [
    editTitle,
    editDescription,
    editVacancyTypeId,
    editPresentationDueDate,
    editRequirements,
    editDataProtectionLawIds,
    editAllowedCountries,
    t,
  ]);

  const handleEditVacancy = useCallback(() => {
    if (!vacancy || !readVacancyIsActive(vacancy)) return;
    setSaveVacancyError(null);
    setEditErrors({});
    setVacancyCatalogsError(null);
    lawSelectionTouchedRef.current = false;
    const resolvedCompanyId = resolveVacancyCompanyId(
      vacancy && typeof vacancy === "object" ? vacancy : null
    );
    originalCompanyIdAtEditRef.current = resolvedCompanyId;
    setEditCompanyId(resolvedCompanyId);
    hydrateEditFormFromVacancy(vacancy);
    setIsEditing(true);
  }, [vacancy, hydrateEditFormFromVacancy]);

  useEffect(() => {
    if (!isEditing || lawSelectionTouchedRef.current) return
    if (readVacancyDataProtectionLawIds(vacancy).length > 0) return
    setEditDataProtectionLawIds(
      suggestDataProtectionLawIds(editCountryCode, lawOptions)
    )
  }, [isEditing, vacancy, editCountryCode, lawOptions])

  const handleCopyVacancy = useCallback(async () => {
    if (!vacancy || typeof vacancy !== "object") return;
    const companyId = resolveVacancyCompanyId(vacancy);
    if (!companyId) {
      setSnackbar({
        open: true,
        variant: "error",
        message: tDetail("errors.companyRequired"),
      });
      return;
    }
    const companyName =
      vacancyCompanyDisplayName === "—" ? "" : vacancyCompanyDisplayName;
    const payload = buildVacancyClipboardPayload(vacancy, companyId, companyName);
    const wrote = await writeVacancyClipboard(payload);
    if (!wrote) {
      setSnackbar({
        open: true,
        variant: "error",
        message: tDetail("toasts.copyFailed"),
      });
      return;
    }
    setSnackbar({
      open: true,
      variant: "success",
      message: tDetail("toasts.copied"),
    });
  }, [vacancy, vacancyCompanyDisplayName, tDetail]);

  const handleCopyPublicLinkResult = useCallback(
    (ok) => {
      setSnackbar({
        open: true,
        variant: ok ? "success" : "error",
        message: ok
          ? tDetail("toasts.linkCopied")
          : tDetail("toasts.linkCopyFailed"),
      });
    },
    [tDetail]
  );

  const handlePublishOnLinkedInOutcome = useCallback(
    (outcome: PublishVacancyOnLinkedInOutcome) => {
      if (outcome.kind === "published") {
        setSnackbar({
          open: true,
          variant: "success",
          message: tDetail("toasts.linkedInPublished"),
        });
        return;
      }
      if (outcome.kind === "authorization_required") {
        setSnackbar({
          open: true,
          variant: "success",
          message: tDetail("toasts.linkedInAuthorizing"),
        });
        return;
      }
      if (outcome.kind === "already_published") {
        setSnackbar({
          open: true,
          variant: "error",
          message: tDetail("toasts.linkedInErrors.already_published"),
        });
        return;
      }
      setSnackbar({
        open: true,
        variant: "error",
        message: tDetail(`toasts.linkedInErrors.${outcome.code}`),
      });
    },
    [tDetail]
  );

  useEffect(() => {
    setLinkedInPendingRepublish(false);
  }, [vacancyId]);

  const linkedInShareQueryStatus = searchParams.get("linkedinShare");
  const linkedInShareQueryReason = searchParams.get("reason");
  const handledLinkedInShareQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      linkedInShareQueryStatus !== "published" &&
      linkedInShareQueryStatus !== "error"
    ) {
      handledLinkedInShareQueryRef.current = null;
      return;
    }

    const queryKey = `${linkedInShareQueryStatus}:${linkedInShareQueryReason ?? ""}`;
    if (handledLinkedInShareQueryRef.current === queryKey) return;
    handledLinkedInShareQueryRef.current = queryKey;

    if (linkedInShareQueryStatus === "published") {
      setLinkedInPendingRepublish(false);
      setSnackbar({
        open: true,
        variant: "success",
        message: tDetail("toasts.linkedInPublished"),
      });
    } else {
      const code = normalizeLinkedInShareReason(linkedInShareQueryReason);
      setLinkedInPendingRepublish(code === "already_published");
      setSnackbar({
        open: true,
        variant: "error",
        message: tDetail(`toasts.linkedInErrors.${code}`),
      });
    }

    const nextParams = new URLSearchParams(searchParamsString);
    nextParams.delete("linkedinShare");
    nextParams.delete("reason");
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
      scroll: false,
    });
  }, [
    linkedInShareQueryStatus,
    linkedInShareQueryReason,
    searchParamsString,
    pathname,
    router,
    tDetail,
  ]);

  const applyClipboardToEditForm = useCallback((payload) => {
    setEditTitle(payload.title);
    setEditDescription(payload.description);
    setEditDetails(payload.details);
    setEditSalary(payload.salary);
    setEditAdvantages(payload.advantages);
    setEditCountryCode(payload.countryCode);
    setEditStateCode(payload.stateCode);
    setEditVacancyDepartmentId(
      resolveClipboardCatalogId(
        payload.vacancyDepartmentId,
        payload.vacancyDepartmentCode,
        payload.vacancyDepartmentName,
        mergedDepartmentOptions
      )
    );
    setEditVacancyModalityId(
      resolveClipboardCatalogId(
        payload.vacancyModalityId,
        payload.vacancyModalityCode,
        payload.vacancyModalityName,
        mergedModalityOptions
      )
    );
    const resolvedTypeId = resolveClipboardCatalogId(
      payload.vacancyTypeId ?? "",
      payload.vacancyTypeCode ?? "",
      payload.vacancyTypeName ?? "",
      mergedTypeOptions
    );
    setEditVacancyTypeId(resolvedTypeId);
    const pastedDueAt = String(payload.presentationDueAtUtc ?? "").trim();
    if (pastedDueAt !== "") {
      presentationDueTouchedRef.current = true;
      setEditPresentationDueDate(
        presentationDueAtUtcToDateInputValue(pastedDueAt)
      );
    } else if (resolvedTypeId !== "") {
      presentationDueTouchedRef.current = false;
      const selected = mergedTypeOptions.find((option) => option.id === resolvedTypeId);
      const slaDays = selected?.presentationSlaDays;
      if (slaDays != null && slaDays >= 1) {
        setEditPresentationDueDate(
          presentationDueAtUtcToDateInputValue(suggestPresentationDueAtUtc(slaDays))
        );
      }
    }
    setEditRequirements(clipboardPayloadToRequirementRows(payload.requirements));
    lawSelectionTouchedRef.current = true;
    setEditDataProtectionLawIds(normalizeDataProtectionLawIds(payload.dataProtectionLawIds));
    setEditErrors({});
  }, [mergedDepartmentOptions, mergedModalityOptions, mergedTypeOptions]);

  const handleRequestPaste = useCallback(async () => {
    const payload = await readVacancyClipboard();
    if (!payload) {
      setSnackbar({
        open: true,
        variant: "error",
        message: tForm("toasts.pasteEmpty"),
      });
      return;
    }
    pendingPastePayloadRef.current = payload;
    setPasteConfirmOpen(true);
  }, [tForm]);

  const handleConfirmPaste = useCallback(() => {
    const payload = pendingPastePayloadRef.current;
    pendingPastePayloadRef.current = null;
    setPasteConfirmOpen(false);
    if (!payload) return;
    applyClipboardToEditForm(payload);
    setSnackbar({
      open: true,
      variant: "success",
      message: tForm("toasts.pasted"),
    });
  }, [applyClipboardToEditForm, tForm]);

  const handleCancelPaste = useCallback(() => {
    pendingPastePayloadRef.current = null;
    setPasteConfirmOpen(false);
  }, []);

  const handleAddRequirement = useCallback(() => {
    setEditRequirements((prev) => [...prev, createEmptyRequirement()]);
  }, []);

  const handleRemoveRequirement = useCallback((reqId) => {
    setEditRequirements((prev) => {
      const next = prev.filter((r) => r.id !== reqId);
      return next.length === 0 ? [createEmptyRequirement()] : next;
    });
    setEditErrors((prev) => {
      const next = { ...prev };
      delete next[`req-name-${reqId}`];
      delete next[`req-value-${reqId}`];
      return next;
    });
  }, []);

  const handleUpdateRequirement = useCallback((reqId, field, value) => {
    setEditRequirements((prev) =>
      prev.map((r) =>
        r.id === reqId
          ? {
              ...r,
              [field]: field === "scale" ? parseInt(value, 10) || 1 : value,
            }
          : r
      )
    );
  }, []);

  const handleSaveVacancy = useCallback(async () => {
    if (!vacancyId || !vacancy || !readVacancyIsActive(vacancy)) return;
    if (!validateEditForm()) return;
    if (!editCompanyId.trim()) {
      setSaveVacancyError(tDetail("errors.companyRequired"));
      return;
    }

    const companyChanged = editCompanyId !== originalCompanyIdAtEditRef.current;

    const validReqs = editRequirements.filter(
      (r) => String(r.requirementName ?? "").trim() && String(r.requirementValue ?? "").trim()
    );

    const requirements = {};
    const attributes = {};

    validReqs.forEach((r) => {
      const key = toRequirementStorageKey(r.requirementName);
      if (!key) return;
      requirements[key] = String(r.requirementValue ?? "").trim();
      const scaleNumber = typeof r.scale === "number" ? r.scale : parseInt(r.scale, 10) || 5;
      const boundedScale = Math.min(REQUIREMENT_SCALE_MAX, Math.max(REQUIREMENT_SCALE_MIN, scaleNumber));
      attributes[key] = boundedScale / 10;
    });

    const semanticWeight =
      typeof vacancy?.weights?.semantic === "number" && Number.isFinite(vacancy.weights.semantic)
        ? vacancy.weights.semantic
        : 0.5;

    const nextTitle = String(editTitle ?? "").trim();
    const nextDescription = String(editDescription ?? "").trim();
    const nextDetails = String(editDetails ?? "").trim();
    const nextSalary = String(editSalary ?? "").trim();
    const nextAdvantages = String(editAdvantages ?? "").trim();
    const currentDetails = vacancy?.details == null ? "" : String(vacancy.details).trim();
    const currentSalary = vacancy?.salary == null ? "" : String(vacancy.salary).trim();
    const currentAdvantages =
      vacancy?.advantages == null ? "" : String(vacancy.advantages).trim();
    const nextCountry = editCountryCode.trim();
    const nextCountryCode = nextCountry === "" ? "" : nextCountry.toUpperCase();
    const nextStateCode = normalizeStateCode(editStateCode);
    const currentStateCode = readVacancyStateCode(
      vacancy && typeof vacancy === "object" ? vacancy : null
    );
    const nextDepartmentId = editVacancyDepartmentId || null;
    const nextModalityId = editVacancyModalityId || null;
    const nextTypeId = editVacancyTypeId || null;
    const nextPresentationDueAtUtc =
      dateInputValueToPresentationDueAtUtc(editPresentationDueDate);
    const currentPresentationDueAtUtc = getVacancyPresentationDueAtUtc(vacancy);

    const hasOtherFormChanges =
      nextTitle !== String(vacancy?.title ?? "").trim() ||
      nextDescription !== String(vacancy?.description ?? "").trim() ||
      nextDetails !== currentDetails ||
      nextSalary !== currentSalary ||
      nextAdvantages !== currentAdvantages ||
      nextCountryCode !==
        String(vacancy?.countryCode ?? vacancy?.country_code ?? "")
          .trim()
          .toUpperCase() ||
      nextStateCode !== currentStateCode ||
      !sameAllowedCountries(
        editAllowedCountries,
        readVacancyAllowedCountries(vacancy)
      ) ||
      nextDepartmentId !== (getVacancyDepartmentId(vacancy) || null) ||
      nextModalityId !== (getVacancyModalityId(vacancy) || null) ||
      nextTypeId !== (getVacancyTypeId(vacancy) || null) ||
      nextPresentationDueAtUtc !== currentPresentationDueAtUtc ||
      !sameDataProtectionLawIds(
        editDataProtectionLawIds,
        readVacancyDataProtectionLawIds(vacancy)
      ) ||
      JSON.stringify(requirements) !==
        JSON.stringify(
          vacancy?.requirements &&
            typeof vacancy.requirements === "object" &&
            !Array.isArray(vacancy.requirements)
            ? vacancy.requirements
            : {}
        );

    setSavingVacancy(true);
    setSaveVacancyError(null);
    try {
      if (companyChanged && !hasOtherFormChanges) {
        await patchVacancyClientCompany(vacancyId, editCompanyId);
        await fetchVacancy(true);
      } else if (hasOtherFormChanges) {
        const payload: Record<string, unknown> = {
          title: nextTitle,
          description: nextDescription,
          details: nextDetails === "" ? null : nextDetails,
          salary: nextSalary === "" ? null : nextSalary,
          advantages: nextAdvantages === "" ? null : nextAdvantages,
          requirements,
          weights: {
            semantic: semanticWeight,
            attributes,
          },
          vacancyDepartmentId: nextDepartmentId,
          vacancyModalityId: nextModalityId,
          vacancyTypeId: nextTypeId,
          presentationDueAtUtc: nextPresentationDueAtUtc,
        };
        appendVacancyLocationToPayload(payload, {
          countryCode: editCountryCode,
          stateCode: editStateCode,
        });
        appendAllowedCountriesToPayload(payload, editAllowedCountries);
        payload.dataProtectionLawIds = normalizeDataProtectionLawIds(editDataProtectionLawIds);
        if (companyChanged) {
          payload.companyId = editCompanyId;
        }

        const updated = await apiClient.put(
          `/api/recruiter/vacancies/${vacancyId}`,
          payload
        );
        const updatedRecord: Record<string, unknown> =
          updated && typeof updated === "object" && !Array.isArray(updated)
            ? (updated as Record<string, unknown>)
            : {};

        const selectedDepartment = mergedDepartmentOptions.find(
          (option) => option.id === editVacancyDepartmentId
        );
        const selectedModality = mergedModalityOptions.find(
          (option) => option.id === editVacancyModalityId
        );
        const selectedType = mergedTypeOptions.find(
          (option) => option.id === editVacancyTypeId
        );

        const nextDepartmentSummary =
          getVacancyDepartmentSummary(updatedRecord) ??
          createCatalogSummary(selectedDepartment) ??
          null;

        const nextModalitySummary =
          getVacancyModalitySummary(updatedRecord) ??
          createCatalogSummary(selectedModality) ??
          null;

        const selectedTypeSummary = createCatalogSummary(selectedType)
        const nextTypeSummary =
          getVacancyTypeSummary(updatedRecord) ??
          (selectedTypeSummary
            ? {
                ...selectedTypeSummary,
                presentationSlaDays: selectedType?.presentationSlaDays ?? null,
              }
            : null);

        const nextCompanyName =
          companySelectOptions.find((c) => c.id === editCompanyId)?.name ??
          String(updatedRecord.company ?? vacancy?.company ?? "").trim();

        setVacancy((prev) => ({
          ...(prev && typeof prev === "object" ? prev : {}),
          ...updatedRecord,
          title: payload.title,
          description: payload.description,
          details: payload.details,
          salary: payload.salary,
          advantages: payload.advantages,
          countryCode: payload.countryCode,
          stateCode: payload.stateCode,
          state_code: payload.stateCode,
          isOpenToAllCountries: payload.isOpenToAllCountries,
          allowedCountryCodes: payload.allowedCountryCodes,
          companyId: companyChanged ? editCompanyId : prev?.companyId,
          company: companyChanged ? nextCompanyName : prev?.company,
          vacancyDepartmentId: editVacancyDepartmentId || null,
          vacancy_department_id: editVacancyDepartmentId || null,
          vacancyDepartment: nextDepartmentSummary,
          vacancy_department: nextDepartmentSummary,
          department: nextDepartmentSummary?.displayName ?? null,
          vacancyModalityId: editVacancyModalityId || null,
          vacancy_modality_id: editVacancyModalityId || null,
          vacancyModality: nextModalitySummary,
          vacancy_modality: nextModalitySummary,
          modality: nextModalitySummary?.displayName ?? null,
          workArrangement: nextModalitySummary?.displayName ?? null,
          work_arrangement: nextModalitySummary?.displayName ?? null,
          vacancyTypeId: editVacancyTypeId || null,
          vacancy_type_id: editVacancyTypeId || null,
          vacancyType: nextTypeSummary,
          vacancy_type: nextTypeSummary,
          presentationDueAtUtc: nextPresentationDueAtUtc,
          presentation_due_at_utc: nextPresentationDueAtUtc,
          dataProtectionLawIds: payload.dataProtectionLawIds,
          dataProtectionLaws:
            readVacancyDataProtectionLaws(updatedRecord).length > 0
              ? readVacancyDataProtectionLaws(updatedRecord)
              : normalizeDataProtectionLawIds(editDataProtectionLawIds)
                  .map((id) =>
                    mergeLinkedLawOptions(
                      lawOptions,
                      readVacancyDataProtectionLaws(vacancy)
                    ).find((law) => law.id === id)
                  )
                  .filter((law): law is VacancyDataProtectionLaw => law != null),
        }));

        const nextPublicSlug = readPublicSlug(updatedRecord)
        if (
          nextPublicSlug &&
          pathSegment &&
          pathSegment !== nextPublicSlug
        ) {
          router.replace(
            buildRecruiterVacancyPath({
              id: vacancyId,
              publicSlug: nextPublicSlug,
            })
          )
        }

        if (companyChanged) {
          await fetchVacancy(true);
        }
      }

      setIsEditing(false);
      setSnackbar({
        open: true,
        variant: "success",
        message: tDetail("toasts.saved"),
      });
    } catch (err) {
      const msg = companyChanged
        ? mapVacancyCompanyPatchError(err)
        : getApiErrorMessage(err) || tDetail("errors.saveFailed");
      setSaveVacancyError(msg);
      setSnackbar({ open: true, variant: "error", message: msg });
    } finally {
      setSavingVacancy(false);
    }
  }, [
    vacancyId,
    pathSegment,
    router,
    vacancy,
    editCompanyId,
    editTitle,
    editDescription,
    editDetails,
    editSalary,
    editAdvantages,
    editCountryCode,
    editStateCode,
    editAllowedCountries,
    editVacancyDepartmentId,
    editVacancyModalityId,
    editVacancyTypeId,
    editPresentationDueDate,
    editDataProtectionLawIds,
    lawOptions,
    editRequirements,
    validateEditForm,
    fetchVacancy,
    mergedDepartmentOptions,
    mergedModalityOptions,
    mergedTypeOptions,
    createCatalogSummary,
    companySelectOptions,
    tDetail,
  ]);

  const handleFinishProcess = useCallback(
    async (data: { calification: number; comments: string }) => {
      if (!vacancyId) {
        throw new Error(tDetail("errors.missingId"))
      }

      setFinishingProcess(true)

      try {
        const result = await finishVacancyProcess(vacancyId, data)
        await fetchVacancy(true)
        setVacancy((prev) => ({
          ...(prev && typeof prev === "object" ? prev : {}),
          status: "Closed",
          state: "Closed",
          isVacancyDone: true,
          is_vacancy_done: true,
          isCompanyActive: false,
          is_company_active: false,
          companyIsActive: false,
          company_is_active: false,
          isActive: false,
          is_active: false,
          readOnly: true,
          read_only: true,
          canFinishProcess: true,
          can_finish_process: true,
          calification: result.calification,
          comments: result.comments,
        }))
        setFinishProcessModalOpen(false)
        setSnackbar({
          open: true,
          variant: "success",
          message: tDetail("toasts.finishSuccess"),
        })
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : tDetail("errors.finishFailed")
        throw new Error(message)
      } finally {
        setFinishingProcess(false)
      }
    },
    [vacancyId, fetchVacancy, tDetail]
  )

  useEffect(() => {
    fetchStages();
  }, [fetchStages]);

  useEffect(() => {
    fetchStatuses();
  }, [fetchStatuses]);

  useEffect(() => {
    if (!isEditing) return
    void fetchVacancyCatalogs()
  }, [isEditing, fetchVacancyCatalogs]);

  const fallbackKanbanStages = useMemo(
    () => parseFallbackKanbanStages(tMatching.raw("fallbackKanbanStages")),
    [tMatching]
  );

  const kanbanStageNames = useMemo(
    () => stages.map((s) => s.name).filter(Boolean),
    [stages]
  );

  const shortcutStages = useMemo(
    () => stages.filter((stage) => isRejectionShortcutStage(stage)),
    [stages]
  );

  const vacancyReadOnlyReason = useMemo(
    () => getVacancyRecruiterReadOnlyReason(vacancy, companies),
    [vacancy, companies]
  );

  const isVacancyReadOnly = useMemo(
    () => isVacancyRecruiterReadOnly(vacancy, companies),
    [vacancy, companies]
  );

  const vacancyReadOnlyTitle = vacancyRecruiterReadOnlyTitle(vacancyReadOnlyReason);

  const isClosedForAi = useMemo(() => isVacancyClosedForAi(vacancy), [vacancy]);
  const aiClosedReason = isClosedForAi ? tDetail("aiClosed.disabledReason") : undefined;
  const aiActionTitle = aiClosedReason ?? vacancyReadOnlyTitle;

  const isVacancyDone = useMemo(() => {
    if (!vacancy || typeof vacancy !== "object") return false
    const record = vacancy as Record<string, unknown>
    return record.isVacancyDone === true || record.is_vacancy_done === true
  }, [vacancy])

  const vacancyCalification = useMemo(() => {
    if (!vacancy || typeof vacancy !== "object") return null
    const record = vacancy as Record<string, unknown>
    const cal = record.calification ?? record.Calification
    if (typeof cal === "number" && cal >= 1 && cal <= 5) return cal
    return null
  }, [vacancy])

  const vacancyComments = useMemo(() => {
    if (!vacancy || typeof vacancy !== "object") return null
    const record = vacancy as Record<string, unknown>
    const comments = record.comments ?? record.Comments
    if (typeof comments === "string" && comments.trim() !== "") {
      return comments.trim()
    }
    return null
  }, [vacancy])

  useEffect(() => {
    if (!isVacancyReadOnly) return;
    setIsEditing(false);
    setSaveVacancyError(null);
  }, [isVacancyReadOnly]);

  const loadSmartCandidates = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!vacancyId) return;
      if (isClosedForAi) return;
      if (isVacancyReadOnly && !options?.silent) return;

      setLoadingSmart(true);
      setSmartError(null);
      if (!options?.silent) {
        setSmartCandidates(null);
      }

      try {
        const url = `/api/recruiter/vacancies/${vacancyId}/search-candidates?minScore=0.7`;
        const data = await apiClient.post(url, {});
        const list = unwrapListArray(data);
        setSmartCandidates(list);

        if (!options?.silent) {
          const count = list.length;
          setSnackbar({
            open: true,
            variant: count > 0 ? "success" : "info",
            message:
              count > 0
                ? `Se encontraron ${count} candidato${count === 1 ? "" : "s"}.`
                : "No se encontraron candidatos con ese criterio.",
          });
        }
      } catch (err) {
        const msg = err?.message ?? err?.detail ?? tMatching("toasts.loadMatchFailed");
        setSmartError(msg);
        setSmartCandidates([]);
        if (!options?.silent) {
          setSnackbar({ open: true, variant: "error", message: msg });
        }
        if (isVacancyReadOnlyConflict(err)) void fetchVacancy(true);
      } finally {
        setLoadingSmart(false);
      }
    },
    [vacancyId, isVacancyReadOnly, isClosedForAi, tMatching]
  );

  const handleSearchSmartRecommendations = useCallback(() => {
    if (isClosedForAi) return;
    setSearchMode("ai");
    void loadSmartCandidates();
  }, [loadSmartCandidates, isClosedForAi]);

  const runManualSearch = useCallback(
    async (query: string) => {
      if (isVacancyReadOnly) return;
      const q = query.trim();
      if (!q) {
        manualSearchRequestId.current += 1;
        setManualPool([]);
        setManualSearchError(null);
        setLoadingManualPool(false);
        return;
      }
      const requestId = ++manualSearchRequestId.current;
      setLoadingManualPool(true);
      setManualSearchError(null);
      try {
        const result = await listRecruiterCandidatesAll({
          page: 1,
          pageSize: QUERY_FETCH_ALL_PAGE_SIZE,
          search: q,
        });
        if (requestId !== manualSearchRequestId.current) return;
        const mapped = result.items
          .map((item) => mapBankCandidateToMatchCard(item))
          .filter((item): item is VacancyApplicantLike => item != null);
        setManualPool(mapped);
      } catch (err) {
        if (requestId !== manualSearchRequestId.current) return;
        const msg =
          err?.message ?? err?.detail ?? tMatching("manualSearchError");
        setManualSearchError(msg);
      } finally {
        if (requestId === manualSearchRequestId.current) {
          setLoadingManualPool(false);
        }
      }
    },
    [isVacancyReadOnly, tMatching]
  );

  const retryManualSearch = useCallback(() => {
    void runManualSearch(manualQuery);
  }, [runManualSearch, manualQuery]);

  const handleEnterManualSearch = useCallback(() => {
    if (isVacancyReadOnly) return;
    setSearchMode("manual");
    setSmartError(null);
  }, [isVacancyReadOnly]);

  useEffect(() => {
    if (searchMode !== "manual" || isVacancyReadOnly) return;
    const trimmed = manualQuery.trim();
    if (!trimmed) {
      manualSearchRequestId.current += 1;
      setManualPool([]);
      setManualSearchError(null);
      setLoadingManualPool(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void runManualSearch(trimmed);
    }, MANUAL_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [manualQuery, searchMode, isVacancyReadOnly, runManualSearch]);

  useEffect(() => {
    if (!vacancyId || loading || !isVacancyReadOnly || isClosedForAi || smartCandidates !== null) return;
    void loadSmartCandidates({ silent: true });
  }, [vacancyId, loading, isVacancyReadOnly, isClosedForAi, smartCandidates, loadSmartCandidates]);

  useEffect(() => {
    if (!vacancyId) return;
    if (loading) return;
    document.title = formatVacancyDetailDocumentTitle(
      vacancy?.title != null && String(vacancy.title).trim() !== ""
        ? vacancy.title
        : null
    );
  }, [vacancyId, loading, vacancy?.title]);

  const statusConfig = vacancy ? getStatusConfig(vacancy.status, t) : getStatusConfig("activa", t);
  const canSharePublicLink = isVacancyPublicLinkShareable(vacancy);
  const vacancyIsPublished = readVacancyIsPublished(vacancy);
  /** Backend flag for drafts created with `Vacancies:CreateAsDraft`; legacy Draft rows stay `false`. */
  const isVacancyDraft =
    vacancy != null &&
    typeof vacancy === "object" &&
    (vacancy as Record<string, unknown>).isPendingActivation === true;

  const handleVacancyActivated = useCallback(
    (result: { status?: string }) => {
      setVacancy((prev) =>
        prev && typeof prev === "object"
          ? { ...prev, status: result.status || "Open", isPendingActivation: false }
          : prev
      );
      void fetchVacancy(true);
    },
    [fetchVacancy]
  );

  const handleActivateSnackbar = useCallback(
    (message: string, variant: "success" | "error" = "success") =>
      setSnackbar({ open: true, message, variant }),
    []
  );
  const isPublicationLocked =
    isVacancyReadOnly || savingVacancy || finishingProcess;

  const handleTogglePublication = useCallback(
    async (next: boolean) => {
      if (!vacancyId || isVacancyReadOnly || updatingPublication) return;
      setUpdatingPublication(true);
      try {
        const updated = await patchVacancyIsPublished(vacancyId, next);
        const confirmed =
          updated && typeof updated === "object" && !Array.isArray(updated)
            ? readVacancyIsPublished({ isPublished: next, ...updated })
            : next;
        setVacancy((prev) => ({
          ...(prev && typeof prev === "object" ? prev : {}),
          isPublished: confirmed,
          is_published: confirmed,
        }));
        setSnackbar({
          open: true,
          variant: "success",
          message: confirmed
            ? tDetail("toasts.published")
            : tDetail("toasts.archived"),
        });
      } catch (err) {
        if (isVacancyReadOnlyConflict(err)) {
          await fetchVacancy(true);
          setSnackbar({
            open: true,
            variant: "error",
            message: tDetail("errors.publicationConflict"),
          });
          return;
        }
        setSnackbar({
          open: true,
          variant: "error",
          message:
            extractStructuredApiErrorMessage(err) ||
            tDetail("errors.publicationFailed"),
        });
      } finally {
        setUpdatingPublication(false);
      }
    },
    [vacancyId, isVacancyReadOnly, updatingPublication, fetchVacancy, tDetail]
  );

  const renderPublicationSwitch = () => (
    <>
    {isVacancyDraft && vacancyId ? (
      <ActivateVacancyButton
        vacancyId={vacancyId}
        onActivated={handleVacancyActivated}
        onSnackbar={handleActivateSnackbar}
        disabled={savingVacancy || finishingProcess}
      />
    ) : null}
    <VacancyPublicationSwitch
      checked={vacancyIsPublished}
      onCheckedChange={handleTogglePublication}
      label={
        vacancyIsPublished
          ? isVacancyDraft
            ? tDetail("publication.publishOnActivation")
            : tDetail("publication.published")
          : tDetail("publication.archived")
      }
      description={
        vacancyIsPublished
          ? isVacancyDraft
            ? tDetail("publication.helperPublishOnActivation")
            : tDetail("publication.helperPublished")
          : tDetail("publication.helperArchived")
      }
      disabled={isPublicationLocked}
      disabledReason={
        isVacancyReadOnly ? tDetail("publication.readOnlyHint") : undefined
      }
      isBusy={updatingPublication}
      variant="compact"
    />
    {isVacancyDraft ? (
      <p className="basis-full font-sans text-xs text-muted-foreground">
        {tDetail("activation.draftHint")}
      </p>
    ) : null}
    </>
  );
  /** AI match suggestions from vacancy (for "Posibles candidatos" container). */
  const vacancyCandidates = useMemo(
    () =>
      Array.isArray(vacancy?.aiMatchSuggestions)
        ? vacancy.aiMatchSuggestions
        : Array.isArray(vacancy?.matches)
          ? vacancy.matches
          : [],
    [vacancy?.aiMatchSuggestions, vacancy?.matches]
  );

  /** Applicants for Kanban board. */
  const applicants = useMemo(
    () => (Array.isArray(vacancy?.applicants) ? vacancy.applicants : []),
    [vacancy?.applicants]
  );

  const vacancyHasSalary = useMemo(() => {
    const record = (vacancy ?? {}) as Record<string, unknown>;
    return [record.salary, record.minSalaryUsd, record.maxSalaryUsd].some(
      (value) => value != null && String(value).trim() !== "" && Number(value) !== 0
    );
  }, [vacancy]);

  const handleKanbanCriteriaChange = useCallback(
    (next: KanbanCriteriaFilters) => {
      const query = writeKanbanCriteriaToUrl(
        new URLSearchParams(searchParamsString),
        next
      ).toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParamsString]
  );

  const handleClearKanbanCriteria = useCallback(() => {
    handleKanbanCriteriaChange(EMPTY_KANBAN_CRITERIA_FILTERS);
  }, [handleKanbanCriteriaChange]);

  /* Re-pide solo las postulaciones al cambiar los criterios (page=1); un error no borra el tablero. */
  useEffect(() => {
    if (!vacancyId) return;
    if (kanbanCriteriaKeyValue === appliedKanbanCriteriaKeyRef.current) return;
    appliedKanbanCriteriaKeyRef.current = kanbanCriteriaKeyValue;
    const requestId = ++kanbanCriteriaRequestId.current;
    setKanbanCriteriaLoading(true);
    setKanbanCriteriaError(null);
    fetchFilteredApplicants(vacancyId, vacancy, kanbanCriteriaRef.current)
      .then((nextApplicants) => {
        if (requestId !== kanbanCriteriaRequestId.current) return;
        setVacancy((prev) =>
          prev && typeof prev === "object"
            ? { ...prev, applicants: nextApplicants, Applicants: nextApplicants }
            : prev
        );
      })
      .catch((err: unknown) => {
        if (requestId !== kanbanCriteriaRequestId.current) return;
        setKanbanCriteriaError(
          getApiErrorMessage(err) || tMatching("criteriaFilters.loadFailed")
        );
      })
      .finally(() => {
        if (requestId === kanbanCriteriaRequestId.current) {
          setKanbanCriteriaLoading(false);
        }
      });
    // `vacancy` solo aporta el análisis IA ya cargado; no debe re-disparar la petición.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kanbanCriteriaKeyValue, vacancyId, tMatching]);

  const kanbanCriteriaFilterBar = (
    <KanbanCriteriaFilterBar
      filters={kanbanCriteria}
      onChange={handleKanbanCriteriaChange}
      onClear={handleClearKanbanCriteria}
      vacancyHasSalary={vacancyHasSalary}
      isLoading={kanbanCriteriaLoading}
      errorMessage={kanbanCriteriaError}
    />
  );

  /** Calculate if process can be finished based on the current kanban state. */
  const canFinishProcess = useMemo(
    () =>
      canFinishVacancyProcess({
        vacancy,
        applicants,
        stages,
        candidateStageOverrides,
      }),
    [vacancy, applicants, stages, candidateStageOverrides]
  )

  const showFinishProcessButton = useMemo(() => {
    return canFinishProcess && !isVacancyDone && !isVacancyReadOnly
  }, [canFinishProcess, isVacancyDone, isVacancyReadOnly])

  /**
   * Posibles candidatos: AI suggestions minus anyone already in Etapas.
   * Backend may still return included people in aiMatchSuggestions after "Incluir al proceso".
   */
  const possibleCandidatesToDisplay = useMemo(
    () => filterCandidatesNotInProcess(vacancyCandidates, applicants),
    [vacancyCandidates, applicants]
  );

  /** Identity keys already in Posibles candidatos or Etapas (exclude from search lists). */
  const excludedSearchIdentityKeys = useMemo(
    () =>
      buildPersonIdentityKeySet([
        ...vacancyCandidates,
        ...applicants,
      ]),
    [vacancyCandidates, applicants]
  );

  /** Search results to show: exclude anyone already in aiMatchSuggestions or applicants. */
  const searchResultsToDisplay = useMemo(() => {
    if (smartCandidates == null || smartCandidates.length === 0) return [];
    return smartCandidates.filter(
      (m) => !isPersonInIdentitySet(m, excludedSearchIdentityKeys)
    );
  }, [smartCandidates, excludedSearchIdentityKeys]);

  const manualResultsToDisplay = useMemo(() => {
    const selectedCards = Array.from(selectedManualById.values());
    const pool = manualQuery.trim()
      ? [...selectedCards, ...manualPool]
      : selectedCards;
    return buildManualSearchResults({
      pool,
      query: manualQuery,
      selectedIds: selectedManualCandidateIds,
      excludedKeys: excludedSearchIdentityKeys,
    });
  }, [
    manualPool,
    manualQuery,
    selectedManualCandidateIds,
    selectedManualById,
    excludedSearchIdentityKeys,
  ]);

  const isManualSearchMode = searchMode === "manual";

  /** Candidates from Search only (for selection and Match button in Search container). */
  const displayCandidates = isManualSearchMode
    ? manualResultsToDisplay
    : searchResultsToDisplay;

  const activeSelectedCandidateIds = isManualSearchMode
    ? selectedManualCandidateIds
    : selectedCandidateIds;

  const orderedKanbanStageNames = useMemo(
    () =>
      resolveOrderedStageNames(
        kanbanStageNames,
        applicants,
        fallbackKanbanStages
      ),
    [kanbanStageNames, applicants, fallbackKanbanStages]
  );

  const candidatesByStage = useMemo(() => {
    const columnStages =
      orderedKanbanStageNames.length > 0
        ? orderedKanbanStageNames
        : kanbanStageNames;
    if (applicants.length === 0) {
      return columnStages.map((stage) => ({ stage, candidates: [] }));
    }
    const withMeta = applicants.map((match, i) => {
      const candidateId = getKanbanRowId(match, i);
      const stage =
        candidateStageOverrides[candidateId] ??
        normalizeKanbanStage(
          match.applicationStage ?? match.stage,
          columnStages
        );
      return { match, candidateId, stage };
    });
    return columnStages.map((stage) => ({
      stage,
      candidates: withMeta
        .filter((c) => c.stage === stage)
        .map((c) => ({ match: c.match, candidateId: c.candidateId })),
    }));
  }, [
    applicants,
    candidateStageOverrides,
    kanbanStageNames,
    orderedKanbanStageNames,
  ]);

  const handleKanbanStageDrop = useCallback(
    async (candidateId, newStage) => {
      if (isVacancyReadOnly) return;
      if (loadingMoveStage || pendingStageMove) return;
      setApplicationStatusError(null);
      const applicantIndex = applicants.findIndex(
        (m, i) => getKanbanRowId(m, i) === candidateId
      );
      const applicant =
        applicantIndex >= 0 ? applicants[applicantIndex] : null;
      const applicationId = applicant?.applicationId ?? applicant?.application_id;
      const currentStage =
        candidateStageOverrides[candidateId] ??
        normalizeKanbanStage(
          applicant?.applicationStage ?? applicant?.stage,
          orderedKanbanStageNames
        );
      const currentRef = {
        id: String(
          applicant?.applicationStageId ?? applicant?.application_stage_id ?? ""
        ).trim(),
        name: currentStage,
      };
      const targetMeta = stages.find(
        (s) => (s.name || "").trim() === (newStage || "").trim()
      );
      const targetRef = {
        id: String(targetMeta?.id ?? "").trim(),
        name: newStage,
      };
      const currentStatusId =
        candidateStatusOverrides[candidateId] ??
        applicant?.applicationStatusId ??
        applicant?.statusId ??
        statuses.find(
          (status) =>
            (status.name || "").toLowerCase() ===
            String(
              applicant?.applicationStatus ?? applicant?.status ?? ""
            ).toLowerCase()
        )?.id ??
        statuses[0]?.id ??
        "";
      const validation = validateStageMove(
        currentRef,
        targetRef,
        stages,
        currentStatusId,
        statuses
      );

      if (!validation.allowed) {
        const normalized = normalizeStageMoveValidationError(
          validation.code,
          tMatching
        );
        setSnackbar({
          open: true,
          variant: "error",
          message: normalized.text,
        });
        return;
      }

      const interviewLeave = validateInterviewStageLeaveMove({
        current: currentRef,
        target: targetRef,
        catalog: stages,
        interviewDone: readInterviewDoneFromApplicant(applicant),
        hasInterviewFeedback: readHasInterviewFeedbackFromApplicant(applicant),
      });
      if (!interviewLeave.allowed) {
        const normalized = normalizeStageMoveValidationError(
          interviewLeave.code,
          tMatching
        );
        setSnackbar({
          open: true,
          variant: "error",
          message: normalized.text,
        });
        return;
      }

      const currentName = String(currentStage ?? "").trim().toLowerCase();
      const nextName = String(newStage ?? "").trim().toLowerCase();
      if (currentName !== "" && currentName === nextName) return;

      const stageId = targetMeta?.id ?? targetMeta?.uuid;
      if (!applicationId || !stageId) {
        setSnackbar({
          open: true,
          variant: "error",
          message: tMatching("errors.moveStageFailed"),
        });
        return;
      }

      setPendingStageMove({
        candidateId,
        applicationId,
        stageId,
        newStage,
        fromStage: currentStage,
        candidateProfileId: applicant?.candidateProfileId ?? null,
        displayName: pickApplicantDisplayName(
          applicant,
          applicantIndex >= 0 ? applicantIndex : 0
        ),
      });
    },
    [
      applicants,
      stages,
      statuses,
      orderedKanbanStageNames,
      candidateStageOverrides,
      candidateStatusOverrides,
      isVacancyReadOnly,
      loadingMoveStage,
      pendingStageMove,
      tMatching,
    ]
  );

  const handleCancelPendingStageMove = useCallback(() => {
    if (loadingMoveStage) return;
    setPendingStageMove(null);
  }, [loadingMoveStage]);

  const handleConfirmPendingStageMove = useCallback(async () => {
    if (!pendingStageMove || loadingMoveStage) return;
    const { candidateId, applicationId, stageId, newStage, candidateProfileId } = pendingStageMove;

    setCandidateStageOverrides((prev) => ({ ...prev, [candidateId]: newStage }));
    setLoadingMoveStage(true);
    try {
      const moveResponse = await apiClient.patch(
        `/api/recruiter/applications/${applicationId}/move-to-stage`,
        { stageId, notes: "" }
      );
      const prompt = normalizeAssessmentPrompt(
        (moveResponse as { assessmentPrompt?: unknown } | null)?.assessmentPrompt,
        applicationId
      );
      if (prompt) {
        setAssessmentPromptProfileId(candidateProfileId ?? null);
        setAssessmentPromptStageId(stageId ?? null);
        setAssessmentPrompt(prompt);
      }
      setSnackbar({
        open: true,
        variant: "success",
        message: tMatching("errors.candidateMovedStage"),
      });
      setPendingStageMove(null);
      /* El servidor restablece el estado de postulación al predeterminado; hay que alinear la vista. */
      try {
        await fetchVacancy(true);
        setCandidateStageOverrides((prev) => {
          const next = { ...prev };
          delete next[candidateId];
          return next;
        });
        setCandidateStatusOverrides((prev) => {
          const next = { ...prev };
          delete next[candidateId];
          return next;
        });
      } catch {
        /* La etapa ya se guardó; si falla recargar la vacante, los overrides mantienen la UI coherente. */
      }
    } catch (err) {
      const normalized = normalizeMoveStageError(err, tMatching);
      setSnackbar({
        open: true,
        variant: "error",
        message: normalized.text,
      });
      setCandidateStageOverrides((prev) => {
        const next = { ...prev };
        delete next[candidateId];
        return next;
      });
      setPendingStageMove(null);
      if (normalized.withdrawn) {
        /* El candidato se retiró mientras se veía el tablero: recargar para bloquear la tarjeta. */
        void fetchVacancy(true).catch(() => {});
      }
    } finally {
      setLoadingMoveStage(false);
    }
  }, [pendingStageMove, loadingMoveStage, fetchVacancy, tMatching]);

  const handleKanbanCardDragStart = useCallback(
    (stage, statusId, interviewDone, hasInterviewFeedback) => {
      setDragFromStage(stage);
      setDragFromStatusId(statusId ?? null);
      setDragFromInterviewDone(interviewDone === true);
      setDragFromHasInterviewFeedback(hasInterviewFeedback === true);
    },
    []
  );

  const handleKanbanCardDragEnd = useCallback(() => {
    setDragFromStage(null);
    setDragFromStatusId(null);
    setDragFromInterviewDone(null);
    setDragFromHasInterviewFeedback(null);
    setDragOverStage(null);
  }, []);

  const handleInterviewFeedbackComplete = useCallback(
    (payload: InterviewFeedbackCompletePayload) => {
      setSnackbar({
        open: true,
        variant: payload.variant,
        message: payload.message,
      });
      if (payload.shouldRefresh) {
        refreshVacancyInterviewBoard();
      }
    },
    [refreshVacancyInterviewBoard]
  );

  const getKanbanDropState = (stage) => {
    const stageMeta =
      stages.find(
        (item) =>
          String(item.name ?? "").trim().toLowerCase() ===
          String(stage ?? "").trim().toLowerCase()
      ) ?? null;
    const isForeignDrag =
      dragFromStage != null &&
      String(dragFromStage).trim().toLowerCase() !==
        String(stage).trim().toLowerCase();
    const validation = isForeignDrag
      ? validateStageMove(
          dragFromStage,
          stageMeta ?? stage,
          stages,
          dragFromStatusId,
          statuses
        )
      : { allowed: false, code: "skip_not_allowed" };
    const interviewLeave =
      isForeignDrag && validation.allowed
        ? validateInterviewStageLeaveMove({
            current: dragFromStage,
            target: stageMeta ?? stage,
            catalog: stages,
            interviewDone: dragFromInterviewDone === true,
            hasInterviewFeedback: dragFromHasInterviewFeedback === true,
          })
        : { allowed: true, code: "ok" };
    const leaveBlocked = interviewLeave.allowed !== true;
    return {
      stageMeta,
      dropAllowed: isForeignDrag && validation.allowed && !leaveBlocked,
      dropBlockCode: leaveBlocked
        ? interviewLeave.code
        : isForeignDrag && !validation.allowed
          ? validation.code
          : null,
      isDragActive: isForeignDrag,
      columnShortcutStages: shortcutStages.filter(
        (item) =>
          String(item.name ?? "").trim().toLowerCase() !==
          String(stage ?? "").trim().toLowerCase()
      ),
    };
  };

  const handleKanbanDragEnter = useCallback((stage) => {
    setDragOverStage(stage);
  }, []);

  const handleKanbanDragLeave = useCallback(() => {
    setDragOverStage(null);
  }, []);

  const handleKanbanDropBlocked = useCallback(
    (blockCode) => {
      if (
        blockCode === "final_status_required" ||
        blockCode === "interview_not_done" ||
        blockCode === "interview_feedback_required"
      ) {
        const normalized = normalizeStageMoveValidationError(
          blockCode,
          tMatching
        );
        setSnackbar({
          open: true,
          variant: "error",
          message: normalized.text,
        });
      }
    },
    [tMatching]
  );

  const handleStatusChange = useCallback(
    async (candidateId, statusId) => {
      if (isVacancyReadOnly) return;
      setApplicationStatusError(null);
      const applicant = applicants.find(
        (m, i) => getKanbanRowId(m, i) === candidateId
      );
      const applicationId = applicant?.applicationId ?? applicant?.application_id;
      if (!applicationId) {
        setApplicationStatusError({
          text: tMatching("errors.missingApplicationId"),
          showEstadosLink: false,
        });
        return;
      }

      setCandidateStatusOverrides((prev) => ({ ...prev, [candidateId]: statusId }));
      setUpdatingStatusCandidateId(candidateId);
      try {
        await apiClient.patch(
          `/api/recruiter/applications/${applicationId}/application-status`,
          { applicationStatusId: statusId }
        );
        setSnackbar({
          open: true,
          variant: "success",
          message: tMatching("errors.applicationStatusUpdated"),
        });
        try {
          await fetchVacancy(true);
          setCandidateStatusOverrides((prev) => {
            const next = { ...prev };
            delete next[candidateId];
            return next;
          });
        } catch {
          /* El estado ya se guardó; si falla recargar la vacante, el override mantiene la UI coherente. */
        }
      } catch (err) {
        const normalized = normalizeApplicationStatusError(err, tMatching);
        setApplicationStatusError(normalized);
        setSnackbar({
          open: true,
          variant: "error",
          message: normalized.text,
        });
        setCandidateStatusOverrides((prev) => {
          const next = { ...prev };
          delete next[candidateId];
          return next;
        });
        if (normalized.withdrawn) {
          /* El candidato se retiró mientras se veía el tablero: recargar para bloquear la tarjeta. */
          void fetchVacancy(true).catch(() => {});
        }
      } finally {
        setUpdatingStatusCandidateId(null);
      }
    },
    [applicants, fetchVacancy, isVacancyReadOnly, tMatching]
  );

  const handleToggleCandidate = useCallback(
    (id: string, checked: boolean) => {
      if (isManualSearchMode) {
        setSelectedManualCandidateIds((prev) => {
          const next = new Set(prev);
          if (checked) next.add(id);
          else next.delete(id);
          return next;
        });
        setSelectedManualById((prev) => {
          const next = new Map(prev);
          if (checked) {
            if (!next.has(id)) {
              const match =
                displayCandidates.find(
                  (m, i) => String(getCandidateId(m, i)) === id
                ) ??
                manualPool.find(
                  (m, i) => String(getCandidateId(m, i)) === id
                );
              if (match) next.set(id, match);
            }
          } else {
            next.delete(id);
          }
          return next;
        });
        return;
      }
      setSelectedCandidateIds((prev) => {
        const next = new Set(prev);
        if (checked) next.add(id);
        else next.delete(id);
        return next;
      });
    },
    [isManualSearchMode, manualPool, displayCandidates]
  );

  const handleSelectAllCandidates = useCallback(() => {
    if (displayCandidates.length === 0) return;
    const nextIds = new Set<string>();
    const nextMap = new Map<string, VacancyApplicantLike>();
    displayCandidates.forEach((m, i) => {
      const id = String(getCandidateId(m, i));
      nextIds.add(id);
      nextMap.set(id, m);
    });
    if (isManualSearchMode) {
      setSelectedManualCandidateIds(nextIds);
      setSelectedManualById(nextMap);
    } else {
      setSelectedCandidateIds(nextIds);
    }
  }, [displayCandidates, isManualSearchMode]);

  const handleDeselectAllCandidates = useCallback(() => {
    if (isManualSearchMode) {
      setSelectedManualCandidateIds(new Set<string>());
      setSelectedManualById(new Map());
    } else {
      setSelectedCandidateIds(new Set<string>());
    }
  }, [isManualSearchMode]);

  const handleTogglePossibleCandidate = useCallback((candidateId, checked) => {
    setSelectedPossibleCandidateIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(candidateId);
      else next.delete(candidateId);
      return next;
    });
  }, []);

  const handleStartProcess = useCallback(async () => {
    if (!vacancyId || isVacancyReadOnly) return;
    const candidateProfileIds = possibleCandidatesToDisplay
      .map((match, index) => (selectedPossibleCandidateIds.has(getCandidateId(match, index)) ? match.candidateProfileId : null))
      .filter((pid) => pid != null && String(pid).trim() !== "");
    if (candidateProfileIds.length === 0) return;
    setLoadingStartProcess(true);
    setStartProcessError(null);
    try {
      await apiClient.post("/api/recruiter/applications/start", {
        vacancyId,
        candidateProfileIds,
      });
      setSelectedPossibleCandidateIds(new Set());
      await fetchVacancy(true);
      setSnackbar({
        open: true,
        variant: "success",
        message: tMatching("toasts.processStarted"),
      });
      scrollToEtapas();
    } catch (err) {
      const msg = err?.message ?? err?.detail ?? "No se pudo iniciar el proceso.";
      setStartProcessError(msg);
      setSnackbar({ open: true, variant: "error", message: msg });
    } finally {
      setLoadingStartProcess(false);
    }
  }, [vacancyId, possibleCandidatesToDisplay, selectedPossibleCandidateIds, fetchVacancy, scrollToEtapas, isVacancyReadOnly, tMatching]);

  /** Selected candidate document IDs to send to the match API. */
  const selectedDocumentIds = displayCandidates
    .map((m, i) =>
      activeSelectedCandidateIds.has(getCandidateId(m, i))
        ? m.candidateDocumentId
        : null
    )
    .filter((docId) => docId != null && String(docId).trim() !== "");

  const handleMatch = useCallback(async () => {
    if (!vacancyId || isVacancyReadOnly || isClosedForAi) return;
    const items = displayCandidates
      .map((match, index) => {
        if (!activeSelectedCandidateIds.has(getCandidateId(match, index))) {
          return null;
        }
        const documentId = match.candidateDocumentId;
        if (documentId == null || String(documentId).trim() === "") return null;
        return {
          documentId: String(documentId),
          displayName: pickApplicantDisplayName(match, index),
        };
      })
      .filter(Boolean);
    if (items.length === 0) return;

    setLoadingMatch(true);
    setMatchError(null);
    setMatchProgress({
      cycleKey: null,
      isCompleted: false,
      batchIndex: 0,
      batchTotal: items.length,
      currentName: null,
    });

    try {
      const result = await runVacancyPreliminaryMatchBatch({
        items,
        matchOne: async (documentId) => {
          await apiClient.post(`/api/recruiter/vacancies/${vacancyId}/match`, [documentId]);
        },
        onProgress: (progress) => {
          setMatchProgress({
            cycleKey: progress.cycleKey,
            isCompleted: progress.isCompleted,
            batchIndex: progress.batchIndex,
            batchTotal: progress.batchTotal,
            currentName: progress.displayName ?? null,
          });
        },
        getErrorMessage: (err) =>
          getApiErrorMessage(err) || tMatching("toasts.matchFailed"),
      });

      await fetchVacancy(true);

      if (result.succeeded === 0) {
        const firstFailure = result.failed[0];
        const msg =
          firstFailure?.message ?? tMatching("toasts.matchFailed");
        setMatchError(msg);
        setSnackbar({ open: true, variant: "error", message: msg });
        return;
      }

      if (result.failed.length > 0) {
        const names = result.failed
          .map((item) => item.displayName || item.documentId)
          .join(", ");
        setSnackbar({
          open: true,
          variant: "success",
          message: tMatching("toasts.matchPartialSuccess", {
            succeeded: result.succeeded,
            total: result.total,
            names,
          }),
        });
        scrollToPossibleCandidates();
        return;
      }

      setSnackbar({
        open: true,
        variant: "success",
        message: tMatching("toasts.matchSuccess"),
      });
      scrollToPossibleCandidates();
    } catch (err) {
      const msg =
        getApiErrorMessage(err) || tMatching("toasts.matchFailed");
      setMatchError(msg);
      setSnackbar({ open: true, variant: "error", message: msg });
      if (isVacancyReadOnlyConflict(err)) void fetchVacancy(true);
    } finally {
      setLoadingMatch(false);
      setMatchProgress({
        cycleKey: null,
        isCompleted: false,
        batchIndex: 0,
        batchTotal: 0,
        currentName: null,
      });
    }
  }, [
    vacancyId,
    displayCandidates,
    activeSelectedCandidateIds,
    fetchVacancy,
    scrollToPossibleCandidates,
    isVacancyReadOnly,
    isClosedForAi,
    tMatching,
  ]);

  const selectedCount = activeSelectedCandidateIds.size;

  const linkedLaws = useMemo(
    () => readVacancyDataProtectionLaws(vacancy),
    [vacancy]
  );
  const lawFieldOptions = useMemo(
    () => mergeLinkedLawOptions(lawOptions, linkedLaws),
    [lawOptions, linkedLaws]
  );

  const breadcrumbLabel = vacancy?.title ? vacancy.title : tDetail("page.fallbackTitle");

  const breadcrumbTrail = useMemo(
    () => [
      { label: t("breadcrumb"), href: "/portal-rrhh/vacantes" },
      { label: breadcrumbLabel },
    ],
    [breadcrumbLabel, t]
  );

  const showVacancyInfo = Boolean(vacancy)
  const showTopRow = showVacancyInfo
  const showNarrativeRow = showVacancyInfo
  const showSalaryBlock = showVacancyInfo
  const showRequirementsBlock = showVacancyInfo
  const showDescriptionBlock = showVacancyInfo
  const showDetailsBlock = showVacancyInfo
  const showAdvantagesBlock = showVacancyInfo
  const topRowGridClass = " grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
  const narrativeGridClass = " grid-cols-1 lg:grid-cols-3"
  const mobileTopRowGridClass = " md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
  const mobileNarrativeGridClass = " md:grid-cols-2 lg:grid-cols-3"

  return (
    <>
    <RrhhPortalShell
      breadcrumbLabel={breadcrumbLabel}
      breadcrumbTrail={breadcrumbTrail}
      allowHorizontalOverflow
    >
      {/* Desktop content */}
      <div className="hidden min-w-0 flex-col p-8 lg:flex">
              {loading ? (
                <div
                  className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center"
                  aria-live="polite"
                >
                  <div
                    className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
                    aria-hidden
                  />
                  <p className="font-sans text-sm text-muted-foreground">
                    {tDetail("loadingStates.loading")}
                  </p>
                </div>
              ) : fetchError ? (
                <div
                  className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center"
                  role="alert"
                >
                  <p className="font-sans text-sm text-destructive">
                    {fetchError}
                  </p>
                  <Link
                    href="/portal-rrhh/vacantes"
                    className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden />
                    {tDetail("actions.backToVacancies")}
                  </Link>
                  <button
                    type="button"
                    onClick={fetchVacancy}
                    className="font-sans text-sm text-vo-purple hover:underline"
                  >
                    {t("actions.retry")}
                  </button>
                </div>
              ) : vacancy ? (
                <>
                  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <Link
                      href="/portal-rrhh/vacantes"
                      className="inline-flex w-fit items-center gap-2 font-sans text-sm text-gray-600 transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                      aria-label={tDetail("actions.backToVacanciesAria")}
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden />
                      {tDetail("actions.backToVacancies")}
                    </Link>
                  </div>

                  {isVacancyReadOnly ? (
                    <div className="mb-6">
                      <VacancyReadOnlyBanner reason={vacancyReadOnlyReason ?? "vacancy"} />
                    </div>
                  ) : null}

                  {isVacancyDone && (vacancyCalification != null || vacancyComments != null) ? (
                    <div className="mb-6">
                      <VacancyFinishedSummary
                        calification={vacancyCalification}
                        comments={vacancyComments}
                      />
                    </div>
                  ) : null}

                  <section
                    className="mb-8 rounded-xl border border-border bg-card p-6"
                    aria-label={tDetail("page.vacancyInfoAria")}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
                      <div className="flex min-w-[min(100%,24rem)] max-w-full grow basis-[min(100%,24rem)] items-start gap-4">
                        {companyLogoSrc ? (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-background">
                            <img
                              src={companyLogoSrc}
                              alt={tDetail("page.logoAlt", { company: vacancyCompanyDisplayName })}
                              className="h-full w-full object-contain"
                              loading="lazy"
                            />
                          </div>
                        ) : (
                          <div
                            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px] bg-vo-purple/10"
                            aria-hidden
                          >
                            <Briefcase
                              className="h-7 w-7 text-vo-purple"
                              aria-hidden
                            />
                          </div>
                        )}
                        <div className="flex min-w-0 flex-1 flex-col gap-2">
                          {isEditing ? (
                            <div className="flex flex-col gap-4">
                              <div className="flex flex-col gap-2">
                                <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-title-desktop">
                                  {t("form.fields.name.label")} <span className="text-vo-pink">*</span>
                                </label>
                                <input
                                  id="edit-vacancy-title-desktop"
                                  type="text"
                                  value={editTitle}
                                  onChange={(e) => setEditTitle(e.target.value)}
                                  className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                  aria-invalid={!!editErrors.title}
                                  aria-describedby={editErrors.title ? "edit-title-error-desktop" : undefined}
                                  placeholder={t("form.fields.name.placeholder")}
                                />
                                {editErrors.title && (
                                  <p id="edit-title-error-desktop" className="font-sans text-sm text-vo-pink" role="alert">
                                    {editErrors.title}
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-col gap-2">
                                <label
                                  className="font-sans text-sm font-medium text-foreground"
                                  htmlFor="edit-vacancy-company-desktop"
                                >
                                  {t("form.fields.client.label")}
                                </label>
                                <select
                                  id="edit-vacancy-company-desktop"
                                  value={editCompanyId}
                                  onChange={(e) => setEditCompanyId(e.target.value)}
                                  className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                  aria-label={t("form.fields.client.ariaLabel")}
                                  disabled={loadingCompanies || companySelectOptions.length === 0}
                                >
                                  {companySelectOptions.map((company) => (
                                    <option key={company.id} value={company.id}>
                                      {company.name}
                                    </option>
                                  ))}
                                </select>
                                <p className="font-sans text-xs text-muted-foreground">
                                  {tDetail("actions.companyChangeHint")}
                                </p>
                              </div>
                              <VacancyLocationFields
                                countryCode={editCountryCode}
                                stateCode={editStateCode}
                                onChange={({ countryCode, stateCode }) => {
                                  setEditCountryCode(countryCode)
                                  setEditStateCode(stateCode)
                                }}
                                countrySelectId="edit-vacancy-country-desktop"
                                stateSelectId="edit-vacancy-state-desktop"
                                countryLabel={t("form.fields.country.label")}
                                stateLabel={t("form.fields.state.label")}
                                disabled={savingVacancy}
                              />
                              <VacancyAllowedCountriesFields
                                idPrefix="edit-vacancy-allowed-countries-desktop"
                                value={editAllowedCountries}
                                onChange={(next) => {
                                  setEditAllowedCountries(next)
                                  setEditErrors((prev) => {
                                    const rest = { ...prev }
                                    delete rest.allowedCountries
                                    return rest
                                  })
                                }}
                                error={editErrors.allowedCountries}
                                disabled={savingVacancy}
                              />
                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-type-desktop">
                                    {t("form.fields.vacancyType.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-type-desktop"
                                    value={editVacancyTypeId}
                                    onChange={(e) => {
                                      const nextTypeId = e.target.value
                                      setEditVacancyTypeId(nextTypeId)
                                      setEditErrors((prev) => {
                                        const next = { ...prev }
                                        delete next.vacancyType
                                        return next
                                      })
                                      if (!presentationDueTouchedRef.current && nextTypeId !== "") {
                                        const selected = mergedTypeOptions.find(
                                          (option) => option.id === nextTypeId
                                        )
                                        const slaDays = selected?.presentationSlaDays
                                        if (slaDays != null && slaDays >= 1) {
                                          setEditPresentationDueDate(
                                            presentationDueAtUtcToDateInputValue(
                                              suggestPresentationDueAtUtc(slaDays)
                                            )
                                          )
                                        }
                                      }
                                    }}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.vacancyType.ariaLabel")}
                                    aria-invalid={Boolean(editErrors.vacancyType)}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.vacancyType.placeholder")}</option>
                                    {mergedTypeOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                  {editErrors.vacancyType ? (
                                    <p className="font-sans text-sm text-vo-pink" role="alert">
                                      {editErrors.vacancyType}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-presentation-due-desktop">
                                    {t("form.fields.presentationDueAt.label")}
                                  </label>
                                  <input
                                    id="edit-vacancy-presentation-due-desktop"
                                    type="date"
                                    value={editPresentationDueDate}
                                    onChange={(e) => {
                                      presentationDueTouchedRef.current = true
                                      setEditPresentationDueDate(e.target.value)
                                      setEditErrors((prev) => {
                                        const next = { ...prev }
                                        delete next.presentationDueAt
                                        return next
                                      })
                                    }}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.presentationDueAt.ariaLabel")}
                                    aria-invalid={Boolean(editErrors.presentationDueAt)}
                                    disabled={savingVacancy}
                                  />
                                  <p className="font-sans text-xs text-muted-foreground">
                                    {t("form.fields.presentationDueAt.helper")}
                                  </p>
                                  {editErrors.presentationDueAt ? (
                                    <p className="font-sans text-sm text-vo-pink" role="alert">
                                      {editErrors.presentationDueAt}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-department-desktop">
                                    {t("form.fields.department.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-department-desktop"
                                    value={editVacancyDepartmentId}
                                    onChange={(e) => setEditVacancyDepartmentId(e.target.value)}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.department.ariaLabel")}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.unspecifiedOption")}</option>
                                    {mergedDepartmentOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-modality-desktop">
                                    {t("form.fields.modality.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-modality-desktop"
                                    value={editVacancyModalityId}
                                    onChange={(e) => setEditVacancyModalityId(e.target.value)}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.modality.ariaLabel")}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.unspecifiedOption")}</option>
                                    {mergedModalityOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              {vacancyCatalogsError ? (
                                <p className="font-sans text-sm text-amber-700" role="status">
                                  {vacancyCatalogsError}
                                </p>
                              ) : null}
                            <VacancyDataProtectionLawsField
                              laws={lawFieldOptions}
                              selectedIds={editDataProtectionLawIds}
                              onChange={(ids) => {
                                lawSelectionTouchedRef.current = true
                                setEditDataProtectionLawIds(ids)
                              }}
                              legend={t("form.fields.dataProtectionLaws.label")}
                              helper={t("form.fields.dataProtectionLaws.helper")}
                              placeholder={t("form.fields.dataProtectionLaws.placeholder")}
                              emptyLabel={t("form.fields.dataProtectionLaws.empty")}
                              inactiveLabel={t("form.fields.dataProtectionLaws.inactive")}
                              loadingLabel={t("form.fields.dataProtectionLaws.loading")}
                              loadErrorLabel={t("form.fields.dataProtectionLaws.loadFailed")}
                              loading={loadingLaws}
                              loadError={lawsLoadError}
                              error={editErrors.laws}
                              errorId="edit-vacancy-laws-error-desktop"
                              disabled={savingVacancy}
                            />
                          </div>
                          ) : (
                            <VacancyReadOnlyIdentity
                              title={emptyToDash(vacancy.title)}
                              companyName={vacancyCompanyDisplayName}
                              department={getVacancyDepartmentLabel(vacancy)}
                              modality={getVacancyModalityLabel(vacancy)}
                              vacancyType={getVacancyTypeLabel(vacancy)}
                              presentationDueAtLabel={formatPresentationDueAtLabel(
                                vacancyPresentationDueAtUtc,
                                locale
                              )}
                              isPresentationOverdue={isPresentationDueOverdue(
                                vacancyPresentationDueAtUtc
                              )}
                              countryCode={vacancy.countryCode ?? vacancy.country_code}
                              stateCode={vacancy.stateCode ?? vacancy.state_code}
                              laws={linkedLaws}
                              createdAtLabel={tDetail("headerMeta.created", {
                                date: formatShortDate(vacancy.createdAt, locale),
                              })}
                              statusLabel={statusConfig.label}
                              statusClassName={`${statusConfig.bgClass} ${statusConfig.textClass}`}
                              titleClassName="text-2xl"
                              titleAccessory={renderPublicationSwitch()}
                            />
                          )}
                        </div>
                      </div>
                      <div className="flex max-w-full shrink-0 flex-wrap items-center gap-3">
                        {!isEditing ? (
                          <>
                            {!isVacancyReadOnly || isClosedForAi ? (
                              <RematchButton
                                vacancyId={vacancyId}
                                needsRematch={vacancy.needsRematch}
                                closedReason={aiClosedReason}
                                onSuccess={() => fetchVacancy(true)}
                                onSnackbar={(message, variant = "success") =>
                                  setSnackbar({ open: true, message, variant })
                                }
                              />
                            ) : null}
                            {showFinishProcessButton ? (
                              <button
                                type="button"
                                onClick={() => setFinishProcessModalOpen(true)}
                                className="inline-flex items-center gap-2 rounded-md bg-emerald-600 px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2"
                                aria-label={tDetail("actions.finishProcessAria")}
                              >
                                {tDetail("actions.finishProcess")}
                              </button>
                            ) : null}
                            {!isVacancyReadOnly ? (
                              <button
                                type="button"
                                onClick={handleEditVacancy}
                                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                                aria-label={tDetail("actions.editVacancyAria")}
                              >
                                {tDetail("actions.editVacancy")}
                              </button>
                            ) : null}
                            {vacancyId ? (
                              <ExportXlsxButton
                                endpoint={`/api/recruiter/vacancies/${encodeURIComponent(vacancyId)}/applications/export`}
                                params={{}}
                                notFoundMessage={tExport("vacancyNotFound")}
                              />
                            ) : null}
                            <Link
                              href={entrevistasHref}
                              className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                              aria-label={tDetail("actions.interviewsAria")}
                            >
                              {tDetail("actions.interviews")}
                            </Link>
                            {vacancyId ? (
                              <Link
                                href={pruebasHref}
                                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                                aria-label={tDetail("actions.testsAria")}
                              >
                                {tDetail("actions.tests")}
                              </Link>
                            ) : null}
                            <Link
                              href={resultadosHref}
                              className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                              aria-label={tDetail("actions.resultsAria")}
                            >
                              {tDetail("actions.results")}
                            </Link>
                            <button
                              type="button"
                              onClick={handleCopyVacancy}
                              className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                              aria-label={tDetail("actions.copyAria")}
                            >
                              {tDetail("actions.copy")}
                            </button>
                            {canSharePublicLink && vacancy?.id ? (
                              <CopyPublicVacancyLinkButton
                                vacancy={{
                                  id: String(vacancy.id),
                                  publicSlug: readPublicSlug(vacancy),
                                }}
                                label={tDetail("actions.copyLink")}
                                ariaLabel={tDetail("actions.copyLinkAria")}
                                copiedLabel={tDetail("toasts.linkCopied")}
                                copyFailedLabel={tDetail("toasts.linkCopyFailed")}
                                onCopyResult={handleCopyPublicLinkResult}
                                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                              />
                            ) : null}
                            {canSharePublicLink && vacancyId ? (
                              <PublishVacancyOnLinkedInButton
                                vacancyId={vacancyId}
                                label={tDetail("actions.publishLinkedIn")}
                                ariaLabel={tDetail("actions.publishLinkedInAria")}
                                pendingRepublish={linkedInPendingRepublish}
                                onPendingRepublishChange={setLinkedInPendingRepublish}
                                isPublishing={linkedInPublishing}
                                onPublishingChange={setLinkedInPublishing}
                                onOutcome={handlePublishOnLinkedInOutcome}
                                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              />
                            ) : null}
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={handleRequestPaste}
                              disabled={savingVacancy}
                              className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              aria-label={tForm("actions.pasteAria")}
                            >
                              {tForm("actions.paste")}
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveVacancy}
                              disabled={savingVacancy}
                              className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={tDetail("actions.saveAria")}
                            >
                              {savingVacancy ? (
                                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                              ) : null}
                              {savingVacancy ? tDetail("actions.saving") : tDetail("actions.save")}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                    {saveVacancyError && (
                      <p className="mt-4 font-sans text-sm text-destructive" role="alert">
                        {saveVacancyError}
                      </p>
                    )}
                    {showVacancyInfo && (
                      <div className="mt-6 flex flex-col gap-4 border-t border-border pt-6">
                        {showTopRow && (
                        <div className={`grid items-stretch gap-4${topRowGridClass}`}>
                        {showSalaryBlock && (
                          <VacancySalaryCard
                            isEditing={isEditing}
                            salary={vacancy.salary}
                            editValue={editSalary}
                            onEditChange={setEditSalary}
                          />
                        )}
                        {showRequirementsBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-96 p-5`}>
                            <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
                              <h2 className="flex items-center gap-2.5 font-sans text-sm font-semibold text-foreground">
                                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-vo-purple/15 text-vo-purple">
                                  <CheckSquare className="h-4 w-4" aria-hidden />
                                </span>
                                {tDetail("sections.requirements")}
                              </h2>
                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={handleAddRequirement}
                                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/10 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                                  aria-label={tDetail("actions.addRequirementAria")}
                                >
                                  <Plus className="h-4 w-4" aria-hidden />
                                  {tDetail("actions.addRequirement")}
                                </button>
                              )}
                            </div>
                            {isEditing ? (
                              <div className={`${vacancyInfoCardBodyClass} flex flex-col gap-3`}>
                                <div className="flex flex-col gap-3">
                                  {editRequirements.map((req, index) => (
                                    <div
                                      key={req.id}
                                      className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
                                    >
                                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                                        <div className="flex-1 space-y-1">
                                          <input
                                            type="text"
                                            value={req.requirementName}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "requirementName", e.target.value)
                                            }
                                            placeholder={t("form.fields.requirements.namePlaceholder")}
                                            className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                                            aria-label={`Requerimiento ${index + 1} - Nombre`}
                                            aria-invalid={!!editErrors[`req-name-${req.id}`]}
                                          />
                                          {editErrors[`req-name-${req.id}`] && (
                                            <p className="font-sans text-xs text-vo-pink" role="alert">
                                              {editErrors[`req-name-${req.id}`]}
                                            </p>
                                          )}
                                        </div>
                                        <div className="flex-1 space-y-1">
                                          <input
                                            type="text"
                                            value={req.requirementValue}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "requirementValue", e.target.value)
                                            }
                                            placeholder={t("form.fields.requirements.valuePlaceholder")}
                                            className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                                            aria-label={`Requerimiento ${index + 1} - Valor`}
                                            aria-invalid={!!editErrors[`req-value-${req.id}`]}
                                          />
                                          {editErrors[`req-value-${req.id}`] && (
                                            <p className="font-sans text-xs text-vo-pink" role="alert">
                                              {editErrors[`req-value-${req.id}`]}
                                            </p>
                                          )}
                                        </div>
                                        <div className="flex min-w-[160px] flex-col gap-1 sm:shrink-0">
                                          <div className="flex items-center justify-between">
                                            <label
                                              htmlFor={`edit-scale-desktop-${req.id}`}
                                              className="font-sans text-xs text-muted-foreground"
                                            >
                                              {t("form.fields.requirements.importanceLabel")}
                                            </label>
                                            <span className="font-sans text-xs font-medium text-foreground tabular-nums">
                                              {req.scale}
                                            </span>
                                          </div>
                                          <input
                                            id={`edit-scale-desktop-${req.id}`}
                                            type="range"
                                            min={REQUIREMENT_SCALE_MIN}
                                            max={REQUIREMENT_SCALE_MAX}
                                            value={req.scale}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "scale", e.target.value)
                                            }
                                            className="h-2 w-full cursor-pointer accent-vo-purple"
                                            aria-label={`Requerimiento ${index + 1} - Nivel promedio del 1 al 10`}
                                          />
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveRequirement(req.id)}
                                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus:outline-none focus:ring-2 focus:ring-vo-purple"
                                          aria-label={`Eliminar requerimiento ${index + 1}`}
                                        >
                                          <Trash2 className="h-4 w-4" aria-hidden />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <p className="font-sans text-xs text-muted-foreground">
                                  {t("form.fields.requirements.helper")}
                                </p>
                              </div>
                            ) : (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                {vacancyHasRequirements(vacancy.requirements) ? (
                                  <RequirementsDisplay
                                    value={vacancy.requirements}
                                    attributeWeights={vacancy.weights?.attributes}
                                  />
                                ) : (
                                  <p className="font-sans text-sm italic text-gray-600">
                                    {tDetail("fallbacks.unspecified")}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        </div>
                        )}
                        {showNarrativeRow && (
                        <div className={`grid items-stretch gap-4${narrativeGridClass}`}>
                        {showDescriptionBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-96 p-5`}>
                            <h2 className="mb-3 flex shrink-0 items-center gap-2.5 font-sans text-sm font-semibold text-foreground">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ats-arena/80 text-gray-700">
                                <FileText className="h-4 w-4" aria-hidden />
                              </span>
                              {tDetail("sections.description")}
                            </h2>
                            {isEditing ? (
                              <div className={`${vacancyInfoCardBodyClass} flex flex-col gap-2`}>
                                <textarea
                                  value={editDescription}
                                  onChange={(e) => setEditDescription(e.target.value)}
                                  rows={5}
                                  className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 min-h-[120px]"
                                  aria-label={t("form.fields.description.label")}
                                  aria-invalid={!!editErrors.description}
                                  aria-describedby={editErrors.description ? "edit-description-error-desktop" : undefined}
                                  placeholder={t("form.fields.description.placeholder")}
                                />
                                {editErrors.description && (
                                  <p id="edit-description-error-desktop" className="font-sans text-sm text-vo-pink" role="alert">
                                    {editErrors.description}
                                  </p>
                                )}
                              </div>
                            ) : vacancy.description ? (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                <p className="font-sans text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">
                                  {safeString(vacancy.description)}
                                </p>
                              </div>
                            ) : (
                              <p className="font-sans text-sm italic text-gray-600">
                                {tDetail("fallbacks.unspecified")}
                              </p>
                            )}
                          </div>
                        )}
                        {showDetailsBlock && (
                          <VacancyDetailsCard
                            isEditing={isEditing}
                            details={vacancy.details}
                            editValue={editDetails}
                            onEditChange={setEditDetails}
                          />
                        )}
                        {showAdvantagesBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-96 p-5`}>
                            <h2 className="mb-3 flex shrink-0 items-center gap-2.5 font-sans text-sm font-semibold text-foreground">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-vo-pink/10 text-vo-pink">
                                <Gift className="h-4 w-4" aria-hidden />
                              </span>
                              {tDetail("sections.advantages")}
                            </h2>
                            {isEditing ? (
                              <textarea
                                value={editAdvantages}
                                onChange={(e) => setEditAdvantages(e.target.value)}
                                rows={4}
                                placeholder={t("form.fields.advantages.placeholder")}
                                className="min-h-0 w-full flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={t("form.fields.advantages.label")}
                              />
                            ) : vacancy.advantages ? (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                <VacancyDelimitedText value={vacancy.advantages} variant="list" />
                              </div>
                            ) : (
                              <p className="font-sans text-sm italic text-gray-600">
                                {tDetail("fallbacks.unspecified")}
                              </p>
                            )}
                          </div>
                        )}
                        </div>
                        )}
                      </div>
                    )}
                  </section>

                  <section
                    className="flex flex-col gap-4"
                    aria-label={tMatching("aria.matchedCandidates")}
                  >
                  <AiDisclosureNotice
                    title={tMatching("sectionTitle")}
                    description={tMatching("sectionDescription")}
                  />
                  <div className="grid gap-2 sm:grid-cols-3">
                    {AI_EFFICIENCY_KPI_KEYS.map((item) => (
                      <AiKpiCard
                        key={item.titleKey}
                        label={tMatching(item.titleKey)}
                        value={tMatching(item.valueKey)}
                        helper={tMatching(item.helperKey)}
                      />
                    ))}
                  </div>
                    {isClosedForAi ? <VacancyAiClosedNotice /> : null}
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleSearchSmartRecommendations}
                        disabled={loadingSmart || (isVacancyReadOnly && !isClosedForAi)}
                        aria-disabled={isClosedForAi || undefined}
                        className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 py-2.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/15 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                        aria-label={tMatching("aria.preliminarySearch")}
                        aria-description={aiClosedReason}
                        aria-busy={loadingSmart}
                        aria-pressed={!isManualSearchMode}
                        title={aiActionTitle}
                      >
                        {loadingSmart ? (
                          <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden />
                        ) : (
                          <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
                        )}
                        {loadingSmart
                          ? tMatching("updatingSearch")
                          : tMatching("preliminarySearch")}
                      </button>
                      <button
                        type="button"
                        onClick={handleEnterManualSearch}
                        disabled={loadingManualPool || isVacancyReadOnly}
                        className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 py-2.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/15 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={tMatching("aria.manualSearch")}
                        aria-pressed={isManualSearchMode}
                        title={vacancyReadOnlyTitle}
                      >
                        {loadingManualPool ? (
                          <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden />
                        ) : (
                          <Search className="h-4 w-4 shrink-0" aria-hidden />
                        )}
                        {tMatching("manualSearch")}
                      </button>
                      {displayCandidates.length > 0 && (
                        <button
                          type="button"
                          onClick={handleMatch}
                          disabled={loadingMatch || selectedDocumentIds.length === 0 || (isVacancyReadOnly && !isClosedForAi)}
                          aria-disabled={isClosedForAi || undefined}
                          className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                          aria-label={tMatching("aria.preliminaryAnalysis")}
                          aria-description={aiClosedReason}
                          title={aiActionTitle}
                        >
                          {loadingMatch ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                          ) : (
                            <Scale className="h-4 w-4 shrink-0" aria-hidden />
                          )}
                          {loadingMatch ? tMatching("reanalyzing") : tMatching("preliminaryAnalysis")}
                        </button>
                      )}
                    </div>
                    {matchError && (
                      <p className="font-sans text-sm text-destructive" role="alert">
                        {matchError}
                      </p>
                    )}
                    {smartError && !isManualSearchMode && (
                      <p className="font-sans text-sm text-destructive" role="alert">
                        {smartError} {tMatching("toasts.manualFallbackSuffix")}
                      </p>
                    )}

                    {/* 1. Search container: AI search or manual bank search */}
                    <div className="flex flex-col gap-3">
                      {loadingMatch && matchProgress.cycleKey ? (
                        <VacancyPreliminaryMatchProgress
                          cycleKey={matchProgress.cycleKey}
                          batchIndex={matchProgress.batchIndex}
                          batchTotal={matchProgress.batchTotal}
                          currentName={matchProgress.currentName}
                          isCompleted={matchProgress.isCompleted}
                        />
                      ) : null}
                      <h2 className="flex items-center gap-2 font-sans text-lg font-semibold text-foreground">
                        {isManualSearchMode ? (
                          <Search className="h-5 w-5" aria-hidden />
                        ) : (
                          <Sparkles className="h-5 w-5" aria-hidden />
                        )}
                        {tMatching("searchResults")}
                        {isManualSearchMode
                          ? (manualQuery.trim() !== "" ||
                              displayCandidates.length > 0) && (
                              <span className="font-sans text-sm font-normal text-muted-foreground">
                                ({displayCandidates.length})
                              </span>
                            )
                          : smartCandidates !== null && (
                              <span className="font-sans text-sm font-normal text-muted-foreground">
                                ({displayCandidates.length})
                              </span>
                            )}
                      </h2>
                      <div
                        className="rounded-xl border border-border bg-card p-6"
                        aria-label={tMatching("aria.searchResults")}
                      >
                        {isManualSearchMode ? (
                          <div className="mb-4 w-full max-w-xl border-b border-border pb-4">
                            <div className="relative">
                              <Search
                                className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
                                aria-hidden
                              />
                              <input
                                type="search"
                                value={manualQuery}
                                onChange={(e) => setManualQuery(e.target.value)}
                                placeholder={tMatching("manualSearchPlaceholder")}
                                disabled={isVacancyReadOnly}
                                className="h-10 w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-3.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={tMatching("aria.manualSearchInput")}
                              />
                            </div>
                          </div>
                        ) : null}
                        {isManualSearchMode ? (
                          loadingManualPool &&
                          displayCandidates.length === 0 ? (
                            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                              <Loader2
                                className="h-8 w-8 text-vo-purple motion-safe:animate-spin"
                                aria-hidden
                              />
                              <p className="font-sans text-sm text-muted-foreground">
                                {tMatching("loadingCandidates")}
                              </p>
                            </div>
                          ) : manualSearchError &&
                            displayCandidates.length === 0 ? (
                            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                              <p className="font-sans text-sm text-destructive" role="alert">
                                {manualSearchError}
                              </p>
                              <button
                                type="button"
                                onClick={() => void retryManualSearch()}
                                className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
                              >
                                {tMatching("manualSearchRetry")}
                              </button>
                            </div>
                          ) : displayCandidates.length === 0 ? (
                            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                              <span
                                className="flex h-11 w-11 items-center justify-center rounded-full border border-vo-purple/30 bg-vo-purple/10"
                                aria-hidden
                              >
                                {manualQuery.trim() ? (
                                  <Search className="h-5 w-5 text-vo-purple" />
                                ) : (
                                  <Users className="h-5 w-5 text-vo-purple" />
                                )}
                              </span>
                              <div className="flex max-w-sm flex-col gap-1.5">
                                <p className="font-sans text-sm font-semibold text-foreground">
                                  {manualQuery.trim()
                                    ? tMatching("errors.searchNoResultsTitle")
                                    : tMatching("emptyManualSearchTitle")}
                                </p>
                                <p className="font-sans text-sm text-muted-foreground">
                                  {manualQuery.trim()
                                    ? tMatching("errors.searchNoResults")
                                    : tMatching("emptyManualSearch")}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <>
                              {manualSearchError ? (
                                <div className="mb-4 flex flex-wrap items-center gap-3">
                                  <p className="font-sans text-sm text-destructive" role="alert">
                                    {manualSearchError}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => void retryManualSearch()}
                                    className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
                                  >
                                    {tMatching("manualSearchRetry")}
                                  </button>
                                </div>
                              ) : null}
                              <div className="mb-4 flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  onClick={handleSelectAllCandidates}
                                  disabled={isVacancyReadOnly}
                                  className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                  aria-label={tMatching("aria.selectAll")}
                                >
                                  {tMatching("selectAll")}
                                </button>
                                <button
                                  type="button"
                                  onClick={handleDeselectAllCandidates}
                                  disabled={isVacancyReadOnly}
                                  className="font-sans text-sm text-muted-foreground hover:text-foreground hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                  aria-label={tMatching("aria.deselectAll")}
                                >
                                  {tMatching("deselectAll")}
                                </button>
                                {selectedCount > 0 && (
                                  <span className="font-sans text-sm text-muted-foreground" aria-live="polite">
                                    {tMatching("selectedCount", { count: selectedCount })}
                                  </span>
                                )}
                              </div>
                              <ul className="flex flex-col gap-4" role="list">
                                {displayCandidates.map((match, index) => {
                                  const candidateId = getCandidateId(match, index);
                                  return (
                                    <li key={candidateId}>
                                      <MatchCard
                                        match={match}
                                        candidateId={candidateId}
                                        isSelected={activeSelectedCandidateIds.has(candidateId)}
                                        onToggle={handleToggleCandidate}
                                        showScore={false}
                                        readOnly={isVacancyReadOnly}
                                      />
                                    </li>
                                  );
                                })}
                              </ul>
                            </>
                          )
                        ) : loadingSmart && smartCandidates === null ? (
                          <VacancyAiSearchLoadingState />
                        ) : smartCandidates === null ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                            <Sparkles className="h-12 w-12 text-muted-foreground" aria-hidden />
                            <p className="font-sans text-sm text-muted-foreground">
                              {tMatching("emptySearch")}
                            </p>
                          </div>
                        ) : searchResultsToDisplay.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                            <Users className="h-12 w-12 text-muted-foreground" aria-hidden />
                            <p className="font-sans text-sm text-muted-foreground">
                              {smartCandidates.length === 0
                                ? tMatching("errors.searchNoResults")
                                : tMatching("errors.searchAlreadyInPipeline")}
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="mb-4 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={handleSelectAllCandidates}
                                disabled={isVacancyReadOnly}
                                className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                aria-label={tMatching("aria.selectAll")}
                              >
                                {tMatching("selectAll")}
                              </button>
                              <button
                                type="button"
                                onClick={handleDeselectAllCandidates}
                                disabled={isVacancyReadOnly}
                                className="font-sans text-sm text-muted-foreground hover:text-foreground hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                aria-label={tMatching("aria.deselectAll")}
                              >
                                {tMatching("deselectAll")}
                              </button>
                              {selectedCount > 0 && (
                                <span className="font-sans text-sm text-muted-foreground" aria-live="polite">
                                  {tMatching("selectedCount", { count: selectedCount })}
                                </span>
                              )}
                            </div>
                            <ul className="flex flex-col gap-4" role="list">
                              {searchResultsToDisplay.map((match, index) => {
                                const candidateId = getCandidateId(match, index);
                                return (
                                  <li key={candidateId}>
                                    <MatchCard
                                      match={match}
                                      candidateId={candidateId}
                                      isSelected={activeSelectedCandidateIds.has(candidateId)}
                                      onToggle={handleToggleCandidate}
                                      aiLabel={tMatching("preliminaryMatchBadge")}
                                      readOnly={isVacancyReadOnly}
                                    />
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )}
                      </div>
                    </div>

                    {/* 2. Posibles candidatos (AI match suggestions) */}
                    <div
                      ref={possibleCandidatesSectionDesktopRef}
                      className="flex flex-col gap-3 scroll-mt-4"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <h2 className="flex items-center gap-2 font-sans text-lg font-semibold text-foreground">
                          <Users className="h-5 w-5" aria-hidden />
                          {tMatching("possibleCandidates")}
                          <span className="font-sans text-sm font-normal text-muted-foreground">
                            ({possibleCandidatesToDisplay.length})
                          </span>
                        </h2>
                        <AiDisclosureBadge label={tMatching("preliminaryAnalysisBadge")} />
                        <button
                          type="button"
                          disabled={
                            isVacancyReadOnly ||
                            selectedPossibleCandidateIds.size === 0 ||
                            loadingStartProcess
                          }
                          className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-vo-purple"
                          aria-label={tMatching("includeSelectedHint")}
                          onClick={handleStartProcess}
                        >
                          {loadingStartProcess ? (
                            <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                          ) : (
                            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                          )}
                          {loadingStartProcess ? tMatching("including") : tMatching("includeInProcess")}
                        </button>
                      </div>
                      {startProcessError && (
                        <p className="font-sans text-sm text-destructive" role="alert">
                          {startProcessError}
                        </p>
                      )}
                      <div
                        className="rounded-xl border border-border bg-card p-6"
                        aria-label={tMatching("aria.possibleCandidates")}
                      >
                        {possibleCandidatesToDisplay.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                            <Users className="h-12 w-12 text-muted-foreground" aria-hidden />
                            <p className="font-sans text-sm text-muted-foreground">
                              {tMatching("noSuggestions")}
                            </p>
                          </div>
                        ) : (
                          <ul className="flex flex-col gap-4" role="list">
                            {possibleCandidatesToDisplay.map((match, index) => {
                              const candidateId = getCandidateId(match, index);
                              return (
                                <li key={candidateId}>
                                  <MatchCard
                                    match={match}
                                    candidateId={candidateId}
                                    isSelected={selectedPossibleCandidateIds.has(candidateId)}
                                    onToggle={handleTogglePossibleCandidate}
                                    showVerPerfil
                                    aiLabel={tMatching("aiSuggestionBadge")}
                                    readOnly={isVacancyReadOnly}
                                  />
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </div>

                    {/* 3. Kanban board (applicants) */}
                    <div
                      ref={etapasSectionDesktopRef}
                      className="flex flex-col gap-3 scroll-mt-4"
                    >
                      <KanbanStagesHeading
                        applicantCount={applicants.length}
                        headingClassName="flex items-center gap-2 font-sans text-lg font-semibold text-foreground"
                        iconClassName="h-5 w-5"
                      />
                      <MoveStageErrorBanner error={applicationStatusError} />
                      {kanbanCriteriaFilterBar}
                      <KanbanCriteriaFiltersContext.Provider value={kanbanCriteria}>
                      <div
                        className="rounded-xl border border-border bg-card p-6"
                        aria-label={tMatching("kanbanBoardAria")}
                      >
                        {applicants.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                            <Users className="h-12 w-12 text-muted-foreground" aria-hidden />
                            <p className="font-sans text-sm text-muted-foreground">
                              {tMatching("emptyApplicants")}
                            </p>
                          </div>
                        ) : (
                          <div
                            className="flex gap-4 overflow-x-auto pb-2"
                            role="region"
                            aria-label={tMatching("kanbanStagesAria")}
                          >
                            {candidatesByStage.map(({ stage, candidates: stageCandidates }) => {
                              const dropState = getKanbanDropState(stage);
                              return (
                              <KanbanColumn
                                key={stage}
                                stage={stage}
                                stageMeta={dropState.stageMeta}
                                candidates={stageCandidates}
                                onDrop={handleKanbanStageDrop}
                                onDropBlocked={handleKanbanDropBlocked}
                                onDragEnter={handleKanbanDragEnter}
                                onDragLeave={handleKanbanDragLeave}
                                isOver={dragOverStage === stage}
                                dropAllowed={dropState.dropAllowed}
                                dropBlockCode={dropState.dropBlockCode}
                                isDragActive={dropState.isDragActive}
                                statuses={statuses}
                                candidateStatusOverrides={candidateStatusOverrides}
                                onStatusChange={handleStatusChange}
                                updatingStatusCandidateId={updatingStatusCandidateId}
                                vacancyId={vacancyId}
                                vacancyTitle={vacancy?.title ?? ""}
                                readOnly={isVacancyReadOnly}
                                shortcutStages={dropState.columnShortcutStages}
                                onPipelineDragStart={handleKanbanCardDragStart}
                                onPipelineDragEnd={handleKanbanCardDragEnd}
                                onInterviewFeedbackComplete={handleInterviewFeedbackComplete}
                                onTechnicalSheetDisplayCopySaved={() => {
                                  void fetchVacancy(true)
                                }}
                                interviewsLoadState={vacancyInterviewsLoadState}
                                activeInterviewIdByCandidate={activeInterviewIdByCandidate}
                                onInterviewBoardRefresh={refreshVacancyInterviewBoard}
                                onCandidateRestricted={handleCandidateRestricted}
                                assessmentCompletedByApplication={
                                  assessmentCompletedByApplication
                                }
                                assignmentsReady={assessmentAssignmentsReady}
                                assessmentStageIds={assessmentStageIds}
                              />
                              );
                            })}
                          </div>
                        )}
                      </div>
                      </KanbanCriteriaFiltersContext.Provider>
                    </div>
                  </section>
                </>
              ) : null}
      </div>

      {/* Tablet & Mobile content */}
      <div className="flex min-w-0 flex-col p-4 md:p-6 lg:hidden">
            {loading ? (
              <div
                className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center"
                aria-live="polite"
              >
                <div
                  className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
                  aria-hidden
                />
                <p className="font-sans text-sm text-muted-foreground">
                  {tDetail("loadingStates.loading")}
                </p>
              </div>
            ) : fetchError ? (
              <div
                className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center"
                role="alert"
              >
                <p className="font-sans text-sm text-destructive">
                  {fetchError}
                </p>
                <Link
                  href="/portal-rrhh/vacantes"
                  className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  {tDetail("actions.backToVacancies")}
                </Link>
                <button
                  type="button"
                  onClick={fetchVacancy}
                  className="font-sans text-sm text-vo-purple hover:underline"
                >
                  Reintentar
                </button>
              </div>
            ) : vacancy ? (
              <>
                <div className="mb-4">
                  <Link
                    href="/portal-rrhh/vacantes"
                    className="inline-flex w-fit items-center gap-2 font-sans text-sm text-gray-600 transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                    aria-label={tDetail("actions.backToVacanciesAria")}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden />
                    {tDetail("actions.backToVacancies")}
                  </Link>
                </div>

                {isVacancyReadOnly ? (
                  <div className="mb-4">
                    <VacancyReadOnlyBanner reason={vacancyReadOnlyReason ?? "vacancy"} />
                  </div>
                ) : null}

                <section
                  className="mb-6 rounded-xl border border-border bg-card p-5"
                  aria-label={tDetail("page.vacancyInfoAria")}
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start gap-3">
                      {companyLogoSrc ? (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border bg-background">
                          <img
                            src={companyLogoSrc}
                            alt={tDetail("page.logoAlt", { company: vacancyCompanyDisplayName })}
                            className="h-full w-full object-contain"
                            loading="lazy"
                          />
                        </div>
                      ) : (
                        <div
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-vo-purple/10"
                          aria-hidden
                        >
                          <Briefcase
                            className="h-6 w-6 text-vo-purple"
                            aria-hidden
                          />
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        {isEditing ? (
                          <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-2">
                              <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-title-mobile">
                                {t("form.fields.name.label")} <span className="text-vo-pink">*</span>
                              </label>
                              <input
                                id="edit-vacancy-title-mobile"
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                aria-invalid={!!editErrors.title}
                                aria-describedby={editErrors.title ? "edit-title-error-mobile" : undefined}
                                placeholder={t("form.fields.name.placeholder")}
                              />
                              {editErrors.title && (
                                <p id="edit-title-error-mobile" className="font-sans text-sm text-vo-pink" role="alert">
                                  {editErrors.title}
                                </p>
                              )}
                            </div>
                            <div className="flex flex-col gap-2">
                              <label
                                className="font-sans text-sm font-medium text-foreground"
                                htmlFor="edit-vacancy-company-mobile"
                              >
                                {t("form.fields.client.label")}
                              </label>
                              <select
                                id="edit-vacancy-company-mobile"
                                value={editCompanyId}
                                onChange={(e) => setEditCompanyId(e.target.value)}
                                className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={t("form.fields.client.ariaLabel")}
                                disabled={loadingCompanies || companySelectOptions.length === 0}
                              >
                                {companySelectOptions.map((company) => (
                                  <option key={company.id} value={company.id}>
                                    {company.name}
                                  </option>
                                ))}
                              </select>
                              <p className="font-sans text-xs text-muted-foreground">
                                {tDetail("actions.companyChangeHint")}
                              </p>
                            </div>
                            <VacancyLocationFields
                                countryCode={editCountryCode}
                                stateCode={editStateCode}
                                onChange={({ countryCode, stateCode }) => {
                                  setEditCountryCode(countryCode)
                                  setEditStateCode(stateCode)
                                }}
                                countrySelectId="edit-vacancy-country-mobile"
                                stateSelectId="edit-vacancy-state-mobile"
                                countryLabel={t("form.fields.country.label")}
                                stateLabel={t("form.fields.state.label")}
                                disabled={savingVacancy}
                              />
                              <VacancyAllowedCountriesFields
                                idPrefix="edit-vacancy-allowed-countries-mobile"
                                value={editAllowedCountries}
                                onChange={(next) => {
                                  setEditAllowedCountries(next)
                                  setEditErrors((prev) => {
                                    const rest = { ...prev }
                                    delete rest.allowedCountries
                                    return rest
                                  })
                                }}
                                error={editErrors.allowedCountries}
                                disabled={savingVacancy}
                              />
                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-type-mobile">
                                    {t("form.fields.vacancyType.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-type-mobile"
                                    value={editVacancyTypeId}
                                    onChange={(e) => {
                                      const nextTypeId = e.target.value
                                      setEditVacancyTypeId(nextTypeId)
                                      setEditErrors((prev) => {
                                        const next = { ...prev }
                                        delete next.vacancyType
                                        return next
                                      })
                                      if (!presentationDueTouchedRef.current && nextTypeId !== "") {
                                        const selected = mergedTypeOptions.find(
                                          (option) => option.id === nextTypeId
                                        )
                                        const slaDays = selected?.presentationSlaDays
                                        if (slaDays != null && slaDays >= 1) {
                                          setEditPresentationDueDate(
                                            presentationDueAtUtcToDateInputValue(
                                              suggestPresentationDueAtUtc(slaDays)
                                            )
                                          )
                                        }
                                      }
                                    }}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.vacancyType.ariaLabel")}
                                    aria-invalid={Boolean(editErrors.vacancyType)}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.vacancyType.placeholder")}</option>
                                    {mergedTypeOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                  {editErrors.vacancyType ? (
                                    <p className="font-sans text-sm text-vo-pink" role="alert">
                                      {editErrors.vacancyType}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-presentation-due-mobile">
                                    {t("form.fields.presentationDueAt.label")}
                                  </label>
                                  <input
                                    id="edit-vacancy-presentation-due-mobile"
                                    type="date"
                                    value={editPresentationDueDate}
                                    onChange={(e) => {
                                      presentationDueTouchedRef.current = true
                                      setEditPresentationDueDate(e.target.value)
                                      setEditErrors((prev) => {
                                        const next = { ...prev }
                                        delete next.presentationDueAt
                                        return next
                                      })
                                    }}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.presentationDueAt.ariaLabel")}
                                    aria-invalid={Boolean(editErrors.presentationDueAt)}
                                    disabled={savingVacancy}
                                  />
                                  <p className="font-sans text-xs text-muted-foreground">
                                    {t("form.fields.presentationDueAt.helper")}
                                  </p>
                                  {editErrors.presentationDueAt ? (
                                    <p className="font-sans text-sm text-vo-pink" role="alert">
                                      {editErrors.presentationDueAt}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-department-mobile">
                                    {t("form.fields.department.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-department-mobile"
                                    value={editVacancyDepartmentId}
                                    onChange={(e) => setEditVacancyDepartmentId(e.target.value)}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.department.ariaLabel")}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.unspecifiedOption")}</option>
                                    {mergedDepartmentOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex flex-col gap-2">
                                  <label className="font-sans text-sm font-medium text-foreground" htmlFor="edit-vacancy-modality-mobile">
                                    {t("form.fields.modality.label")}
                                  </label>
                                  <select
                                    id="edit-vacancy-modality-mobile"
                                    value={editVacancyModalityId}
                                    onChange={(e) => setEditVacancyModalityId(e.target.value)}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={t("form.fields.modality.ariaLabel")}
                                    disabled={loadingVacancyCatalogs}
                                  >
                                    <option value="">{t("form.fields.unspecifiedOption")}</option>
                                    {mergedModalityOptions.map((option) => (
                                      <option key={option.id} value={option.id}>
                                        {option.displayName}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                            {vacancyCatalogsError ? (
                              <p className="font-sans text-sm text-amber-700" role="status">
                                {vacancyCatalogsError}
                              </p>
                            ) : null}
                            <VacancyDataProtectionLawsField
                              laws={lawFieldOptions}
                              selectedIds={editDataProtectionLawIds}
                              onChange={(ids) => {
                                lawSelectionTouchedRef.current = true
                                setEditDataProtectionLawIds(ids)
                              }}
                              legend={t("form.fields.dataProtectionLaws.label")}
                              helper={t("form.fields.dataProtectionLaws.helper")}
                              placeholder={t("form.fields.dataProtectionLaws.placeholder")}
                              emptyLabel={t("form.fields.dataProtectionLaws.empty")}
                              inactiveLabel={t("form.fields.dataProtectionLaws.inactive")}
                              loadingLabel={t("form.fields.dataProtectionLaws.loading")}
                              loadErrorLabel={t("form.fields.dataProtectionLaws.loadFailed")}
                              loading={loadingLaws}
                              loadError={lawsLoadError}
                              error={editErrors.laws}
                              errorId="edit-vacancy-laws-error-mobile"
                              disabled={savingVacancy}
                            />
                          </div>
                        ) : (
                          <VacancyReadOnlyIdentity
                            title={emptyToDash(vacancy.title)}
                            companyName={vacancyCompanyDisplayName}
                            department={getVacancyDepartmentLabel(vacancy)}
                            modality={getVacancyModalityLabel(vacancy)}
                            vacancyType={getVacancyTypeLabel(vacancy)}
                            presentationDueAtLabel={formatPresentationDueAtLabel(
                              vacancyPresentationDueAtUtc,
                              locale
                            )}
                            isPresentationOverdue={isPresentationDueOverdue(
                              vacancyPresentationDueAtUtc
                            )}
                            countryCode={vacancy.countryCode ?? vacancy.country_code}
                            stateCode={vacancy.stateCode ?? vacancy.state_code}
                            laws={linkedLaws}
                            createdAtLabel={tDetail("headerMeta.created", {
                              date: formatShortDate(vacancy.createdAt, locale),
                            })}
                            statusLabel={statusConfig.label}
                            statusClassName={`${statusConfig.bgClass} ${statusConfig.textClass}`}
                            titleClassName="text-xl"
                            titleAccessory={renderPublicationSwitch()}
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {!isEditing ? (
                        <>
                          {!isVacancyReadOnly ? (
                          <button
                            type="button"
                            onClick={handleEditVacancy}
                            className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                            aria-label={tDetail("actions.editVacancyAria")}
                          >
                            {tDetail("actions.editVacancy")}
                          </button>
                          ) : null}
                          <Link
                            href={entrevistasHref}
                            className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                            aria-label={tDetail("actions.interviewsAria")}
                          >
                            {tDetail("actions.interviews")}
                          </Link>
                          {vacancyId ? (
                            <Link
                              href={pruebasHref}
                              className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                              aria-label={tDetail("actions.testsAria")}
                            >
                              {tDetail("actions.tests")}
                            </Link>
                          ) : null}
                          <Link
                            href={resultadosHref}
                            className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                            aria-label={tDetail("actions.resultsAria")}
                          >
                            {tDetail("actions.results")}
                          </Link>
                          <button
                            type="button"
                            onClick={handleCopyVacancy}
                            className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                            aria-label={tDetail("actions.copyAria")}
                          >
                            {tDetail("actions.copy")}
                          </button>
                          {canSharePublicLink && vacancy?.id ? (
                            <CopyPublicVacancyLinkButton
                              vacancy={{
                                id: String(vacancy.id),
                                publicSlug: readPublicSlug(vacancy),
                              }}
                              label={tDetail("actions.copyLink")}
                              ariaLabel={tDetail("actions.copyLinkAria")}
                              copiedLabel={tDetail("toasts.linkCopied")}
                              copyFailedLabel={tDetail("toasts.linkCopyFailed")}
                              onCopyResult={handleCopyPublicLinkResult}
                              className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                            />
                          ) : null}
                          {canSharePublicLink && vacancyId ? (
                            <PublishVacancyOnLinkedInButton
                              vacancyId={vacancyId}
                              label={tDetail("actions.publishLinkedIn")}
                              ariaLabel={tDetail("actions.publishLinkedInAria")}
                              pendingRepublish={linkedInPendingRepublish}
                              onPendingRepublishChange={setLinkedInPendingRepublish}
                              isPublishing={linkedInPublishing}
                              onPublishingChange={setLinkedInPublishing}
                              onOutcome={handlePublishOnLinkedInOutcome}
                              className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          ) : null}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={handleRequestPaste}
                            disabled={savingVacancy}
                            className="inline-flex w-fit items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={tForm("actions.pasteAria")}
                          >
                            {tForm("actions.paste")}
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveVacancy}
                            disabled={savingVacancy}
                            className="inline-flex w-fit items-center gap-2 rounded-md bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={tDetail("actions.saveAria")}
                          >
                            {savingVacancy ? (
                              <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                            ) : null}
                            {savingVacancy ? tDetail("actions.saving") : tDetail("actions.save")}
                          </button>
                        </>
                      )}
                    </div>
                    {saveVacancyError && (
                      <p className="font-sans text-sm text-destructive" role="alert">
                        {saveVacancyError}
                      </p>
                    )}
                    {showVacancyInfo && (
                      <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
                        {showTopRow && (
                        <div className={`grid items-stretch gap-3${mobileTopRowGridClass}`}>
                        {showSalaryBlock && (
                          <VacancySalaryCard
                            isEditing={isEditing}
                            salary={vacancy.salary}
                            editValue={editSalary}
                            onEditChange={setEditSalary}
                            compact
                          />
                        )}
                        {showRequirementsBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-80 p-4`}>
                            <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-3">
                              <h2 className="flex items-center gap-2 font-sans text-sm font-semibold text-foreground">
                                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-vo-purple/15 text-vo-purple">
                                  <CheckSquare className="h-3.5 w-3.5" aria-hidden />
                                </span>
                                {tDetail("sections.requirements")}
                              </h2>
                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={handleAddRequirement}
                                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/10 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                                  aria-label={tDetail("actions.addRequirementAria")}
                                >
                                  <Plus className="h-4 w-4" aria-hidden />
                                  {tDetail("actions.addRequirement")}
                                </button>
                              )}
                            </div>
                            {isEditing ? (
                              <div className={`${vacancyInfoCardBodyClass} flex flex-col gap-3`}>
                                <div className="flex flex-col gap-3">
                                  {editRequirements.map((req, index) => (
                                    <div
                                      key={req.id}
                                      className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
                                    >
                                      <div className="flex flex-col gap-2">
                                        <div className="space-y-1">
                                          <input
                                            type="text"
                                            value={req.requirementName}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "requirementName", e.target.value)
                                            }
                                            placeholder={t("form.fields.requirements.namePlaceholder")}
                                            className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                                            aria-label={`Requerimiento ${index + 1} - Nombre`}
                                            aria-invalid={!!editErrors[`req-name-${req.id}`]}
                                          />
                                          {editErrors[`req-name-${req.id}`] && (
                                            <p className="font-sans text-xs text-vo-pink" role="alert">
                                              {editErrors[`req-name-${req.id}`]}
                                            </p>
                                          )}
                                        </div>
                                        <div className="space-y-1">
                                          <input
                                            type="text"
                                            value={req.requirementValue}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "requirementValue", e.target.value)
                                            }
                                            placeholder={t("form.fields.requirements.valuePlaceholder")}
                                            className="h-9 w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent"
                                            aria-label={`Requerimiento ${index + 1} - Valor`}
                                            aria-invalid={!!editErrors[`req-value-${req.id}`]}
                                          />
                                          {editErrors[`req-value-${req.id}`] && (
                                            <p className="font-sans text-xs text-vo-pink" role="alert">
                                              {editErrors[`req-value-${req.id}`]}
                                            </p>
                                          )}
                                        </div>
                                        <div className="flex flex-col gap-1">
                                          <div className="flex items-center justify-between">
                                            <label
                                              htmlFor={`edit-scale-mobile-${req.id}`}
                                              className="font-sans text-xs text-muted-foreground"
                                            >
                                              {t("form.fields.requirements.importanceLabel")}
                                            </label>
                                            <span className="font-sans text-xs font-medium text-foreground tabular-nums">
                                              {req.scale}
                                            </span>
                                          </div>
                                          <input
                                            id={`edit-scale-mobile-${req.id}`}
                                            type="range"
                                            min={REQUIREMENT_SCALE_MIN}
                                            max={REQUIREMENT_SCALE_MAX}
                                            value={req.scale}
                                            onChange={(e) =>
                                              handleUpdateRequirement(req.id, "scale", e.target.value)
                                            }
                                            className="h-2 w-full cursor-pointer accent-vo-purple"
                                            aria-label={`Requerimiento ${index + 1} - Nivel promedio del 1 al 10`}
                                          />
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveRequirement(req.id)}
                                          className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-background px-3 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                                          aria-label={`Eliminar requerimiento ${index + 1}`}
                                        >
                                          <Trash2 className="h-4 w-4" aria-hidden />
                                          Eliminar
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                <p className="font-sans text-xs text-muted-foreground">
                                  {t("form.fields.requirements.helper")}
                                </p>
                              </div>
                            ) : (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                {vacancyHasRequirements(vacancy.requirements) ? (
                                  <RequirementsDisplay
                                    value={vacancy.requirements}
                                    attributeWeights={vacancy.weights?.attributes}
                                  />
                                ) : (
                                  <p className="font-sans text-sm italic text-gray-600">
                                    {tDetail("fallbacks.unspecified")}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        </div>
                        )}
                        {showNarrativeRow && (
                        <div className={`grid items-stretch gap-3${mobileNarrativeGridClass}`}>
                        {showDescriptionBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-80 p-4`}>
                            <h2 className="mb-2 flex shrink-0 items-center gap-2 font-sans text-sm font-semibold text-foreground">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-ats-arena/80 text-gray-700">
                                <FileText className="h-3.5 w-3.5" aria-hidden />
                              </span>
                              {tDetail("sections.description")}
                            </h2>
                            {isEditing ? (
                              <div className={`${vacancyInfoCardBodyClass} flex flex-col gap-2`}>
                                <textarea
                                  value={editDescription}
                                  onChange={(e) => setEditDescription(e.target.value)}
                                  rows={5}
                                  className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50 min-h-[120px]"
                                  aria-label={t("form.fields.description.label")}
                                  aria-invalid={!!editErrors.description}
                                  aria-describedby={editErrors.description ? "edit-description-error-mobile" : undefined}
                                  placeholder={t("form.fields.description.placeholder")}
                                />
                                {editErrors.description && (
                                  <p id="edit-description-error-mobile" className="font-sans text-sm text-vo-pink" role="alert">
                                    {editErrors.description}
                                  </p>
                                )}
                              </div>
                            ) : vacancy.description ? (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                <p className="font-sans text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">
                                  {safeString(vacancy.description)}
                                </p>
                              </div>
                            ) : (
                              <p className="font-sans text-sm italic text-gray-600">
                                {tDetail("fallbacks.unspecified")}
                              </p>
                            )}
                          </div>
                        )}
                        {showDetailsBlock && (
                          <VacancyDetailsCard
                            isEditing={isEditing}
                            details={vacancy.details}
                            editValue={editDetails}
                            onEditChange={setEditDetails}
                            compact
                          />
                        )}
                        {showAdvantagesBlock && (
                          <div className={`${vacancyInfoCardClass} max-h-80 p-4`}>
                            <h2 className="mb-2 flex shrink-0 items-center gap-2 font-sans text-sm font-semibold text-foreground">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-vo-pink/10 text-vo-pink">
                                <Gift className="h-3.5 w-3.5" aria-hidden />
                              </span>
                              {tDetail("sections.advantages")}
                            </h2>
                            {isEditing ? (
                              <textarea
                                value={editAdvantages}
                                onChange={(e) => setEditAdvantages(e.target.value)}
                                rows={4}
                                placeholder={t("form.fields.advantages.placeholder")}
                                className="min-h-0 w-full flex-1 resize-y rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:border-transparent disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={t("form.fields.advantages.label")}
                              />
                            ) : vacancy.advantages ? (
                              <div className={vacancyInfoCardBodyClass} tabIndex={0}>
                                <VacancyDelimitedText value={vacancy.advantages} variant="list" />
                              </div>
                            ) : (
                              <p className="font-sans text-sm italic text-gray-600">
                                {tDetail("fallbacks.unspecified")}
                              </p>
                            )}
                          </div>
                        )}
                        </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                <section
                  className="flex flex-col gap-4"
                  aria-label="Candidatos con emparejamiento"
                >
                  <AiDisclosureNotice
                    title={tMatching("sectionTitle")}
                    description={tMatching("sectionDescription")}
                  />
                  <div className="grid gap-2 sm:grid-cols-3">
                    {AI_EFFICIENCY_KPI_KEYS.map((item) => (
                      <AiKpiCard
                        key={item.titleKey}
                        label={tMatching(item.titleKey)}
                        value={tMatching(item.valueKey)}
                        helper={tMatching(item.helperKey)}
                      />
                    ))}
                  </div>
                  {isClosedForAi ? <VacancyAiClosedNotice /> : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSearchSmartRecommendations}
                      disabled={loadingSmart || (isVacancyReadOnly && !isClosedForAi)}
                        aria-disabled={isClosedForAi || undefined}
                      className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 py-2.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/15 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                      aria-label={tMatching("aria.preliminarySearch")}
                        aria-description={aiClosedReason}
                      aria-busy={loadingSmart}
                      aria-pressed={!isManualSearchMode}
                      title={aiActionTitle}
                    >
                      {loadingSmart ? (
                        <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden />
                      ) : (
                        <Sparkles className="h-4 w-4 shrink-0" aria-hidden />
                      )}
                      {loadingSmart
                        ? tMatching("updatingSearch")
                        : tMatching("preliminarySearch")}
                    </button>
                    <button
                      type="button"
                      onClick={handleEnterManualSearch}
                      disabled={loadingManualPool || isVacancyReadOnly}
                      className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple/50 bg-vo-purple/10 px-4 py-2.5 font-sans text-sm font-medium text-vo-purple transition-colors hover:bg-vo-purple/15 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      aria-label={tMatching("aria.manualSearch")}
                      aria-pressed={isManualSearchMode}
                      title={vacancyReadOnlyTitle}
                    >
                      {loadingManualPool ? (
                        <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden />
                      ) : (
                        <Search className="h-4 w-4 shrink-0" aria-hidden />
                      )}
                      {tMatching("manualSearch")}
                    </button>
                    {displayCandidates.length > 0 && (
                      <button
                        type="button"
                        onClick={handleMatch}
                        disabled={
                          (isVacancyReadOnly && !isClosedForAi) ||
                          loadingMatch ||
                          selectedDocumentIds.length === 0
                        }
                        aria-disabled={isClosedForAi || undefined}
                        className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                        aria-label={tMatching("aria.preliminaryAnalysis")}
                          aria-description={aiClosedReason}
                        title={aiActionTitle}
                      >
                        {loadingMatch ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                        ) : (
                          <Scale className="h-4 w-4 shrink-0" aria-hidden />
                        )}
                        {loadingMatch ? tMatching("reanalyzing") : tMatching("preliminaryAnalysis")}
                      </button>
                    )}
                  </div>
                  {matchError && (
                    <p className="font-sans text-sm text-destructive" role="alert">
                      {matchError}
                    </p>
                  )}
                  {smartError && !isManualSearchMode && (
                    <p className="font-sans text-sm text-destructive" role="alert">
                      {smartError} {tMatching("toasts.manualFallbackSuffix")}
                    </p>
                  )}

                  {/* 1. Search container: AI search or manual bank search */}
                  <div className="flex flex-col gap-3">
                    {loadingMatch && matchProgress.cycleKey ? (
                      <VacancyPreliminaryMatchProgress
                        cycleKey={matchProgress.cycleKey}
                        batchIndex={matchProgress.batchIndex}
                        batchTotal={matchProgress.batchTotal}
                        currentName={matchProgress.currentName}
                        isCompleted={matchProgress.isCompleted}
                      />
                    ) : null}
                    <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-foreground">
                      {isManualSearchMode ? (
                        <Search className="h-4 w-4" aria-hidden />
                      ) : (
                        <Sparkles className="h-4 w-4" aria-hidden />
                      )}
                      {tMatching("searchResults")}
                      {isManualSearchMode
                        ? (manualQuery.trim() !== "" ||
                            displayCandidates.length > 0) && (
                            <span className="font-sans text-sm font-normal text-muted-foreground">
                              ({displayCandidates.length})
                            </span>
                          )
                        : smartCandidates !== null && (
                            <span className="font-sans text-sm font-normal text-muted-foreground">
                              ({displayCandidates.length})
                            </span>
                          )}
                    </h2>
                    <div
                      className="rounded-xl border border-border bg-card p-5"
                      aria-label={tMatching("aria.searchResults")}
                    >
                      {isManualSearchMode ? (
                        <div className="mb-4 w-full border-b border-border pb-4">
                          <div className="relative">
                            <Search
                              className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
                              aria-hidden
                            />
                            <input
                              type="search"
                              value={manualQuery}
                              onChange={(e) => setManualQuery(e.target.value)}
                              placeholder={tMatching("manualSearchPlaceholder")}
                              disabled={isVacancyReadOnly}
                              className="h-10 w-full rounded-lg border border-border bg-background py-2.5 pl-10 pr-3.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              aria-label={tMatching("aria.manualSearchInput")}
                            />
                          </div>
                        </div>
                      ) : null}
                      {isManualSearchMode ? (
                        loadingManualPool &&
                        displayCandidates.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                            <Loader2
                              className="h-8 w-8 text-vo-purple motion-safe:animate-spin"
                              aria-hidden
                            />
                            <p className="font-sans text-sm text-muted-foreground">
                              {tMatching("loadingCandidates")}
                            </p>
                          </div>
                        ) : manualSearchError &&
                          displayCandidates.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                            <p className="font-sans text-sm text-destructive" role="alert">
                              {manualSearchError}
                            </p>
                            <button
                              type="button"
                              onClick={() => void retryManualSearch()}
                              className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
                            >
                              {tMatching("manualSearchRetry")}
                            </button>
                          </div>
                        ) : displayCandidates.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                            <span
                              className="flex h-11 w-11 items-center justify-center rounded-full border border-vo-purple/30 bg-vo-purple/10"
                              aria-hidden
                            >
                              {manualQuery.trim() ? (
                                <Search className="h-5 w-5 text-vo-purple" />
                              ) : (
                                <Users className="h-5 w-5 text-vo-purple" />
                              )}
                            </span>
                            <div className="flex max-w-sm flex-col gap-1.5">
                              <p className="font-sans text-sm font-semibold text-foreground">
                                {manualQuery.trim()
                                  ? tMatching("errors.searchNoResultsTitle")
                                  : tMatching("emptyManualSearchTitle")}
                              </p>
                              <p className="font-sans text-sm text-muted-foreground">
                                {manualQuery.trim()
                                  ? tMatching("errors.searchNoResults")
                                  : tMatching("emptyManualSearch")}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <>
                            {manualSearchError ? (
                              <div className="mb-4 flex flex-wrap items-center gap-3">
                                <p className="font-sans text-sm text-destructive" role="alert">
                                  {manualSearchError}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => void retryManualSearch()}
                                  className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
                                >
                                  {tMatching("manualSearchRetry")}
                                </button>
                              </div>
                            ) : null}
                            <div className="mb-4 flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={handleSelectAllCandidates}
                                disabled={isVacancyReadOnly}
                                className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                aria-label={tMatching("aria.selectAll")}
                              >
                                {tMatching("selectAll")}
                              </button>
                              <button
                                type="button"
                                onClick={handleDeselectAllCandidates}
                                disabled={isVacancyReadOnly}
                                className="font-sans text-sm text-muted-foreground hover:text-foreground hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                                aria-label={tMatching("aria.deselectAll")}
                              >
                                {tMatching("deselectAll")}
                              </button>
                              {selectedCount > 0 && (
                                <span className="font-sans text-sm text-muted-foreground" aria-live="polite">
                                  {tMatching("selectedCount", { count: selectedCount })}
                                </span>
                              )}
                            </div>
                            <ul className="flex flex-col gap-4" role="list">
                              {displayCandidates.map((match, index) => {
                                const candidateId = getCandidateId(match, index);
                                return (
                                  <li key={candidateId}>
                                    <MatchCard
                                      match={match}
                                      candidateId={candidateId}
                                      isSelected={activeSelectedCandidateIds.has(candidateId)}
                                      onToggle={handleToggleCandidate}
                                      showScore={false}
                                      readOnly={isVacancyReadOnly}
                                    />
                                  </li>
                                );
                              })}
                            </ul>
                          </>
                        )
                      ) : loadingSmart && smartCandidates === null ? (
                        <VacancyAiSearchLoadingState compact />
                      ) : smartCandidates === null ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                          <Sparkles className="h-10 w-10 text-muted-foreground" aria-hidden />
                          <p className="font-sans text-sm text-muted-foreground">
                            {tMatching("emptySearch")}
                          </p>
                        </div>
                      ) : searchResultsToDisplay.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                          <Users className="h-10 w-10 text-muted-foreground" aria-hidden />
                          <p className="font-sans text-sm text-muted-foreground">
                            {smartCandidates.length === 0
                              ? tMatching("errors.searchNoResults")
                              : tMatching("errors.searchAlreadyInPipeline")}
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="mb-4 flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={handleSelectAllCandidates}
                              disabled={isVacancyReadOnly}
                              className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                              aria-label={tMatching("aria.selectAll")}
                            >
                              {tMatching("selectAll")}
                            </button>
                            <button
                              type="button"
                              onClick={handleDeselectAllCandidates}
                              disabled={isVacancyReadOnly}
                              className="font-sans text-sm text-muted-foreground hover:text-foreground hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
                              aria-label={tMatching("aria.deselectAll")}
                            >
                              {tMatching("deselectAll")}
                            </button>
                            {selectedCount > 0 && (
                              <span className="font-sans text-sm text-muted-foreground" aria-live="polite">
                                {tMatching("selectedCount", { count: selectedCount })}
                              </span>
                            )}
                          </div>
                          <ul className="flex flex-col gap-4" role="list">
                            {searchResultsToDisplay.map((match, index) => {
                              const candidateId = getCandidateId(match, index);
                              return (
                                <li key={candidateId}>
                                  <MatchCard
                                    match={match}
                                    candidateId={candidateId}
                                    isSelected={activeSelectedCandidateIds.has(candidateId)}
                                    onToggle={handleToggleCandidate}
                                    aiLabel={tMatching("preliminaryMatchBadge")}
                                    readOnly={isVacancyReadOnly}
                                  />
                                </li>
                              );
                            })}
                          </ul>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 2. Posibles candidatos (AI match suggestions) */}
                  <div
                    ref={possibleCandidatesSectionMobileRef}
                    className="flex flex-col gap-3 scroll-mt-4"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <h2 className="flex items-center gap-2 font-sans text-base font-semibold text-foreground">
                        <Users className="h-4 w-4" aria-hidden />
                        {tMatching("possibleCandidates")}
                        <span className="font-sans text-sm font-normal text-muted-foreground">
                          ({possibleCandidatesToDisplay.length})
                        </span>
                      </h2>
                      <AiDisclosureBadge label={tMatching("preliminaryAnalysisBadge")} />
                      <button
                        type="button"
                        disabled={
                          isVacancyReadOnly ||
                          selectedPossibleCandidateIds.size === 0 ||
                          loadingStartProcess
                        }
                        className="inline-flex w-fit items-center gap-2 rounded-md border border-vo-purple bg-vo-purple px-4 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-vo-purple"
                        aria-label={tMatching("includeSelectedHint")}
                        onClick={handleStartProcess}
                      >
                        {loadingStartProcess ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                        ) : (
                          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                        )}
                        {loadingStartProcess ? tMatching("starting") : tMatching("startProcess")}
                      </button>
                    </div>
                    {startProcessError && (
                      <p className="font-sans text-sm text-destructive" role="alert">
                        {startProcessError}
                      </p>
                    )}
                    <div
                      className="rounded-xl border border-border bg-card p-5"
                      aria-label={tMatching("aria.possibleCandidates")}
                    >
                      {possibleCandidatesToDisplay.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                          <Users className="h-10 w-10 text-muted-foreground" aria-hidden />
                          <p className="font-sans text-sm text-muted-foreground">
                            {tMatching("noSuggestions")}
                          </p>
                        </div>
                      ) : (
                        <ul className="flex flex-col gap-4" role="list">
                          {possibleCandidatesToDisplay.map((match, index) => {
                            const candidateId = getCandidateId(match, index);
                            return (
                              <li key={candidateId}>
                                <MatchCard
                                  match={match}
                                  candidateId={candidateId}
                                  isSelected={selectedPossibleCandidateIds.has(candidateId)}
                                  onToggle={handleTogglePossibleCandidate}
                                  showVerPerfil
                                  aiLabel="Sugerencia IA"
                                  readOnly={isVacancyReadOnly}
                                />
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* 3. Kanban board (applicants) */}
                  <div
                    ref={etapasSectionMobileRef}
                    className="flex flex-col gap-3 scroll-mt-4"
                  >
                    <KanbanStagesHeading
                      applicantCount={applicants.length}
                      headingClassName="flex items-center gap-2 font-sans text-base font-semibold text-foreground"
                      iconClassName="h-4 w-4"
                    />
                    <MoveStageErrorBanner error={applicationStatusError} />
                    {kanbanCriteriaFilterBar}
                    <KanbanCriteriaFiltersContext.Provider value={kanbanCriteria}>
                    <div
                      className="rounded-xl border border-border bg-card p-5"
                      aria-label={tMatching("kanbanBoardAria")}
                    >
                      {applicants.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                          <Users className="h-10 w-10 text-muted-foreground" aria-hidden />
                          <p className="font-sans text-sm text-muted-foreground">
                            {tMatching("emptyApplicants")}
                          </p>
                        </div>
                      ) : (
                        <div
                          className="flex gap-3 overflow-x-auto pb-2"
                          role="region"
                          aria-label={tMatching("kanbanStagesAria")}
                        >
                          {candidatesByStage.map(({ stage, candidates: stageCandidates }) => {
                            const dropState = getKanbanDropState(stage);
                            return (
                            <KanbanColumn
                              key={stage}
                              stage={stage}
                              stageMeta={dropState.stageMeta}
                              candidates={stageCandidates}
                              onDrop={handleKanbanStageDrop}
                              onDropBlocked={handleKanbanDropBlocked}
                              onDragEnter={handleKanbanDragEnter}
                              onDragLeave={handleKanbanDragLeave}
                              isOver={dragOverStage === stage}
                              dropAllowed={dropState.dropAllowed}
                              dropBlockCode={dropState.dropBlockCode}
                              isDragActive={dropState.isDragActive}
                              statuses={statuses}
                              candidateStatusOverrides={candidateStatusOverrides}
                              onStatusChange={handleStatusChange}
                              updatingStatusCandidateId={updatingStatusCandidateId}
                              vacancyId={vacancyId}
                              vacancyTitle={vacancy?.title ?? ""}
                              readOnly={isVacancyReadOnly}
                              shortcutStages={dropState.columnShortcutStages}
                              onPipelineDragStart={handleKanbanCardDragStart}
                              onPipelineDragEnd={handleKanbanCardDragEnd}
                              onInterviewFeedbackComplete={handleInterviewFeedbackComplete}
                              onTechnicalSheetDisplayCopySaved={() => {
                                void fetchVacancy(true)
                              }}
                              interviewsLoadState={vacancyInterviewsLoadState}
                              activeInterviewIdByCandidate={activeInterviewIdByCandidate}
                              onInterviewBoardRefresh={refreshVacancyInterviewBoard}
                                onCandidateRestricted={handleCandidateRestricted}
                              assessmentCompletedByApplication={
                                assessmentCompletedByApplication
                              }
                              assignmentsReady={assessmentAssignmentsReady}
                              assessmentStageIds={assessmentStageIds}
                            />
                            );
                          })}
                        </div>
                      )}
                    </div>
                    </KanbanCriteriaFiltersContext.Provider>
                  </div>
                </section>
              </>
            ) : null}
      </div>
    </RrhhPortalShell>

      <Snackbar
        open={snackbar.open}
        onClose={handleCloseSnackbar}
        variant={snackbar.variant}
        message={snackbar.message}
      />

      <FinishVacancyProcessModal
        isOpen={finishProcessModalOpen}
        onClose={() => setFinishProcessModalOpen(false)}
        onConfirm={handleFinishProcess}
        loading={finishingProcess}
      />

      <VacancyPasteConfirmModal
        isOpen={pasteConfirmOpen}
        onClose={handleCancelPaste}
        onConfirm={handleConfirmPaste}
      />

      {assessmentPrompt ? (
        <AssessmentStageSendDialog
          prompt={assessmentPrompt}
          onClose={() => setAssessmentPrompt(null)}
          vacancyId={vacancyId}
          candidateProfileId={assessmentPromptProfileId}
          targetStageId={assessmentPromptStageId}
        />
      ) : null}

      {pendingStageMove ? (
        <DeleteConfirmModal
          isOpen
          onClose={handleCancelPendingStageMove}
          onConfirm={handleConfirmPendingStageMove}
          loading={loadingMoveStage}
          intent="primary"
          title={tMatching("kanban.confirmStageMoveTitle")}
          message={tMatching("kanban.confirmStageMoveMessage", {
            name: pendingStageMove.displayName,
            fromStage: pendingStageMove.fromStage,
            toStage: pendingStageMove.newStage,
          })}
          confirmText={tMatching("kanban.confirmStageMoveConfirm")}
        />
      ) : null}
    </>
  );
}

export default function VacanteDetalleRoute() {
  return (
    <Suspense fallback={null}>
      <VacanteDetallePage />
    </Suspense>
  );
}
