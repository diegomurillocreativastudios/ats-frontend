"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Search, Eye, Users, Plus, ClipboardList, UserX, X } from "lucide-react";
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell";
import PortalPageHeader from "@/components/ui/PortalPageHeader";
import { ExportXlsxButton } from "@/components/shared/ExportXlsxButton";
import Snackbar from "@/components/ui/Snackbar";
import { ListPaginationBar } from "@/components/ui/list-pagination-bar";
import AgregarCandidatoModal from "@/components/candidato/AgregarCandidatoModal";
import CandidateFollowUpModal, {
  type CandidateProfile,
} from "@/components/candidato/CandidateFollowUpModal";
import {
  CANDIDATE_SEARCH_MAX_LENGTH,
  listRecruiterCandidatesAll,
} from "@/lib/api/recruiter-candidates";
import { QUERY_PAGE_SIZE_DEFAULT } from "@/lib/api/query-paging";
import { formatPhoneSvDisplay } from "@/lib/formatPhoneSv";
import { getInitials } from "@/lib/getInitials";
import { resolveCountryDisplay } from "@/lib/normalizeCountryDisplay";
import { HiredCandidateBadge } from "@/components/rrhh/hired-candidate-badge";
import { readCandidateHired } from "@/lib/rrhh/candidate-hired";
import CandidatesTabs from "@/components/rrhh/restrictions/CandidatesTabs";
import { CandidateRestrictionBadges } from "@/components/rrhh/restrictions/CandidateRestrictionBadges";
import RestrictCandidateModal, {
  type RestrictCandidateResult,
  type RestrictCandidateTarget,
} from "@/components/rrhh/restrictions/RestrictCandidateModal";
import { readCandidateRestrictionSummary } from "@/lib/api/candidate-restrictions";

const SEARCH_DEBOUNCE_MS = 300;

