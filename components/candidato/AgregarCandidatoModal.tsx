"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CheckCircle2,
  Files,
  Loader2,
  Sparkles,
  XCircle,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import SingleFileUploadZone from "@/components/candidato/SingleFileUploadZone";
import DocumentsUploadZone from "@/components/candidato/DocumentsUploadZone";
import DocumentPrevalidationPanel from "@/components/candidato/document-prevalidation-panel";
import {
  AiDisclosureBadge,
  AiDisclosurePillProgress,
  AiKpiCard,
} from "@/components/rrhh/AiDisclosure";
import {
  listIdentityDocumentTypes,
  type IdentityDocumentTypeOptionDto,
} from "@/lib/api/identity-document-types";
import { apiClient } from "@/lib/api";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  CV_OUTPUT_LANGUAGE_FIELD,
  getCvOutputLanguageErrorKind,
  toCvOutputLanguage,
} from "@/lib/cv-output-language";
import {
  countValidReviewItems,
  hasBlockingReviewState,
  prevalidateDocumentBatch,
  prevalidateDocumentFile,
  type DocumentBatchItem,
} from "@/lib/document-prevalidation";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { canStaffBulkPdfCvUpload } from "@/lib/roles";
import {
  PDF_DOCX_TXT_ACCEPT,
  PDF_DOCX_TXT_EXTENSIONS,
  PDF_DOCX_TXT_TYPES,
  PDF_ONLY_ACCEPT,
  PDF_ONLY_EXTENSIONS,
  PDF_ONLY_TYPES,
  UPLOAD_MAX_BYTES_35_MB,
  getUploadApiErrorMessage,
} from "@/lib/upload-constraints";

const CV_ACCEPTED_TYPES = [...PDF_DOCX_TXT_TYPES];
const CV_ACCEPTED_EXTENSIONS = [...PDF_DOCX_TXT_EXTENSIONS];
const CV_ACCEPT_ATTR = PDF_DOCX_TXT_ACCEPT;

const STAFF_CV_ACCEPTED_TYPES = [...PDF_ONLY_TYPES];
const STAFF_CV_ACCEPTED_EXTENSIONS = [...PDF_ONLY_EXTENSIONS];
const STAFF_CV_ACCEPT_ATTR = PDF_ONLY_ACCEPT;

const IDENTITY_DOC_ACCEPTED_TYPES = [...PDF_ONLY_TYPES];
const IDENTITY_DOC_ACCEPTED_EXTENSIONS = [...PDF_ONLY_EXTENSIONS];
const IDENTITY_DOC_ACCEPT_ATTR = PDF_ONLY_ACCEPT;

const STAFF_CV_ALLOWLIST = {
  types: STAFF_CV_ACCEPTED_TYPES,
  extensions: STAFF_CV_ACCEPTED_EXTENSIONS,
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
};

const SELF_CV_ALLOWLIST = {
  types: CV_ACCEPTED_TYPES,
  extensions: CV_ACCEPTED_EXTENSIONS,
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
};

const IDENTITY_ALLOWLIST = {
  types: IDENTITY_DOC_ACCEPTED_TYPES,
  extensions: IDENTITY_DOC_ACCEPTED_EXTENSIONS,
  maxBytes: UPLOAD_MAX_BYTES_35_MB,
};

const AI_INGEST_COMPLETED_HOLD_MS = 550;

type ModalStep = "form" | "review" | "result";

interface AiBarState {
  active: boolean;
  cycleKey: string | null;
  isCompleted: boolean;
  currentFileName: string | null;
  batchIndex: number;
  batchTotal: number;
}

const initialAiProcessingBar = (): AiBarState => ({
  active: false,
  cycleKey: null,
  isCompleted: false,
  currentFileName: null,
  batchIndex: 0,
  batchTotal: 0,
});