const formatDate = (value) => {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("es-CL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const emptyToDash = (value) => (value && String(value).trim() ? String(value).trim() : "—");

const TABLE_HEAD_CELL_CLASS =
  "sticky top-0 z-10 border-b border-border bg-muted px-5 py-3 text-left font-sans text-[13px] font-semibold text-foreground";
const TABLE_BODY_CELL_CLASS = "border-b border-border px-5 py-3 align-middle";

/**
 * Maps API candidate document to table row shape.
 * New API shape: { id, document: { id, uploadedAt }, personalInfo: { name, email, phone, country }, profile: { headline, summary }, recruitment: { hired, evaluations } }
 */
const mapCandidateFromApi = (item, index = 0, noNameLabel = "Sin nombre") => {
  // Handle both old and new format
  const id = String(
    item?.id ?? item?.profileId ?? item?.documentId ?? item?.uuid ?? index
  );
  
  // Extract data from nested structure or fallback to old flat structure
  const personalInfo = item?.personalInfo ?? {};
  const profile = item?.profile ?? {};
  const document = item?.document ?? {};
  const recruitment = item?.recruitment ?? {};
  
  // Etapa 10: `noNameLabel` es un fallback frontend controlado (no es data del
  // backend). Solo se aplica cuando el nombre real llega vacío.
  const name = emptyToDash(personalInfo?.name ?? item?.name) === "—" ? noNameLabel : (personalInfo?.name ?? item?.name ?? noNameLabel).trim();
  const email = emptyToDash(personalInfo?.email ?? item?.email);
  const phone = formatPhoneSvDisplay(personalInfo?.phone ?? item?.phone);
  const country = resolveCountryDisplay(personalInfo?.country ?? item?.country);
  const headline = emptyToDash(profile?.headline ?? item?.headline);
  const summary = emptyToDash(profile?.summary ?? item?.summary);
  
  // Date from document.uploadedAt or fallback to old fields
  const date = formatDate(
    document?.uploadedAt ?? 
    item?.uploadedAt ?? 
    item?.createdAt ?? 
    item?.created_at ?? 
    null
  );
  
  const initials = getInitials(name, email !== "—" ? email : "");
  
  // Handle evaluations from new nested structure
  const evaluations = recruitment?.evaluations ?? item?.evaluations ?? [];
  const latestEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;

  return {
    id,
    profileId: id, // Use the main id as profileId
    name,
    email,
    phone,
    country,
    headline,
    summary,
    date,
    initials,
    evalMonth: latestEval?.evalMonth ?? item?.evalMonth ?? null,
    evalComments: latestEval?.evalComments ?? item?.evalComments ?? null,
    evaluations,
    hired: readCandidateHired(item),
    restriction: readCandidateRestrictionSummary(item?.restriction),
    possibleRestrictionMatch: item?.possibleRestrictionMatch === true,
  };
};

type CandidateRow = ReturnType<typeof mapCandidateFromApi>;

const readLoadError = (err: unknown, fallback: string) => {
  if (err != null && typeof err === "object") {
    const record = err as { message?: unknown; detail?: unknown };
    if (typeof record.message === "string" && record.message) return record.message;
    if (typeof record.detail === "string" && record.detail) return record.detail;
  }
  return fallback;
};

const SELECT_BOX_CLASS =
  "h-4 w-4 cursor-pointer rounded border-input text-vo-purple focus:ring-2 focus:ring-vo-purple focus:ring-offset-2";
const RESTRICT_ICON_BUTTON_CLASS =
  "inline-flex h-11 w-11 items-center justify-center rounded-md bg-muted text-muted-foreground transition-colors hover:bg-rose-50 hover:text-rose-800 focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2";

const CandidateRow = ({ candidate, onFollowUpClick, selected, onToggleSelect, onRestrictClick }) => {
  const t = useTranslations("RecruiterPortal.candidates");
  const tRestrictions = useTranslations("CandidateRestrictions");
  const detailHref = `/portal-rrhh/candidatos/${candidate.id}`;
  const isHired = candidate.hired === true;
  const followUpDisabled = !isHired; // Invertido: solo contratados pueden tener seguimiento
  const tooltipText = isHired ? t("hired") : t("notHired");

  return (
    <tr aria-label={t("rowAriaLabel", { name: candidate.name })} className={selected ? "bg-vo-purple/5" : undefined}>
      <td className={`${TABLE_BODY_CELL_CLASS} w-10 pr-0`}>
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(candidate)}
          aria-label={tRestrictions("list.selectRow", { name: candidate.name })}
          className={SELECT_BOX_CLASS}
        />
      </td>
      <td className={TABLE_BODY_CELL_CLASS}>
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-vo-purple font-sans text-sm font-semibold text-white"
            aria-hidden
          >
            {candidate.initials}
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm font-semibold text-foreground">
              {candidate.name}
              <HiredCandidateBadge hired={candidate.hired} />
              <CandidateRestrictionBadges
                restriction={candidate.restriction}
                possibleRestrictionMatch={candidate.possibleRestrictionMatch}
              />
            </span>
            <span className="font-sans text-xs text-muted-foreground truncate max-w-[200px]">
              {candidate.email}
            </span>
          </div>
        </div>
      </td>
      <td className={`${TABLE_BODY_CELL_CLASS} font-sans text-[13px] text-foreground`}>
        {candidate.phone}
      </td>
      <td className={`${TABLE_BODY_CELL_CLASS} font-sans text-[13px] text-foreground`}>
        {candidate.country}
      </td>
      <td
        className={`${TABLE_BODY_CELL_CLASS} max-w-[200px] truncate font-sans text-[13px] text-foreground`}
        title={candidate.headline !== "—" ? candidate.headline : undefined}
      >
        {candidate.headline}
      </td>
      <td className={`${TABLE_BODY_CELL_CLASS} font-sans text-[13px] text-muted-foreground`}>
        {candidate.date}
      </td>
      <td className={TABLE_BODY_CELL_CLASS}>
        <div className="flex items-center gap-2">
          <div className="relative group">
            <button
              type="button"
              onClick={followUpDisabled ? undefined : () => onFollowUpClick(candidate)}
              disabled={followUpDisabled}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 ${
                followUpDisabled
                  ? "bg-muted/50 text-muted-foreground/50 cursor-not-allowed"
                  : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
              }`}
              aria-label={followUpDisabled ? tooltipText : t("followUpAriaLabel", { name: candidate.name })}
            >
              <ClipboardList className="h-4 w-4" aria-hidden />
            </button>
            <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
              <div className="bg-gray-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                {tooltipText}
                <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-gray-900"></div>
              </div>
            </div>
          </div>
          <Link
            href={detailHref}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-muted text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
            aria-label={t("viewDetailAriaLabel", { name: candidate.name })}
          >
            <Eye className="h-4 w-4" aria-hidden />
          </Link>
          {!candidate.restriction ? (
            <button
              type="button"
              onClick={() => onRestrictClick(candidate)}
              className={RESTRICT_ICON_BUTTON_CLASS}
              aria-label={tRestrictions("list.restrictRow", { name: candidate.name })}
              title={tRestrictions("list.restrictRow", { name: candidate.name })}
            >
              <UserX className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
};

const CandidateCard = ({ candidate, onFollowUpClick, selected, onToggleSelect, onRestrictClick }) => {
  const t = useTranslations("RecruiterPortal.candidates");
  const tRestrictions = useTranslations("CandidateRestrictions");
  const detailHref = `/portal-rrhh/candidatos/${candidate.id}`;
  const isHired = candidate.hired === true;
  const followUpDisabled = !isHired;
  const tooltipText = isHired ? t("hired") : t("notHired");

  return (
    <article
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
      aria-label={t("rowAriaLabel", { name: candidate.name })}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(candidate)}
          aria-label={tRestrictions("list.selectRow", { name: candidate.name })}
          className={`${SELECT_BOX_CLASS} mt-3.5`}
        />
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-vo-purple font-sans text-sm font-semibold text-white"
          aria-hidden
        >
          {candidate.initials}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm font-semibold text-foreground">
            {candidate.name}
            <HiredCandidateBadge hired={candidate.hired} />
            <CandidateRestrictionBadges
              restriction={candidate.restriction}
              possibleRestrictionMatch={candidate.possibleRestrictionMatch}
            />
          </p>
          <p className="truncate font-sans text-xs text-muted-foreground">
            {candidate.email}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-2 font-sans text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{t("table.phone")}</dt>
          <dd className="text-foreground">{candidate.phone}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("table.country")}</dt>
          <dd className="text-foreground">{candidate.country}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted-foreground">{t("table.headline")}</dt>
          <dd className="text-foreground">{candidate.headline}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t("table.uploadedAt")}</dt>
          <dd className="text-muted-foreground">{candidate.date}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={followUpDisabled ? undefined : () => onFollowUpClick(candidate)}
          disabled={followUpDisabled}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md px-3 font-sans text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 sm:flex-none ${
            followUpDisabled
              ? "cursor-not-allowed bg-muted/50 text-muted-foreground/50"
              : "bg-muted text-foreground hover:bg-muted/80"
          }`}
          aria-label={
            followUpDisabled
              ? tooltipText
              : t("followUpAriaLabel", { name: candidate.name })
          }
        >
          <ClipboardList className="h-4 w-4" aria-hidden />
          {tooltipText}
        </button>
        <Link
          href={detailHref}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-vo-purple px-3 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 sm:flex-none"
          aria-label={t("viewDetailAriaLabel", { name: candidate.name })}
        >
          <Eye className="h-4 w-4" aria-hidden />
          {t("table.actions")}
        </Link>
        {!candidate.restriction ? (
          <button
            type="button"
            onClick={() => onRestrictClick(candidate)}
            className={RESTRICT_ICON_BUTTON_CLASS}
            aria-label={tRestrictions("list.restrictRow", { name: candidate.name })}
          >
            <UserX className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </article>
  );
};

export default function CandidatosPage() {
  const t = useTranslations("RecruiterPortal.candidates");
  const tRestrictions = useTranslations("CandidateRestrictions");
  const [selected, setSelected] = useState<Map<string, string>>(() => new Map());
  const [restrictTargets, setRestrictTargets] = useState<RestrictCandidateTarget[] | null>(null);
  const [bulkFailures, setBulkFailures] = useState<{ id: string; line: string }[]>([]);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(QUERY_PAGE_SIZE_DEFAULT);
  const [totalCount, setTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const requestIdRef = useRef(0);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<CandidateProfile | null>(null);
  const [snackbar, setSnackbar] = useState({
    open: false,
    variant: "success",
    message: "",
  });

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  const handleSnackbar = (message: string, variant: "success" | "error" | "warning" = "success") => {
    setSnackbar({ open: true, message, variant });
  };

  const toggleSelected = (candidate: CandidateRow) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(candidate.id)) next.delete(candidate.id);
      else next.set(candidate.id, candidate.name);
      return next;
    });
  };

  const clearSelection = () => {
    setSelected(new Map());
    setBulkFailures([]);
  };

  const handleFollowUpClick = (candidate: CandidateProfile) => {
    setSelectedCandidate(candidate);
    setIsFollowUpModalOpen(true);
  };

  const handleFollowUpClose = () => {
    setIsFollowUpModalOpen(false);
    setSelectedCandidate(null);
  };

  const handleCandidateUpdated = (updatedCandidate: CandidateProfile) => {
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === updatedCandidate.id || c.profileId === updatedCandidate.id
          ? { ...c, ...updatedCandidate }
          : c
      )
    );
    handleSnackbar(t("followUpSaved"), "success");
  };

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev === trimmed) return prev;
        setPage(1);
        return trimmed;
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const fetchCandidates = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setFetchError(null);
    try {
      const result = await listRecruiterCandidatesAll({
        page,
        pageSize,
        search: debouncedSearch || undefined,
      });
      if (requestId !== requestIdRef.current) return;
      const noNameLabel = t("noName");
      setCandidates(
        result.items.map((item, i) => mapCandidateFromApi(item, i, noNameLabel))
      );
      setTotalCount(result.totalCount);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setFetchError(readLoadError(err, t("loadError")));
      setCandidates([]);
      setTotalCount(0);
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [t, page, pageSize, debouncedSearch]);

  useEffect(() => {
    void fetchCandidates();
  }, [fetchCandidates]);

  /** CA-37 / CA-39: tras restringir, recarga (los ocultos desaparecen) y deja seleccionados los que fallaron. */
  const handleRestricted = (result: RestrictCandidateResult) => {
    const targets = restrictTargets ?? [];
    setRestrictTargets(null);
    const names = new Map(targets.map((c) => [c.id, c.name]));
    const failedIds = new Set(result.failed.map((f) => f.candidateProfileId));
    setSelected((prev) => {
      const next = new Map<string, string>();
      for (const [id, name] of prev) if (failedIds.has(id)) next.set(id, name);
      return next;
    });
    setBulkFailures(
      result.failed.map((f) => ({
        id: f.candidateProfileId,
        line: tRestrictions("list.failureLine", {
          name: names.get(f.candidateProfileId) ?? f.candidateProfileId,
          message: f.code ? tRestrictions(`errors.${f.code}`) : tRestrictions("errors.generic"),
        }),
      }))
    );
    const total = result.succeeded.length + result.failed.length;
    if (total === 1 && result.failed.length === 0) {
      handleSnackbar(tRestrictions("list.restrictedOne"), "success");
    } else {
      handleSnackbar(
        tRestrictions("list.bulkSummary", { ok: result.succeeded.length, failed: result.failed.length }),
        result.failed.length > 0 ? "warning" : "success"
      );
    }
    if (result.succeeded.length > 0) void fetchCandidates();
  };

  const showLoading = loading && candidates.length === 0;
  const listError = fetchError;
  const visibleCandidates = candidates;

  const handleSearchChange = (e) => setSearchQuery(e.target.value);

  const handlePageChange = (nextPage) => setPage(nextPage);

  const handlePageSizeChange = (nextSize) => {
    setPageSize(nextSize);
    setPage(1);
  };

  const handleCandidatesMutated = () => {
    if (page !== 1) {
      setPage(1);
      return;
    }
    void fetchCandidates();
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize) || 1);
  const paginationLabels = {
    perPage: t("pagination.perPage"),
    pageSizeAria: t("pagination.pageSizeAria"),
    regionAria: t("pagination.regionAria"),
    summary: t("pagination.summary", { page, total: totalPages }),
    prev: t("pagination.prev"),
    next: t("pagination.next"),
    count: t("pagination.count", { count: totalCount }),
  };

  const renderPageHeader = () => (
    <PortalPageHeader
      className="shrink-0 gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between"
      title={t("title")}
      description={t("description")}
      actions={
        <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto">
          <ExportXlsxButton
            endpoint="/api/recruiter/candidates/all/export"
            params={{ search: debouncedSearch.slice(0, CANDIDATE_SEARCH_MAX_LENGTH) }}
            disabled={showLoading}
          />
        <button
          type="button"
          onClick={() => setIsUploadModalOpen(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 sm:w-auto"
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span>{t("addCandidate")}</span>
        </button>
        </div>
      }
    />
  );

  const selectedCount = selected.size;
  const allVisibleSelected =
    visibleCandidates.length > 0 && visibleCandidates.every((c) => selected.has(c.id));
  const toggleAllVisible = () => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allVisibleSelected) visibleCandidates.forEach((c) => next.delete(c.id));
      else visibleCandidates.forEach((c) => next.set(c.id, c.name));
      return next;
    });
  };

  const mainContent = (
    <section className="flex min-h-0 flex-1 flex-col gap-3" aria-label={t("regionLabel")}>
      <div className="relative w-full shrink-0">
        <Search
          className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder={t("searchPlaceholder")}
          className="h-10 w-full rounded-lg border-0 bg-muted py-2.5 pl-10 pr-3.5 font-sans text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
          aria-label={t("searchAriaLabel")}
        />
      </div>
      {selectedCount > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3 rounded-lg border border-vo-purple/30 bg-vo-purple/5 px-4 py-2.5">
          <span className="font-sans text-sm font-medium text-foreground tabular-nums">
            {tRestrictions("list.selectedCount", { count: selectedCount })}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 font-sans text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            >
              <X className="h-4 w-4" aria-hidden />
              {tRestrictions("list.clearSelection")}
            </button>
            <button
              type="button"
              onClick={() =>
                setRestrictTargets(Array.from(selected, ([id, name]) => ({ id, name })))
              }
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-rose-700 px-3.5 font-sans text-sm font-medium text-white transition-colors hover:bg-rose-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2"
            >
              <UserX className="h-4 w-4" aria-hidden />
              {tRestrictions("list.restrictSelected")}
            </button>
          </div>
          {bulkFailures.length > 0 ? (
            <ul role="alert" className="basis-full space-y-0.5 font-sans text-xs text-destructive">
              {bulkFailures.map((f) => (
                <li key={f.id}>{f.line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
        {showLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <div
              className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
              aria-hidden
            />
            <p className="font-sans text-sm text-muted-foreground">
              {t("loading")}
            </p>
          </div>
        ) : listError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <p className="font-sans text-sm text-destructive" role="alert">
              {listError}
            </p>
            <button
              type="button"
              onClick={() => void fetchCandidates()}
              className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
            >
              {t("retry")}
            </button>
          </div>
        ) : visibleCandidates.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
            <Users className="h-12 w-12 text-muted-foreground" aria-hidden />
            <p className="font-sans text-sm text-muted-foreground">
              {t("empty")}
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
            <div className="flex flex-col gap-3 md:hidden">
              {visibleCandidates.map((candidate, index) => (
                <CandidateCard
                  key={`${candidate.id}-${index}`}
                  candidate={candidate}
                  onFollowUpClick={handleFollowUpClick}
                  selected={selected.has(candidate.id)}
                  onToggleSelect={toggleSelected}
                  onRestrictClick={(c) => setRestrictTargets([{ id: c.id, name: c.name }])}
                />
              ))}
            </div>
            <div className="hidden md:block">
              <table className="w-full min-w-[720px] border-separate border-spacing-0 font-sans">
                <thead>
                  <tr>
                    <th className={`${TABLE_HEAD_CELL_CLASS} w-10 pr-0`} scope="col">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleAllVisible}
                        aria-label={tRestrictions("list.selectAll")}
                        className={SELECT_BOX_CLASS}
                      />
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.candidate")}
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.phone")}
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.country")}
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.headline")}
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.uploadedAt")}
                    </th>
                    <th className={TABLE_HEAD_CELL_CLASS} scope="col">
                      {t("table.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCandidates.map((candidate, index) => (
                    <CandidateRow
                      key={`${candidate.id}-${index}`}
                      candidate={candidate}
                      onFollowUpClick={handleFollowUpClick}
                      selected={selected.has(candidate.id)}
                      onToggleSelect={toggleSelected}
                      onRestrictClick={(c) => setRestrictTargets([{ id: c.id, name: c.name }])}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      {!showLoading && !fetchError ? (
        <div className="shrink-0">
          <ListPaginationBar
            page={page}
            pageSize={pageSize}
            totalCount={totalCount}
            loading={loading}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
            labels={paginationLabels}
          />
        </div>
      ) : null}
    </section>
  );

  return (
    <RrhhPortalShell breadcrumbLabel={t("breadcrumb")} lockMainScroll>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <section
          className="shrink-0 px-4 pt-4 md:px-6 md:pt-6 lg:px-8"
          aria-label={t("headerRegionLabel")}
        >
          {renderPageHeader()}
          <CandidatesTabs active="all" className="mt-3" />
        </section>
        <section
          className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-2 md:px-6 lg:px-8"
          aria-label={t("contentRegionLabel")}
        >
          {mainContent}
        </section>
      </div>

      <AgregarCandidatoModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={handleCandidatesMutated}
        onSnackbar={handleSnackbar}
      />

      <CandidateFollowUpModal
        open={isFollowUpModalOpen}
        candidate={selectedCandidate}
        onClose={handleFollowUpClose}
        onUpdated={handleCandidateUpdated}
      />

      <RestrictCandidateModal
        open={restrictTargets != null}
        candidates={restrictTargets ?? []}
        onClose={() => setRestrictTargets(null)}
        onRestricted={handleRestricted}
      />

      <Snackbar
        open={snackbar.open}
        onClose={handleCloseSnackbar}
        variant={snackbar.variant}
        message={snackbar.message}
      />
    </RrhhPortalShell>
  );
}