const createIngestCycleKey = (): string => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `ingest-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
};

export type AgregarCandidatoModalVariant = "recruiter" | "self";

interface AgregarCandidatoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  onSnackbar?: (message: string, variant: "success" | "error") => void;
  /** RRHH crea candidatos nuevos; self actualiza el perfil del candidato autenticado. */
  variant?: AgregarCandidatoModalVariant;
}

export default function AgregarCandidatoModal({
  isOpen,
  onClose,
  onSuccess,
  onSnackbar,
  variant = "recruiter",
}: AgregarCandidatoModalProps) {
  const { user } = useCurrentUser();
  const allowsStaffCvUpload = canStaffBulkPdfCvUpload({
    variant,
    role: user?.role,
  });
  const requiresIdentityDocuments = !allowsStaffCvUpload;
  const t = useTranslations("CandidatePortal.documents.modal");
  const tReview = useTranslations("DocumentPrevalidation.review");
  const tCvLanguage = useTranslations("CvOutputLanguage");
  const outputLanguage = toCvOutputLanguage(useLocale());
  const copy = {
    title: t(`${variant}.title`),
    submitLabel: t(`${variant}.submit`),
    processingLabel: t("processing"),
    successMessage: t(`${variant}.success`),
    errorPrefix: t(`${variant}.errorPrefix`),
    cvRequiredError: t(`${variant}.cvRequired`),
    cvHeading: t(`${variant}.cvHeading`),
    cvDescription: t(`${variant}.cvDescription`),
    aiValidationNote: t(`${variant}.aiNote`),
  };
  const aiModalKpis = [
    {
      label: t("kpis.cv.label"),
      value: t("kpis.cv.value"),
      helper: t("kpis.cv.helper"),
    },
    {
      label: t("kpis.insert.label"),
      value: t("kpis.insert.value"),
      helper: t("kpis.insert.helper"),
    },
    {
      label: t("kpis.savings.label"),
      value: t("kpis.savings.value"),
      helper: t("kpis.savings.helper"),
    },
  ];
  const [step, setStep] = useState<ModalStep>("form");
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvFiles, setCvFiles] = useState<File[]>([]);
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [identityDocumentTypeId, setIdentityDocumentTypeId] = useState("");
  const [identityDocumentTypes, setIdentityDocumentTypes] = useState<
    IdentityDocumentTypeOptionDto[]
  >([]);
  const [isLoadingDocumentTypes, setIsLoadingDocumentTypes] = useState(false);
  const [documentTypesError, setDocumentTypesError] = useState<string | null>(
    null
  );
  const [isValidatingReview, setIsValidatingReview] = useState(false);
  const [isSubmittingCandidate, setIsSubmittingCandidate] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [cvFieldError, setCvFieldError] = useState<string | null>(null);
  const [reviewItems, setReviewItems] = useState<DocumentBatchItem[]>([]);
  const [aiProcessingBar, setAiProcessingBar] = useState<AiBarState>(
    initialAiProcessingBar
  );
  const processingPanelRef = useRef<HTMLDivElement>(null);
  const submitLockRef = useRef(false);

  const scrollToProcessingPanel = useCallback(() => {
    const node = processingPanelRef.current;
    if (!node) return;

    const behavior =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth";

    window.requestAnimationFrame(() => {
      node.scrollIntoView({ behavior, block: "end" });
    });
  }, []);

  const resetUploadForm = useCallback(() => {
    setStep("form");
    setCvFile(null);
    setCvFiles([]);
    setIdentityFile(null);
    setIdentityDocumentTypeId("");
    setSubmitError(null);
    setCvFieldError(null);
    setReviewItems([]);
    setIsValidatingReview(false);
    setAiProcessingBar(initialAiProcessingBar());
    submitLockRef.current = false;
  }, []);

  const handleCloseModal = () => {
    if (isSubmittingCandidate || isValidatingReview) return;
    onClose();
    resetUploadForm();
  };

  const fetchIdentityDocumentTypes = useCallback(async () => {
    setIsLoadingDocumentTypes(true);
    setDocumentTypesError(null);
    try {
      const options = await listIdentityDocumentTypes();
      setIdentityDocumentTypes(options);
    } catch (err: unknown) {
      const message =
        getApiErrorMessage(err) || t("documentTypesLoadError");
      setIdentityDocumentTypes([]);
      setDocumentTypesError(message);
    } finally {
      setIsLoadingDocumentTypes(false);
    }
  }, [t]);

  useEffect(() => {
    if (!isOpen || !requiresIdentityDocuments) return;
    void fetchIdentityDocumentTypes();
  }, [isOpen, requiresIdentityDocuments, fetchIdentityDocumentTypes]);

  useEffect(() => {
    if (!aiProcessingBar.active || !aiProcessingBar.cycleKey) return;
    scrollToProcessingPanel();
  }, [
    aiProcessingBar.active,
    aiProcessingBar.cycleKey,
    aiProcessingBar.batchIndex,
    scrollToProcessingPanel,
  ]);

  const handleCvFileChange = (file: File | null) => {
    setCvFile(file);
    if (file) setCvFieldError(null);
  };

  const handleCvFilesChange = (files: File[]) => {
    setCvFiles(files);
    if (files.length > 0) setCvFieldError(null);
  };

  const syncFormFromReviewItems = useCallback(
    (items: DocumentBatchItem[]) => {
      const cvs = items.filter((item) => item.role === "cv").map((item) => item.file);
      const identity = items.find((item) => item.role === "identity")?.file ?? null;
      if (allowsStaffCvUpload) {
        setCvFiles(cvs);
        setCvFile(null);
      } else {
        setCvFile(cvs[0] ?? null);
        setCvFiles([]);
      }
      if (requiresIdentityDocuments) {
        setIdentityFile(identity);
      }
    },
    [allowsStaffCvUpload, requiresIdentityDocuments]
  );

  const handleBackToForm = () => {
    if (isSubmittingCandidate || isValidatingReview) return;
    syncFormFromReviewItems(reviewItems);
    setStep("form");
    setSubmitError(null);
    setAiProcessingBar(initialAiProcessingBar());
  };

  const resolveIngestErrorMessage = useCallback(
    (err: unknown) => {
      const cvLanguageError = getCvOutputLanguageErrorKind(err);
      return (
        (cvLanguageError ? tCvLanguage(cvLanguageError) : "") ||
        getUploadApiErrorMessage(err) ||
        getApiErrorMessage(err) ||
        (variant === "self"
          ? t("processErrorSelf")
          : t("processErrorRecruiter"))
      );
    },
    [t, tCvLanguage, variant]
  );

  const buildReviewFromSelection = useCallback(async () => {
    if (allowsStaffCvUpload) {
      if (cvFiles.length === 0) {
        setCvFieldError(copy.cvRequiredError);
        setSubmitError(null);
        return null;
      }
      setCvFieldError(null);
      setSubmitError(null);
      setIsValidatingReview(true);
      try {
        return await prevalidateDocumentBatch(cvFiles, {
          allowlist: STAFF_CV_ALLOWLIST,
          detectDuplicates: true,
          role: "cv",
        });
      } finally {
        setIsValidatingReview(false);
      }
    }

    if (!cvFile) {
      setCvFieldError(copy.cvRequiredError);
      setSubmitError(null);
      return null;
    }
    if (!identityDocumentTypeId.trim()) {
      setSubmitError(t("documentTypeRequired"));
      return null;
    }
    if (!identityFile) {
      setSubmitError(t("identityRequired"));
      return null;
    }

    setCvFieldError(null);
    setSubmitError(null);
    setIsValidatingReview(true);
    try {
      const [cvResult, identityResult] = await Promise.all([
        prevalidateDocumentFile(cvFile, SELF_CV_ALLOWLIST),
        prevalidateDocumentFile(identityFile, IDENTITY_ALLOWLIST),
      ]);
      const items: DocumentBatchItem[] = [
        {
          id: "self-cv",
          file: cvResult.file,
          role: "cv",
          reviewStatus: cvResult.valid ? "valid" : "invalid",
          reason: cvResult.reason,
          contentSha256: cvResult.contentSha256,
        },
        {
          id: "self-identity",
          file: identityResult.file,
          role: "identity",
          reviewStatus: identityResult.valid ? "valid" : "invalid",
          reason: identityResult.reason,
          contentSha256: identityResult.contentSha256,
        },
      ];
      return items;
    } finally {
      setIsValidatingReview(false);
    }
  }, [
    allowsStaffCvUpload,
    copy.cvRequiredError,
    cvFile,
    cvFiles,
    identityDocumentTypeId,
    identityFile,
    t,
  ]);

  const handleOpenReview = async () => {
    if (isSubmittingCandidate || isValidatingReview || submitLockRef.current) {
      return;
    }
    const items = await buildReviewFromSelection();
    if (!items) return;
    setReviewItems(items);
    setStep("review");
  };

  const uploadOneStaffFile = async (
    item: DocumentBatchItem,
    index: number,
    total: number
  ): Promise<{ ok: true } | { ok: false; message: string }> => {
    const cycleKey = createIngestCycleKey();
    setAiProcessingBar({
      active: true,
      cycleKey,
      isCompleted: false,
      currentFileName: item.file.name,
      batchIndex: index + 1,
      batchTotal: total,
    });
    setReviewItems((prev) =>
      prev.map((row) =>
        row.id === item.id
          ? { ...row, processStatus: "processing", message: undefined }
          : row
      )
    );

    const formData = new FormData();
    formData.append("CvFile", item.file);
    formData.append("EntityType", "Candidate");
    formData.append(CV_OUTPUT_LANGUAGE_FIELD, outputLanguage);

    try {
      await apiClient.postFormData("/Ingest/upload", formData);
      setReviewItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, processStatus: "processed", message: undefined }
            : row
        )
      );
      return { ok: true };
    } catch (err: unknown) {
      const message = resolveIngestErrorMessage(err);
      setReviewItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, processStatus: "error", message }
            : row
        )
      );
      return { ok: false, message };
    }
  };

  const processStaffBatch = async (itemsToUpload: DocumentBatchItem[]) => {
    if (itemsToUpload.length === 0) return;
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmittingCandidate(true);
    setSubmitError(null);

    let successCount = 0;
    let lastError: string | null = null;

    try {
      for (let index = 0; index < itemsToUpload.length; index++) {
        const item = itemsToUpload[index]!;
        const result = await uploadOneStaffFile(
          item,
          index,
          itemsToUpload.length
        );
        switch (result.ok) {
          case false:
            lastError = result.message;
            break;
          default:
            successCount += 1;
            break;
        }
      }

      const cycleKey = createIngestCycleKey();
      setAiProcessingBar({
        active: true,
        cycleKey,
        isCompleted: true,
        currentFileName: itemsToUpload[itemsToUpload.length - 1]?.file.name ?? null,
        batchIndex: itemsToUpload.length,
        batchTotal: itemsToUpload.length,
      });
      await new Promise((resolve) =>
        setTimeout(resolve, AI_INGEST_COMPLETED_HOLD_MS)
      );

      if (successCount === itemsToUpload.length) {
        onSuccess?.();
        onClose();
        resetUploadForm();
        const successMessage =
          successCount > 1
            ? t("recruiter.successMany", { count: successCount })
            : copy.successMessage;
        onSnackbar?.(successMessage, "success");
        return;
      }

      if (successCount > 0) {
        onSuccess?.();
        setStep("result");
        setSubmitError(tReview("partialFailure"));
        onSnackbar?.(tReview("partialFailure"), "error");
        return;
      }

      setStep("result");
      setSubmitError(lastError);
      if (lastError) {
        onSnackbar?.(`${copy.errorPrefix}: ${lastError}`, "error");
      }
    } finally {
      setIsSubmittingCandidate(false);
      submitLockRef.current = false;
      setAiProcessingBar(initialAiProcessingBar());
    }
  };

  const processSelfUpload = async (items: DocumentBatchItem[]) => {
    const cvItem = items.find(
      (item) => item.role === "cv" && item.reviewStatus === "valid"
    );
    const identityItem = items.find(
      (item) => item.role === "identity" && item.reviewStatus === "valid"
    );
    if (!cvItem || !identityItem) return;
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmittingCandidate(true);
    setSubmitError(null);

    const cycleKey = createIngestCycleKey();
    setAiProcessingBar({
      active: true,
      cycleKey,
      isCompleted: false,
      currentFileName: cvItem.file.name,
      batchIndex: 1,
      batchTotal: 1,
    });
    setReviewItems((prev) =>
      prev.map((row) =>
        row.role === "cv" || row.role === "identity"
          ? { ...row, processStatus: "processing", message: undefined }
          : row
      )
    );

    try {
      const formData = new FormData();
      formData.append("CvFile", cvItem.file);
      formData.append("IdentityDocumentFile", identityItem.file);
      formData.append("IdentityDocumentTypeId", identityDocumentTypeId.trim());
      formData.append("EntityType", "Candidate");
      formData.append(CV_OUTPUT_LANGUAGE_FIELD, outputLanguage);

      await apiClient.postFormData("/Ingest/upload", formData);

      setReviewItems((prev) =>
        prev.map((row) =>
          row.role === "cv" || row.role === "identity"
            ? { ...row, processStatus: "processed", message: undefined }
            : row
        )
      );
      setAiProcessingBar({
        active: true,
        cycleKey,
        isCompleted: true,
        currentFileName: cvItem.file.name,
        batchIndex: 1,
        batchTotal: 1,
      });
      await new Promise((resolve) =>
        setTimeout(resolve, AI_INGEST_COMPLETED_HOLD_MS)
      );

      onSuccess?.();
      onClose();
      resetUploadForm();
      onSnackbar?.(copy.successMessage, "success");
    } catch (err: unknown) {
      const message = resolveIngestErrorMessage(err);
      setReviewItems((prev) =>
        prev.map((row) =>
          row.role === "cv" || row.role === "identity"
            ? { ...row, processStatus: "error", message }
            : row
        )
      );
      setStep("result");
      setSubmitError(message);
      setAiProcessingBar(initialAiProcessingBar());
      onSnackbar?.(`${copy.errorPrefix}: ${message}`, "error");
    } finally {
      setIsSubmittingCandidate(false);
      submitLockRef.current = false;
    }
  };

  const handleConfirmReview = async () => {
    if (isSubmittingCandidate || isValidatingReview || submitLockRef.current) {
      return;
    }
    if (hasBlockingReviewState(reviewItems)) return;

    if (allowsStaffCvUpload) {
      const toUpload = reviewItems.filter(
        (item) =>
          item.role === "cv" &&
          item.reviewStatus === "valid" &&
          item.processStatus !== "processed"
      );
      if (toUpload.length === 0) return;
      await processStaffBatch(toUpload);
      return;
    }

    const validCount = countValidReviewItems(reviewItems);
    if (validCount < 2) return;
    await processSelfUpload(reviewItems);
  };

  const handleRetryFailed = async () => {
    if (isSubmittingCandidate || submitLockRef.current) return;
    if (allowsStaffCvUpload) {
      const failed = reviewItems.filter(
        (item) =>
          item.role === "cv" &&
          item.reviewStatus === "valid" &&
          item.processStatus === "error"
      );
      if (failed.length === 0) return;
      setStep("review");
      await processStaffBatch(failed);
      return;
    }

    const failedPair = reviewItems.filter(
      (item) => item.processStatus === "error" || item.reviewStatus === "valid"
    );
    const cvOk = failedPair.some((item) => item.role === "cv");
    const identityOk = failedPair.some((item) => item.role === "identity");
    if (!cvOk || !identityOk) return;
    setStep("review");
    await processSelfUpload(
      reviewItems.map((item) => ({
        ...item,
        processStatus: undefined,
        message: item.reviewStatus === "invalid" ? item.message : undefined,
      }))
    );
  };

  const revalidateSingleItem = async (
    id: string,
    file: File,
    role: "cv" | "identity"
  ) => {
    const allowlist =
      role === "identity"
        ? IDENTITY_ALLOWLIST
        : allowsStaffCvUpload
          ? STAFF_CV_ALLOWLIST
          : SELF_CV_ALLOWLIST;

    setReviewItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              file,
              reviewStatus: "validating",
              processStatus: undefined,
              reason: undefined,
              message: undefined,
            }
          : item
      )
    );

    if (allowsStaffCvUpload && role === "cv") {
      const nextFiles = reviewItems.map((item) =>
        item.id === id ? file : item.file
      );
      const batch = await prevalidateDocumentBatch(nextFiles, {
        allowlist: STAFF_CV_ALLOWLIST,
        detectDuplicates: true,
        role: "cv",
      });
      setReviewItems(
        batch.map((item, index) => ({
          ...item,
          id: reviewItems[index]?.id ?? item.id,
        }))
      );
      return;
    }

    const result = await prevalidateDocumentFile(file, allowlist);
    setReviewItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              file: result.file,
              reviewStatus: result.valid ? "valid" : "invalid",
              reason: result.reason,
              processStatus: undefined,
              message: undefined,
              contentSha256: result.contentSha256,
            }
          : item
      )
    );
  };

  const handleRemoveReviewItem = (id: string) => {
    if (isSubmittingCandidate) return;
    const next = reviewItems.filter((item) => item.id !== id);
    setReviewItems(next);
    if (!allowsStaffCvUpload) return;

    const cvs = next.filter((item) => item.role === "cv").map((item) => item.file);
    if (cvs.length === 0) return;

    void (async () => {
      const batch = await prevalidateDocumentBatch(cvs, {
        allowlist: STAFF_CV_ALLOWLIST,
        detectDuplicates: true,
        role: "cv",
      });
      setReviewItems(batch);
    })();
  };

  const handleReplaceReviewItem = (id: string, file: File) => {
    if (isSubmittingCandidate) return;
    const current = reviewItems.find((item) => item.id === id);
    if (!current) return;
    void revalidateSingleItem(id, file, current.role);
  };

  const documentTypeSelectOptions = useMemo(
    () => identityDocumentTypes,
    [identityDocumentTypes]
  );

  const externalProcessingIndex =
    aiProcessingBar.active && !aiProcessingBar.isCompleted
      ? aiProcessingBar.batchIndex - 1
      : null;

  const processingStatusLabel =
    aiProcessingBar.currentFileName && aiProcessingBar.batchTotal > 1
      ? t("processingCurrentCvBatch", {
          fileName: aiProcessingBar.currentFileName,
          current: aiProcessingBar.batchIndex,
          total: aiProcessingBar.batchTotal,
        })
      : aiProcessingBar.currentFileName
        ? t("processingCurrentCvSingle", {
            fileName: aiProcessingBar.currentFileName,
          })
        : null;

  const validReviewCount = countValidReviewItems(reviewItems);
  const invalidReviewCount = reviewItems.filter(
    (item) => item.reviewStatus === "invalid"
  ).length;
  const reviewBlocked =
    hasBlockingReviewState(reviewItems) ||
    isValidatingReview ||
    (allowsStaffCvUpload
      ? validReviewCount === 0
      : reviewItems.some((item) => item.reviewStatus !== "valid"));
  const failedCount = reviewItems.filter(
    (item) => item.processStatus === "error"
  ).length;

  const modalTitle =
    step === "form"
      ? copy.title
      : step === "result"
        ? tReview("resultTitle")
        : variant === "self"
          ? tReview("titleSelf")
          : tReview("titleRecruiter");

  const confirmLabel = allowsStaffCvUpload
    ? validReviewCount === 1
      ? tReview("confirmRecruiterOne")
      : tReview("confirmRecruiter", { count: validReviewCount })
    : tReview("confirmSelf");

  const cvReviewItems = reviewItems.filter((item) => item.role === "cv");
  const identityReviewItems = reviewItems.filter(
    (item) => item.role === "identity"
  );

  const footer = (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
      {submitError ? (
        <p
          className="font-sans text-sm text-destructive sm:mr-auto"
          role="alert"
        >
          {submitError}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        {step === "form" ? (
          <>
            <button
              type="button"
              onClick={handleCloseModal}
              disabled={isSubmittingCandidate || isValidatingReview}
              className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleOpenReview()}
              disabled={isSubmittingCandidate || isValidatingReview}
              aria-busy={isValidatingReview}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isValidatingReview ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden />
              )}
              {isValidatingReview ? copy.processingLabel : copy.submitLabel}
            </button>
          </>
        ) : null}

        {step === "review" ? (
          <>
            <button
              type="button"
              onClick={handleBackToForm}
              disabled={isSubmittingCandidate}
              className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {tReview("back")}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmReview()}
              disabled={reviewBlocked || isSubmittingCandidate}
              aria-busy={isSubmittingCandidate}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmittingCandidate ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden />
              )}
              {isSubmittingCandidate ? copy.processingLabel : confirmLabel}
            </button>
          </>
        ) : null}

        {step === "result" ? (
          <>
            {failedCount > 0 ? (
              <button
                type="button"
                onClick={() => void handleRetryFailed()}
                disabled={isSubmittingCandidate}
                className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {tReview("retryFailed")}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleCloseModal}
              disabled={isSubmittingCandidate}
              className="inline-flex items-center justify-center rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {tReview("closeResults")}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleCloseModal}
      title={modalTitle}
      size="lg"
      closeOnEscape={!isSubmittingCandidate && !isValidatingReview}
      closeOnOverlayClick={!isSubmittingCandidate && !isValidatingReview}
      footer={footer}
    >
      {step === "form" ? (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2 rounded-lg border border-vo-purple/20 bg-vo-purple/5 p-3">
            <AiDisclosureBadge />
            <p className="font-sans text-sm text-foreground">{t("aiIntro")}</p>
            <p className="font-sans text-xs text-muted-foreground">
              {copy.aiValidationNote}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-3" aria-label={t("kpisAria")}>
            {aiModalKpis.map((item) => (
              <AiKpiCard
                key={item.label}
                label={item.label}
                value={item.value}
                helper={item.helper}
              />
            ))}
          </div>

          <section
            className="flex flex-col gap-2"
            aria-labelledby="candidato-cv-heading"
            aria-describedby={cvFieldError ? "candidato-cv-error" : undefined}
          >
            <div className="flex flex-col gap-1">
              <h3
                id="candidato-cv-heading"
                className="font-sans text-sm font-semibold text-foreground"
              >
                {copy.cvHeading}
                <span className="text-vo-pink ml-1" aria-hidden>
                  *
                </span>
              </h3>
              <p className="font-sans text-xs text-muted-foreground">
                {copy.cvDescription}
              </p>
            </div>
            {!allowsStaffCvUpload ? (
              <SingleFileUploadZone
                file={cvFile}
                onFileChange={handleCvFileChange}
                acceptedTypes={CV_ACCEPTED_TYPES}
                acceptedExtensions={CV_ACCEPTED_EXTENSIONS}
                accept={CV_ACCEPT_ATTR}
                primaryText={t("cvPrimaryText")}
                helperText={t("cvHelperText")}
                ariaLabel={t("cvAria")}
                typeErrorMessage={t("cvTypeError")}
                maxSizeBytes={UPLOAD_MAX_BYTES_35_MB}
                disabled={isSubmittingCandidate}
                inputId="candidato-cv-input"
                hasError={Boolean(cvFieldError)}
                describedBy={cvFieldError ? "candidato-cv-error" : undefined}
                isRequired
              />
            ) : (
              <DocumentsUploadZone
                acceptedTypes={STAFF_CV_ACCEPTED_TYPES}
                acceptedExtensions={STAFF_CV_ACCEPTED_EXTENSIONS}
                accept={STAFF_CV_ACCEPT_ATTR}
                helperText={t("cvHelperTextPdfOnly")}
                stagingOnly
                processAllAcceptedFiles
                maxSizeBytes={UPLOAD_MAX_BYTES_35_MB}
                onFilesChange={handleCvFilesChange}
                externalProcessingIndex={externalProcessingIndex}
                hasError={Boolean(cvFieldError)}
                describedBy={cvFieldError ? "candidato-cv-error" : undefined}
                isRequired
              />
            )}
            {cvFieldError ? (
              <p
                id="candidato-cv-error"
                className="font-sans text-sm text-destructive"
                role="alert"
              >
                {cvFieldError}
              </p>
            ) : null}
          </section>

          {requiresIdentityDocuments ? (
            <>
              <section
                className="flex flex-col gap-2"
                aria-labelledby="candidato-document-type-heading"
              >
                <div className="flex flex-col gap-1">
                  <h3
                    id="candidato-document-type-heading"
                    className="font-sans text-sm font-semibold text-foreground"
                  >
                    {t("documentTypeHeading")}
                    <span className="text-vo-pink ml-1" aria-hidden>
                      *
                    </span>
                  </h3>
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("documentTypeDescription")}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <select
                    id="candidato-document-type-select"
                    aria-label={t("documentTypeAria")}
                    value={identityDocumentTypeId}
                    onChange={(event) =>
                      setIdentityDocumentTypeId(event.target.value)
                    }
                    disabled={
                      isSubmittingCandidate ||
                      isLoadingDocumentTypes ||
                      Boolean(documentTypesError) ||
                      documentTypeSelectOptions.length === 0
                    }
                    className="h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-sans text-sm text-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-vo-purple disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">
                      {isLoadingDocumentTypes
                        ? t("selectLoading")
                        : documentTypesError
                          ? t("selectLoadError")
                          : documentTypeSelectOptions.length === 0
                            ? t("selectEmpty")
                            : t("selectPlaceholder")}
                    </option>
                    {documentTypeSelectOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                  {isLoadingDocumentTypes ? (
                    <p
                      className="flex items-center gap-2 font-sans text-xs text-muted-foreground"
                      aria-live="polite"
                    >
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden
                      />
                      {t("selectLoading")}
                    </p>
                  ) : null}
                  {documentTypesError ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className="font-sans text-xs text-destructive"
                        role="alert"
                      >
                        {documentTypesError}
                      </p>
                      <button
                        type="button"
                        onClick={() => void fetchIdentityDocumentTypes()}
                        className="font-sans text-xs font-medium text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
                      >
                        {t("retry")}
                      </button>
                    </div>
                  ) : null}
                  {!isLoadingDocumentTypes &&
                  !documentTypesError &&
                  documentTypeSelectOptions.length === 0 ? (
                    <p className="font-sans text-xs text-muted-foreground">
                      {t("noTypesConfigured")}
                    </p>
                  ) : null}
                </div>
              </section>

              <section
                className="flex flex-col gap-2"
                aria-labelledby="candidato-identity-heading"
              >
                <div className="flex flex-col gap-1">
                  <h3
                    id="candidato-identity-heading"
                    className="font-sans text-sm font-semibold text-foreground"
                  >
                    {t("identityHeading")}
                    <span className="text-vo-pink ml-1" aria-hidden>
                      *
                    </span>
                  </h3>
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("identityDescription")}
                  </p>
                </div>
                <SingleFileUploadZone
                  file={identityFile}
                  onFileChange={setIdentityFile}
                  acceptedTypes={IDENTITY_DOC_ACCEPTED_TYPES}
                  acceptedExtensions={IDENTITY_DOC_ACCEPTED_EXTENSIONS}
                  accept={IDENTITY_DOC_ACCEPT_ATTR}
                  primaryText={t("identityPrimaryText")}
                  helperText={t("identityHelperText")}
                  ariaLabel={t("identityAria")}
                  typeErrorMessage={t("identityTypeError")}
                  maxSizeBytes={UPLOAD_MAX_BYTES_35_MB}
                  disabled={isSubmittingCandidate}
                  inputId="candidato-identity-input"
                />
              </section>
            </>
          ) : null}
        </div>
      ) : null}

      {step === "review" || step === "result" ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-1 font-sans text-xs font-medium text-foreground">
              <Files className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
              {tReview("summarySelected", { count: reviewItems.length })}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-sans text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {tReview("summaryValid", { count: validReviewCount })}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/20 bg-destructive/10 px-2.5 py-1 font-sans text-xs font-medium text-destructive">
              <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {tReview("summaryInvalid", { count: invalidReviewCount })}
            </span>
          </div>

          {variant === "self" ? (
            <p className="font-sans text-sm text-foreground">
              {tReview("selfConfirmNote")}
            </p>
          ) : null}

          {allowsStaffCvUpload ? (
            <DocumentPrevalidationPanel
              items={reviewItems}
              allowEdit={step === "review" && !isSubmittingCandidate}
              accept={STAFF_CV_ACCEPT_ATTR}
              onRemove={
                step === "review" ? handleRemoveReviewItem : undefined
              }
              onReplace={
                step === "review" ? handleReplaceReviewItem : undefined
              }
            />
          ) : (
            <>
              <DocumentPrevalidationPanel
                items={cvReviewItems}
                heading={tReview("cvHeading")}
                allowEdit={step === "review" && !isSubmittingCandidate}
                accept={CV_ACCEPT_ATTR}
                onReplace={
                  step === "review" ? handleReplaceReviewItem : undefined
                }
              />
              <DocumentPrevalidationPanel
                items={identityReviewItems}
                heading={tReview("identityHeading")}
                allowEdit={step === "review" && !isSubmittingCandidate}
                accept={IDENTITY_DOC_ACCEPT_ATTR}
                onReplace={
                  step === "review" ? handleReplaceReviewItem : undefined
                }
              />
            </>
          )}

          {aiProcessingBar.active && aiProcessingBar.cycleKey ? (
            <div
              ref={processingPanelRef}
              className="flex w-full scroll-mt-4 flex-col gap-3 rounded-xl border border-vo-purple/30 bg-linear-to-br from-vo-purple/12 via-vo-purple/5 to-background p-4 shadow-sm"
              role="status"
              aria-live="polite"
              aria-label={t("processingPanelAria")}
            >
              <AiDisclosureBadge className="w-full justify-center py-1.5" />
              <AiDisclosurePillProgress
                key={aiProcessingBar.cycleKey}
                percent={null}
                isCompleted={aiProcessingBar.isCompleted}
                ingestStepLabels
                className="mt-0! w-full"
              />
              {processingStatusLabel ? (
                <p className="font-sans text-sm font-semibold text-foreground">
                  {processingStatusLabel}
                </p>
              ) : null}
              <p className="border-t border-vo-purple/15 pt-2 font-sans text-xs leading-relaxed text-muted-foreground">
                {copy.aiValidationNote}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
